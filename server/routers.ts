import { z } from "zod";
import sharp from "sharp";
import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { generateImage } from "./_core/imageGeneration";
import { storageGetSignedUrl } from "./storage";

// 4 种变体配置：前 3 张快速生成，第 4 张高质量专业人像
const VARIANTS: { prompt: string; quality: "low" | "medium" | "high" }[] = [
  {
    quality: "low",
    prompt: `Edit this photo: keep the background, clothing, hair, and face features exactly the same.
   Only improve the person's pose to be confident and photogenic: stand tall, shoulders back, weight balanced, arms relaxed at sides.
   Change the expression to a natural, warm smile with relaxed eyes.`,
  },
  {
    quality: "low",
    prompt: `Edit this photo: keep the background, clothing, hair, and face features exactly the same.
   Only improve the person's pose to be relaxed and casual: one hand lightly in pocket, slight weight shift to one side, natural candid stance.
   Change the expression to a genuine subtle smile, eyes bright and engaged.`,
  },
  {
    quality: "low",
    prompt: `Edit this photo: keep the background, clothing, hair, and face features exactly the same.
   Only improve the person's pose to be dynamic: slight 3/4 body turn toward camera, chin slightly down, upright and confident posture.
   Change the expression to calm and composed with a soft approachable look.`,
  },
  {
    quality: "low",
    prompt: `Edit this photo into a professional editorial portrait.
   Keep the person's face and clothing exactly the same.
   Apply a shallow depth-of-field effect: blur the background with soft bokeh, keep the subject sharp.
   Add cinematic side lighting that sculpts the face with subtle shadows and a gentle rim light on the shoulder.
   Adjust posture: chin slightly lifted, shoulders back, body at a slight 3/4 angle to camera.
   The result should look like a high-end fashion magazine cover shot.`,
  },
];

// 内存中的任务状态存储（Demo 用，生产环境应用数据库）
type TaskStatus = "pending" | "processing" | "done" | "error";
interface GenerationTask {
  id: string;
  status: TaskStatus;
  images: string[];
  error?: string;
  createdAt: number;
}
const tasks = new Map<string, GenerationTask>();

// 清理超过 30 分钟的旧任务
function cleanOldTasks() {
  const now = Date.now();
  for (const [id, task] of tasks.entries()) {
    if (now - task.createdAt > 30 * 60 * 1000) {
      tasks.delete(id);
    }
  }
}

/**
 * 将任意格式的图片（JPEG/HEIC/WebP 等）转换为标准 PNG base64
 * GPT Image 2 的图像编辑 API 要求输入图片必须是标准 PNG，正方形，最大 4MB
 */
async function convertToPngBase64(imageUri: string): Promise<{ b64Json: string; mimeType: string }> {
  let inputBuffer: Buffer;

  if (imageUri.startsWith("data:")) {
    // base64 data URL
    const commaIdx = imageUri.indexOf(",");
    const b64 = imageUri.slice(commaIdx + 1);
    inputBuffer = Buffer.from(b64, "base64");
  } else {
    // 远程 URL，下载
    const resp = await fetch(imageUri);
    const arrayBuffer = await resp.arrayBuffer();
    inputBuffer = Buffer.from(arrayBuffer);
  }

  // GPT Image 2 要求：标准 PNG，正方形，1024x1024，最大 4MB
  const TARGET_SIZE = 1024;

  const pngBuffer = await sharp(inputBuffer)
    .rotate() // 根据 EXIF 自动旋转
    .resize({ width: TARGET_SIZE, height: TARGET_SIZE, fit: "cover", position: "centre" })
    .png({ compressionLevel: 9 })
    .toBuffer();

  console.log(`[AI] PNG size after compression: ${Math.round(pngBuffer.length / 1024)}KB`);

  return {
    b64Json: pngBuffer.toString("base64"),
    mimeType: "image/png",
  };
}

/**
 * 后台异步生成 4 张变体（不阻塞 HTTP 请求）
 */
async function runGenerationTask(taskId: string, imageUri: string) {
  const task = tasks.get(taskId);
  if (!task) return;

  try {
    task.status = "processing";

    console.log("[AI] Converting image to PNG...");
    const { b64Json, mimeType } = await convertToPngBase64(imageUri);
    console.log(`[AI] PNG conversion done, size: ${Math.round(b64Json.length * 0.75 / 1024)}KB`);

    const originalImages = [{ b64Json, mimeType }];

    // 逐张生成（避免并发超时），每张最多重试 3 次
    const MAX_RETRIES = 3;
    const RETRY_DELAY_MS = 2000;

    for (let i = 0; i < VARIANTS.length; i++) {
      let success = false;
      for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
          console.log(`[AI] variant ${i + 1} attempt ${attempt}/${MAX_RETRIES}...`);
          const result = await generateImage({
            prompt: VARIANTS[i].prompt,
            originalImages,
            model: "MODEL_GPT_IMAGE_2",
            quality: VARIANTS[i].quality,
          });

          if (result.url) {
            const key = result.url.replace(/^\/manus-storage\//, "");
            try {
              const signedUrl = await storageGetSignedUrl(key);
              task.images.push(signedUrl);
            } catch {
              task.images.push(result.url);
            }
            console.log(`[AI] Generated ${task.images.length}/4 variants (variant ${i + 1} ok on attempt ${attempt})`);
            success = true;
            break;
          }
        } catch (err) {
          const errMsg = String(err);
          // 内容审核拒绝（safety violation）不重试
          if (errMsg.includes("safety") || errMsg.includes("rejected")) {
            console.error(`[AI] variant ${i + 1} rejected by safety system, skipping`);
            break;
          }
          console.error(`[AI] variant ${i + 1} attempt ${attempt} failed:`, errMsg.slice(0, 200));
          if (attempt < MAX_RETRIES) {
            await new Promise((r) => setTimeout(r, RETRY_DELAY_MS * attempt));
          }
        }
      }
      if (!success) {
        console.warn(`[AI] variant ${i + 1} failed after ${MAX_RETRIES} attempts, skipping`);
      }
    }

    task.status = "done";
    console.log(`[AI] Task ${taskId} done, ${task.images.length} images generated`);
  } catch (err) {
    console.error(`[AI] Task ${taskId} failed:`, err);
    task.status = "error";
    task.error = String(err);
  }
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  ai: router({
    // 提交生成任务，立即返回 taskId（不等待生成完成）
    startGeneration: publicProcedure
      .input(
        z.object({
          imageUri: z.string().min(1),
        })
      )
      .mutation(async ({ input }) => {
        cleanOldTasks();
        const taskId = `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        tasks.set(taskId, {
          id: taskId,
          status: "pending",
          images: [],
          createdAt: Date.now(),
        });

        // 后台异步执行，不 await
        runGenerationTask(taskId, input.imageUri).catch(console.error);

        return { taskId };
      }),

    // 轮询任务状态
    getTaskStatus: publicProcedure
      .input(z.object({ taskId: z.string() }))
      .query(({ input }) => {
        const task = tasks.get(input.taskId);
        if (!task) {
          return { status: "error" as TaskStatus, images: [], error: "Task not found" };
        }
        return {
          status: task.status,
          images: task.images,
          error: task.error,
        };
      }),

    // 保留旧接口兼容（已废弃，前端改用 startGeneration + getTaskStatus）
    generateVariants: publicProcedure
      .input(z.object({ imageUri: z.string().min(1) }))
      .mutation(async ({ input }) => {
        const { b64Json, mimeType } = await convertToPngBase64(input.imageUri);
        const originalImages = [{ b64Json, mimeType }];
        const results = await Promise.allSettled(
          VARIANTS.map((v) =>
            generateImage({ prompt: v.prompt, originalImages, model: "MODEL_GPT_IMAGE_2", quality: v.quality })
          )
        );
        const generatedImages: string[] = [];
        for (const result of results) {
          if (result.status === "fulfilled" && result.value.url) {
            const key = result.value.url.replace(/^\/manus-storage\//, "");
            try {
              generatedImages.push(await storageGetSignedUrl(key));
            } catch {
              generatedImages.push(result.value.url);
            }
          }
        }
        return { generatedImages };
      }),
  }),
});

export type AppRouter = typeof appRouter;
