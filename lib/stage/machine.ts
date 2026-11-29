import type { Beat } from "./config";

/**
 * Pure step machine for /stage: an index into the beat list. Keys map to these functions; all
 * side effects (audio, iframes, API calls) live in the component.
 */
export type StageState = { index: number };

export const initialState = (): StageState => ({ index: 0 });
const clamp = (beats: readonly Beat[], i: number) => Math.max(0, Math.min(beats.length - 1, i));

export const next = (beats: readonly Beat[], s: StageState): StageState => ({ index: clamp(beats, s.index + 1) });
export const prev = (beats: readonly Beat[], s: StageState): StageState => ({ index: clamp(beats, s.index - 1) });

/** First beat of a step (the "ready" pre-roll is skipped: pressing 1 starts the game). */
export function jumpToStep(beats: readonly Beat[], step: number, s: StageState): StageState {
  const i = beats.findIndex((b) => b.step === step && b.id !== "ready");
  return i === -1 ? s : { index: i };
}

export const beatAt = (beats: readonly Beat[], s: StageState): Beat => beats[clamp(beats, s.index)];
export const isLast = (beats: readonly Beat[], s: StageState) => s.index >= beats.length - 1;

/** Beats from step 3 on show the result after the parent check, so the answers must be in. */
export const needsParentAnswers = (beat: Beat) => beat.step >= 3;

export type Device = "tablet" | "phone";
export const activeDevice = (beat: Beat): Device => (beat.step === 2 ? "phone" : "tablet");

export type Key = "next" | "prev" | "reset" | "captions" | "fullscreen" | "mic" | { step: number };

/** Keyboard map from the brief: Space/→ next, ← previous, 1–4 jump, R reset, H captions, F fullscreen, M mic. */
export function keyAction(key: string): Key | null {
  if (key === " " || key === "ArrowRight" || key === "PageDown") return "next";
  if (key === "ArrowLeft" || key === "PageUp") return "prev";
  if (/^[1-4]$/.test(key)) return { step: Number(key) };
  const k = key.toLowerCase();
  if (k === "r") return "reset";
  if (k === "h") return "captions";
  if (k === "f") return "fullscreen";
  if (k === "m") return "mic";
  return null;
}
