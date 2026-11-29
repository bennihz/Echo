import { z } from "zod";
import stageJson from "@/content/stage.json";
import { NwrScoreSchema } from "@/lib/content/schemas";

export const BeatSchema = z.object({ id: z.string(), step: z.number().int().min(1).max(4), caption: z.string(), timeoutMs: z.number().int().positive().optional() });
export type Beat = z.infer<typeof BeatSchema>;

export const StageConfigSchema = z.object({
  version: z.literal(1),
  heroItem: z.string(),
  answer: z.object({ text: z.string(), file: z.string().startsWith("/audio/stage/"), note: z.string(), score: NwrScoreSchema }),
  steps: z.array(z.string()).length(4),
  beats: z.array(BeatSchema).min(2),
  compItem: z.object({ id: z.string(), target: z.string(), english: z.string() }),
  parentLocale: z.enum(["de", "en", "tr", "ar", "uk"]),
  pulseSignals: z.array(z.string()),
  ui: z.record(z.string(), z.string()),
});
export type StageConfig = z.infer<typeof StageConfigSchema>;

/** Captions and stage wording live in content/stage.json so they change without code (fail fast). */
export const stageConfig: StageConfig = StageConfigSchema.parse(stageJson);
