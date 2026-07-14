import { z } from "zod";
import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { generateImage } from "./_core/imageGeneration";
import { storagePut } from "./storage";

// 将 base64 URL 转为 Buffer
async function fetchImageAsBuffer(url: string): Promise<{ buffer: Buffer; mimeType: string }> {
  if (url.startsWith("data:")) {
    const [header, data] = url.split(",");
    const mimeType = header.split(":")[1].split(";")[0];
    return { buffer: Buffer.from(data, "base64"), mimeType };
  }
  const response = await fetch(url);
  const arrayBuffer = await response.arrayBuffer();
  const mimeType = response.headers.get("content-type") ?? "image/jpeg";
  return { buffer: Buffer.from(arrayBuffer), mimeType };
}

// 上传图片到 S3 并返回 URL
async function uploadToStorage(buffer: Buffer, mimeType: string, prefix: string): Promise<string> {
  const ext = mimeType.includes("png") ? "png" : "jpg";
  const key = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const { url } = await storagePut(key, buffer, mimeType as "image/jpeg" | "image/png");
  return url;
}

const POSE_PROMPTS = [
  "The person in the photo is now standing in a confident, natural pose with good posture. Arms relaxed at sides, slight smile, looking directly at camera. Keep the background, clothing, and person's appearance EXACTLY the same. Only change the body pose to be more confident and photogenic.",
  "The person in the photo is now in a casual, relaxed pose — one hand in pocket, weight shifted to one side, natural and candid feel. Keep the background, clothing, and person's appearance EXACTLY the same. Only change the body pose.",
  "The person in the photo is now in a dynamic, energetic pose — slight turn of body, arms in natural motion, vibrant energy. Keep the background, clothing, and person's appearance EXACTLY the same. Only change the body pose.",
];

const STYLE_PROMPTS = [
  "Transform this photo into a cinematic film photography style — warm golden tones, slight grain, soft bokeh background, professional portrait lighting. Keep the person's appearance, clothing, and background composition EXACTLY the same.",
  "Transform this photo into a clean, bright editorial magazine style — high contrast, crisp details, cool tones, professional studio feel. Keep the person's appearance, clothing, and background composition EXACTLY the same.",
  "Transform this photo into a moody, artistic style — dramatic shadows, rich colors, artistic depth of field. Keep the person's appearance, clothing, and background composition EXACTLY the same.",
];

const EXPRESSION_PROMPTS = [
  "The person in the photo now has a warm, genuine, natural smile — eyes slightly crinkled, relaxed and happy expression. Keep the background, clothing, body pose, and person's appearance EXACTLY the same. Only subtly change the facial expression.",
  "The person in the photo now has a confident, subtle smirk — slight upward curve of lips, calm and assured expression. Keep the background, clothing, body pose, and person's appearance EXACTLY the same. Only subtly change the facial expression.",
  "The person in the photo now has a serene, thoughtful expression — calm, peaceful, slightly contemplative look. Keep the background, clothing, body pose, and person's appearance EXACTLY the same. Only subtly change the facial expression.",
];

async function generateVariantImages(
  originalImageUrl: string,
  prompts: string[],
  prefix: string
): Promise<string[]> {
  const results: string[] = [];

  for (const prompt of prompts) {
    try {
      const { url } = await generateImage({
        prompt,
        originalImages: [{ url: originalImageUrl, mimeType: "image/jpeg" }],
        model: "MODEL_GPT_IMAGE_2",
        quality: "medium",
      });
      if (url) results.push(url);
    } catch (err) {
      console.error(`[AI] Failed to generate ${prefix} variant:`, err);
      // 失败时跳过，不阻断其他生成
    }
  }

  return results;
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
          imageUri: z.string().min(1),
        })
      )
      .mutation(async ({ input }) => {
        const { imageUri } = input;

        // 1. 上传原始图片到 S3（如果是本地 URI 或 base64）
        let originalImageUrl = imageUri;

        if (imageUri.startsWith("data:") || imageUri.startsWith("file://") || !imageUri.startsWith("http")) {
          try {
            const { buffer, mimeType } = await fetchImageAsBuffer(imageUri);
            originalImageUrl = await uploadToStorage(buffer, mimeType, "original");
          } catch (err) {
            console.error("[AI] Failed to upload original image:", err);
            throw new Error("Failed to process original image");
          }
        }

        // 2. 并行生成三类变体
        const [poseImages, styleImages, expressionImages] = await Promise.all([
          generateVariantImages(originalImageUrl, POSE_PROMPTS, "pose"),
          generateVariantImages(originalImageUrl, STYLE_PROMPTS, "style"),
          generateVariantImages(originalImageUrl, EXPRESSION_PROMPTS, "expression"),
        ]);

        return {
          poseImages,
          styleImages,
          expressionImages,
          originalImageUrl,
        };
      }),
  }),
});

export type AppRouter = typeof appRouter;
