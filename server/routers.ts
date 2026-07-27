import { z } from "zod";
import sharp from "sharp";
import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { generateImage } from "./_core/imageGeneration";
import { invokeLLM } from "./_core/llm";
import { storageGetSignedUrl } from "./storage";
import {
  createGenerationRecord,
  appendGeneratedImage,
  markRecordComplete,
  getRecordsByUserId,
  deleteRecord,
  deleteUserAndRecords,
} from "./db";

// 4 种变体配置：前 3 张快速生成，第 4 张高质量专业人像
const VARIANTS: { prompt: string; quality: "low" | "medium" | "high" }[] = [
  {
    quality: "low",
    prompt: `Edit this photo: keep the background, clothing, hair, and face features exactly the same.
   Improve the person's pose to be visibly more confident and attractive: stand tall with perfect posture, shoulders back and relaxed, chin slightly lifted, weight balanced on one leg for a natural S-curve.
   Transform the expression into a genuinely beautiful, radiant smile — eyes slightly crinkled with warmth, face fully relaxed and glowing. Make the person look their most photogenic self.`,
  },
  {
    quality: "low",
    prompt: `Edit this photo: keep the background, clothing, hair, and face features exactly the same.
   Give the person a lively, energetic pose: one hand casually touching hair or resting on hip, body angled slightly to the side, weight shifted to create a natural dynamic stance.
   Expression should be a bright, playful smile — eyes sparkling, full of personality and charm. The overall vibe should feel spontaneous and full of life.`,
  },
  {
    quality: "low",
    prompt: `Edit this photo: keep the background, clothing, hair, and face features exactly the same.
   Pose the person in a sophisticated 3/4 turn: body angled away from camera, face turned back toward lens, chin slightly down and tilted, one shoulder slightly forward.
   Expression should be calm, poised, and quietly confident — a soft composed look with a hint of a smile. The result should feel elegant and effortlessly stylish.`,
  },
  {
    quality: "low",
    prompt: `Edit this photo into a cinematic lifestyle portrait — keep the original background and setting exactly as-is, do not replace or remove it.
   Enhance the scene with these changes only:
   - Lighting: soften and warm the existing light, add a gentle golden-hour glow or soft window light that wraps around the subject naturally. Add subtle lens flare or light leak for atmosphere.
   - Color grade: apply a warm, slightly faded film look — lifted shadows, soft warm highlights, gentle desaturation in midtones. Think Korean drama still or VSCO film aesthetic.
   - Posture: relax the person's pose — chin slightly down, shoulders soft, a quiet natural expression or a gentle half-smile. The mood should feel calm, introspective, and real.
   - Keep clothing, hair, face, and background location identical. Only enhance the light, mood, and color.
   The result should feel like a candid moment from a slice-of-life film — beautiful but grounded, emotional but effortless.`,
  },
];

// 多人场景专属 prompt 集
const GROUP_VARIANTS: { prompt: string; quality: "low" | "medium" | "high" }[] = [
  {
    quality: "low",
    prompt: `Edit this group photo: keep the background, clothing, hair, and face features of all people exactly the same.
   Improve everyone's posture to look more natural and confident: each person should stand tall with relaxed shoulders, avoid stiff arms, and distribute weight naturally. Ensure no one is blocking another person's face.
   Improve everyone's expressions to genuine, warm smiles — eyes relaxed and bright. The group should look cohesive, happy, and photogenic together.`,
  },
  {
    quality: "low",
    prompt: `Edit this group photo: keep the background, clothing, hair, and face features of all people exactly the same.
   Give the group a lively, energetic feel: vary the poses slightly so not everyone stands identically — some can lean in, angle slightly, or have a hand on a friend's shoulder. The arrangement should feel spontaneous and fun.
   Expressions should be bright and playful — genuine laughter or big smiles, eyes full of energy. The overall vibe should feel like a real fun moment captured.`,
  },
  {
    quality: "low",
    prompt: `Edit this group photo: keep the background, clothing, hair, and face features of all people exactly the same.
   Arrange the group in a more composed, elegant formation: slight staggering of heights or positions for visual depth, everyone angled slightly toward the center. Postures should be upright and poised.
   Expressions should be calm and confident — soft natural smiles, relaxed faces. The result should feel like a polished group portrait, elegant and effortlessly stylish.`,
  },
  {
    quality: "low",
    prompt: `Edit this group photo into a cinematic lifestyle portrait — keep the original background and setting exactly as-is.
   Enhance the scene with these changes only:
   - Lighting: soften and warm the existing light, add a gentle golden-hour glow that wraps around all subjects naturally.
   - Color grade: apply a warm, slightly faded film look — lifted shadows, soft warm highlights, gentle desaturation in midtones. Think travel magazine editorial or VSCO film aesthetic.
   - Posture: relax everyone's poses — shoulders soft, natural expressions or gentle smiles. The mood should feel warm, connected, and real.
   - Keep all clothing, hair, faces, and background identical. Only enhance the light, mood, and color.
   The result should feel like a beautiful candid moment — warm, genuine, and full of life.`,
  },
];

/**
 * 使用 LLM 视觉能力检测照片中的人数
 * 返回 "single" 或 "group"
 */
async function detectPersonCount(b64Json: string): Promise<"single" | "group"> {
  try {
    const result = await invokeLLM({
      model: "claude-3-5-haiku",
      maxTokens: 50,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: {
                url: `data:image/png;base64,${b64Json}`,
                detail: "low",
              },
            },
            {
              type: "text",
              text: 'Count the number of people in this photo. Reply with ONLY one word: "single" if there is exactly 1 person, or "group" if there are 2 or more people.',
            },
          ],
        },
      ],
    });
    const answer = (result.choices[0]?.message?.content as string ?? "").toLowerCase().trim();
    const isGroup = answer.includes("group") || answer.includes("2") || answer.includes("multiple");
    console.log(`[AI] Person count detection: "${answer}" → ${isGroup ? "group" : "single"}`);
    return isGroup ? "group" : "single";
  } catch (err) {
    console.warn("[AI] Person count detection failed, defaulting to single:", err);
    return "single";
  }
}

// 内存中的任务状态存储（Demo 用，生产环境应用数据库）
type TaskStatus = "pending" | "processing" | "done" | "error";
interface GenerationTask {
  id: string;
  status: TaskStatus;
  images: string[];
  error?: string;
  createdAt: number;
  dbRecordId?: number;  // DB record ID if user is authenticated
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
async function runGenerationTask(taskId: string, imageUri: string, userId?: number, userPromptPrefix?: string) {
  const task = tasks.get(taskId);
  if (!task) return;

  try {
    task.status = "processing";

    // Create DB record if user is authenticated
    if (userId) {
      try {
        const dbId = await createGenerationRecord(userId, imageUri);
        task.dbRecordId = dbId;
        console.log(`[AI] Created DB record ${dbId} for user ${userId}`);
      } catch (e) {
        console.warn("[AI] Failed to create DB record:", e);
      }
    }

    console.log("[AI] Converting image to PNG...");
    const { b64Json, mimeType } = await convertToPngBase64(imageUri);
    console.log(`[AI] PNG conversion done, size: ${Math.round(b64Json.length * 0.75 / 1024)}KB`);

    const originalImages = [{ b64Json, mimeType }];

    // 检测人数，动态选择 prompt 集
    console.log("[AI] Detecting person count...");
    const personType = await detectPersonCount(b64Json);
    const selectedVariants = personType === "group" ? GROUP_VARIANTS : VARIANTS;
    console.log(`[AI] Using ${personType === "group" ? "GROUP" : "SINGLE"} prompts`);
    // If user provided a custom prompt prefix, prepend it to each variant
    const finalVariants = userPromptPrefix
      ? selectedVariants.map((v) => ({ ...v, prompt: `Additional instruction from user: ${userPromptPrefix}\n\n${v.prompt}` }))
      : selectedVariants;

    // 逐张生成（避免并发超时），每张最多重试 3 次
    const MAX_RETRIES = 3;
    const RETRY_DELAY_MS = 2000;

    for (let i = 0; i < finalVariants.length; i++) {
      let success = false;
      for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
          console.log(`[AI] variant ${i + 1} attempt ${attempt}/${MAX_RETRIES}...`);
          const result = await generateImage({
            prompt: finalVariants[i].prompt,
            originalImages,
            model: "MODEL_GPT_IMAGE_2",
            quality: finalVariants[i].quality,
          });

          if (result.url) {
            const key = result.url.replace(/^\/manus-storage\//, "");
            let finalUrl = result.url;
            try {
              finalUrl = await storageGetSignedUrl(key);
            } catch { /* use original url */ }
            task.images.push(finalUrl);
            // Persist to DB if record exists
            if (task.dbRecordId) {
              appendGeneratedImage(task.dbRecordId, finalUrl).catch(console.warn);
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
    if (task.dbRecordId) {
      markRecordComplete(task.dbRecordId).catch(console.warn);
    }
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

  account: router({
    delete: publicProcedure.mutation(async ({ ctx }) => {
      if (!ctx.user) throw new Error("Not authenticated");
      await deleteUserAndRecords(ctx.user.id);
      // Also clear the session cookie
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
      .mutation(async ({ input, ctx }) => {
        cleanOldTasks();
        const taskId = `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        tasks.set(taskId, {
          id: taskId,
          status: "pending",
          images: [],
          createdAt: Date.now(),
        });

        // 后台异步执行，不 await
        const userId = ctx.user?.id;
        runGenerationTask(taskId, input.imageUri, userId).catch(console.error);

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

  }),

  records: router({
    // 获取当前用户的历史记录
    list: publicProcedure.query(async ({ ctx }) => {
      if (!ctx.user) return [];
      const rows = await getRecordsByUserId(ctx.user.id);
      return rows.map((r) => ({
        id: String(r.id),
        originalUri: r.originalUri,
        generatedImages: JSON.parse(r.generatedImages || "[]") as string[],
        isComplete: r.isComplete === 1,
        createdAt: r.createdAt.toISOString(),
      }));
    }),

    // 删除记录
    delete: publicProcedure
      .input(z.object({ recordId: z.number() }))
      .mutation(async ({ input, ctx }) => {
        if (!ctx.user) throw new Error("Not authenticated");
        await deleteRecord(input.recordId, ctx.user.id);
        return { success: true };
      }),
  }),

  refine: router({
    // 单张图微调：基于现有图片 + 用户 prompt 生成新版本
    single: publicProcedure
      .input(z.object({
        imageUri: z.string().min(1),       // 当前这张图的 URL
        originalUri: z.string().min(1),   // 原始拍摄照片 URL
        userPrompt: z.string().min(1),    // 用户输入的调整指令
        mode: z.enum(["refine", "similar"]).default("refine"), // refine=微调, similar=再来一张
      }))
      .mutation(async ({ input }) => {
        const basePrompt = input.mode === "similar"
          ? `Create a new variation of this photo that is similar in style and composition. ${input.userPrompt}. Keep the person's face, clothing, and background consistent with the original.`
          : `Edit this photo based on the following instruction: ${input.userPrompt}. Keep the person's face, clothing, and background consistent unless explicitly asked to change them.`;

        const { b64Json, mimeType } = await convertToPngBase64(input.imageUri);
        const result = await generateImage({
          prompt: basePrompt,
          originalImages: [{ b64Json, mimeType }],
          model: "MODEL_GPT_IMAGE_2",
          quality: "low",
        });
        if (!result.url) throw new Error("Generation failed");
        let finalUrl = result.url;
        try {
          const key = result.url.replace(/^\/manus-storage\//, "");
          finalUrl = await storageGetSignedUrl(key);
        } catch { /* use original url */ }
        return { url: finalUrl };
      }),

    // 整套重生成：基于原始照片 + 用户 prompt 同步生成所有 4 张并返回 urls
    set: publicProcedure
      .input(z.object({
        imageUri: z.string().min(1),   // 原始拍摄照片 URL
        userPrompt: z.string().min(1), // 用户输入的全局调整指令
      }))
      .mutation(async ({ input }) => {
        const { b64Json, mimeType } = await convertToPngBase64(input.imageUri);
        const originalImages = [{ b64Json, mimeType }];
        const results = await Promise.allSettled(
          VARIANTS.map((v) =>
            generateImage({
              prompt: `${input.userPrompt}. ${v.prompt}`,
              originalImages,
              model: "MODEL_GPT_IMAGE_2",
              quality: v.quality,
            })
          )
        );
        const urls: string[] = [];
        for (const result of results) {
          if (result.status === "fulfilled" && result.value.url) {
            const key = result.value.url.replace(/^\/manus-storage\//, "");
            try {
              urls.push(await storageGetSignedUrl(key));
            } catch {
              urls.push(result.value.url);
            }
          }
        }
        if (urls.length === 0) throw new Error("All generations failed");
        return { urls };
      }),
  }),

  // 保留旧接口兼容（已废弃）
  _legacy: router({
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
