import { describe, expect, it } from "vitest";
import { stageConfig } from "./config";
import { activeDevice, beatAt, initialState, isLast, jumpToStep, keyAction, needsParentAnswers, next, prev } from "./machine";

const beats = stageConfig.beats;
const ids = (from = initialState(), steps: Array<(s: typeof from) => typeof from>) => steps.reduce((s, f) => f(s), from);

describe("stage step machine", () => {
  it("starts on the ready pre-roll", () => {
    expect(beatAt(beats, initialState()).id).toBe("ready");
  });

  it("walks every beat in order and stops at the end card", () => {
    let s = initialState();
    const seen = [beatAt(beats, s).id];
    while (!isLast(beats, s)) {
      s = next(beats, s);
      seen.push(beatAt(beats, s).id);
    }
    expect(seen).toEqual(["ready", "1a", "1b", "1c", "2a", "2b", "2c", "3a", "3b", "4a", "4b", "4c"]);
    expect(next(beats, s)).toEqual(s);
  });

  it("previous never goes below the start", () => {
    expect(prev(beats, initialState())).toEqual(initialState());
    expect(beatAt(beats, ids(initialState(), [(s) => next(beats, s), (s) => next(beats, s), (s) => prev(beats, s)])).id).toBe("1a");
  });

  it("1–4 jump to the first beat of each step", () => {
    expect([1, 2, 3, 4].map((n) => beatAt(beats, jumpToStep(beats, n, initialState())).id)).toEqual(["1a", "2a", "3a", "4a"]);
    expect(jumpToStep(beats, 9, { index: 3 })).toEqual({ index: 3 });
  });

  it("parent answers are needed from step 3; step 2 runs on the phone", () => {
    expect(beats.filter(needsParentAnswers).map((b) => b.id)).toEqual(["3a", "3b", "4a", "4b", "4c"]);
    expect(beats.filter((b) => activeDevice(b) === "phone").map((b) => b.id)).toEqual(["2a", "2b", "2c"]);
  });

  it("maps the keys from the brief", () => {
    expect([" ", "ArrowRight", "ArrowLeft", "3", "r", "H", "f", "m", "x"].map(keyAction)).toEqual(["next", "next", "prev", { step: 3 }, "reset", "captions", "fullscreen", "mic", null]);
  });

  it("captions never say diagnosis or name the disorder", () => {
    for (const b of beats) expect(b.caption).not.toMatch(/diagnos|DLD|Störung|disorder/i);
  });
});
