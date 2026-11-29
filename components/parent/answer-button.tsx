"use client";

import type { Tone } from "@/lib/content/schemas";
import { cn } from "@/lib/utils";
import { SpeakerButton } from "./speaker-button";

// PRD A.3: tone drives the answer icon.
const TONE_ICON: Record<Tone, string> = { good: "🟢", mid: "🟡", bad: "🔴", unknown: "❔", neutral: "⚪" };

type Props = { tone: Tone; label: string; selected: boolean; onSelect: () => void; onListen: () => void; listenLabel: string; testId?: string };

export function AnswerButton({ tone, label, selected, onSelect, onListen, listenLabel, testId }: Props) {
  return (
    <div
      className={cn(
        "flex min-h-16 items-center gap-3 rounded-2xl border-2 bg-white ps-4 pe-2 shadow-sm transition",
        selected ? "border-indigo-600 bg-indigo-50 ring-2 ring-indigo-200" : "border-slate-200",
      )}
    >
      <button type="button" onClick={onSelect} aria-pressed={selected} data-testid={testId} className="flex flex-1 items-center gap-3 py-3 text-start text-lg font-medium">
        <span className="text-2xl" aria-hidden>{TONE_ICON[tone]}</span>
        <span>{label}</span>
      </button>
      <SpeakerButton onPlay={onListen} label={listenLabel} />
    </div>
  );
}
