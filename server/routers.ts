import { z } from "zod";
import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { generateImage } from "./_core/imageGeneration";
import { storageGetSignedUrl } from "./storage";

// 4 种姿势+表情优化 prompt，每张都强调保留背景/服装/人物本身不变
const VARIANT_PROMPTS = [
  `Photo of the same person in the exact same location, wearing the exact same clothes, with the exact same background. 
   Improve ONLY the pose: the person now stands tall with confident posture, shoulders back, weight balanced, arms relaxed at sides. 
   Their expression is a natural, warm smile with relaxed eyes. 
   Keep everything else — background, clothing, hair, face features, lighting — completely identical to the original.`,

  `Photo of the same person in the exact same location, wearing the exact same clothes, with the exact same background. 
   Improve ONLY the pose: the person now has a relaxed, casual stance — one hand lightly in pocket, slight weight shift to one side, natural and candid. 
   Their expression is a genuine, subtle smile, eyes slightly bright and engaged. 
   Keep everything else — background, clothing, hair, face features, lighting — completely identical to the original.`,

  `Photo of the same person in the exact same location, wearing the exact same clothes, with the exact same background. 
   Improve ONLY the pose: the person now has a dynamic, energetic pose — slight body turn at 3/4 angle to camera, chin slightly down, posture upright and confident. 
   Their expression is calm and composed, with a soft, approachable look. 
   Keep everything else — background, clothing, hair, face features, lighting — completely identical to the original.`,

  `Photo of the same person in the exact same location, wearing the exact same clothes, with the exact same background. 
   Improve ONLY the pose: the person now has a natural, photogenic pose — arms slightly away from body, posture elongated, head tilted very slightly. 
   Their expression is a bright, joyful smile with eyes that convey happiness. 
   Keep everything else — background, clothing, hair, face features, lighting — completely identical to the original.`,
];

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

        // 构建 originalImages 参数
        let originalImages: Array<{ url?: string; b64Json?: string; mimeType?: string }>;

        if (imageUri.startsWith("data:")) {
          // base64 data URL: "data:image/jpeg;base64,xxxx"
          const [header, b64Json] = imageUri.split(",");
          const mimeType = header.replace("data:", "").replace(";base64", "");
          originalImages = [{ b64Json, mimeType }];
        } else {
          // 普通 URL
          originalImages = [{ url: imageUri, mimeType: "image/jpeg" }];
        }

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
            // result.value.url is like /manus-storage/{key}
            // Extract key and get a signed URL for client access
            const relativeUrl = result.value.url;
            const key = relativeUrl.replace(/^\/manus-storage\//, "");
            try {
              const signedUrl = await storageGetSignedUrl(key);
              generatedImages.push(signedUrl);
            } catch {
              // fallback: use relative URL, frontend will prepend API base
              generatedImages.push(relativeUrl);
            }
          } else if (result.status === "rejected") {
            console.error("[AI] variant generation failed:", result.reason);
          }
        }

        return { generatedImages };
      }),
  }),
});

export type AppRouter = typeof appRouter;
