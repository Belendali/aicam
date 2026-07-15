import { z } from "zod";
import sharp from "sharp";
import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { generateImage } from "./_core/imageGeneration";
import { storageGetSignedUrl } from "./storage";

// 4 种姿势+表情优化 prompt，每张都强调保留背景/服装/人物本身不变
const VARIANT_PROMPTS = [
  `Edit this photo: keep the background, clothing, hair, and face features exactly the same. 
   Only improve the person's pose to be confident and photogenic: stand tall, shoulders back, weight balanced, arms relaxed at sides. 
   Change the expression to a natural, warm smile with relaxed eyes.`,

  `Edit this photo: keep the background, clothing, hair, and face features exactly the same. 
   Only improve the person's pose to be relaxed and casual: one hand lightly in pocket, slight weight shift to one side, natural candid stance. 
   Change the expression to a genuine subtle smile, eyes bright and engaged.`,

  `Edit this photo: keep the background, clothing, hair, and face features exactly the same. 
   Only improve the person's pose to be dynamic: slight 3/4 body turn toward camera, chin slightly down, upright and confident posture. 
   Change the expression to calm and composed with a soft approachable look.`,

  `Edit this photo: keep the background, clothing, hair, and face features exactly the same. 
   Only improve the person's pose to be photogenic: arms slightly away from body, posture elongated, head tilted very slightly. 
   Change the expression to a bright joyful smile with happy eyes.`,
];

/**
 * 将任意格式的图片（JPEG/HEIC/WebP 等）转换为标准 PNG base64
 * GPT Image 2 的图像编辑 API 要求输入图片必须是标准 PNG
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

  // GPT Image 2 要求：标准 PNG，正方形，最大 4MB
  // sharp 支持 JPEG/PNG/HEIC/HEIF/WebP 等多种格式输入
  // 限制尺寸到 1024x1024，确保 PNG 大小在 4MB 以内
  const TARGET_SIZE = 1024; // GPT Image 2 支持 256/512/1024

  const pngBuffer = await sharp(inputBuffer)
    .rotate() // 根据 EXIF 自动旋转
    .resize({ width: TARGET_SIZE, height: TARGET_SIZE, fit: "cover", position: "centre" }) // 裁剪为正方形
    .png({ compressionLevel: 9 }) // 最大压缩
    .toBuffer();

  console.log(`[AI] PNG size after compression: ${Math.round(pngBuffer.length / 1024)}KB`);

  return {
    b64Json: pngBuffer.toString("base64"),
    mimeType: "image/png",
  };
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
    generateVariants: publicProcedure
      .input(
        z.object({
          // base64 data URL 或 https URL
          imageUri: z.string().min(1),
        })
      )
      .mutation(async ({ input }) => {
        const { imageUri } = input;

        // 将图片转换为标准 PNG（GPT Image 2 要求）
        console.log("[AI] Converting image to PNG...");
        const { b64Json, mimeType } = await convertToPngBase64(imageUri);
        console.log(`[AI] PNG conversion done, size: ${Math.round(b64Json.length * 0.75 / 1024)}KB`);

        const originalImages = [{ b64Json, mimeType }];

        // 并行生成 4 张变体
        const results = await Promise.allSettled(
          VARIANT_PROMPTS.map((prompt) =>
            generateImage({
              prompt,
              originalImages,
              model: "MODEL_GPT_IMAGE_2",
              quality: "medium",
            })
          )
        );

        const generatedImages: string[] = [];
        for (const result of results) {
          if (result.status === "fulfilled" && result.value.url) {
            const relativeUrl = result.value.url;
            const key = relativeUrl.replace(/^\/manus-storage\//, "");
            try {
              const signedUrl = await storageGetSignedUrl(key);
              generatedImages.push(signedUrl);
            } catch {
              generatedImages.push(relativeUrl);
            }
          } else if (result.status === "rejected") {
            console.error("[AI] variant generation failed:", result.reason);
          }
        }

        console.log(`[AI] Generated ${generatedImages.length}/4 variants`);
        return { generatedImages };
      }),
  }),
});

export type AppRouter = typeof appRouter;
