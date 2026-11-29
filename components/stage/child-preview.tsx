"use client";

import { forwardRef } from "react";
import { useTranslations } from "next-intl";
import { Play } from "lucide-react";
import type { NwrItem } from "@/lib/content/schemas";
import type { Step } from "@/lib/screening-client";
import { AiChip, type AiState } from "@/components/child/ai-chip";
import { EchoBat } from "@/components/child/echo-bat";
import { EchoRings } from "@/components/child/echo-rings";
import { SpaceFriend } from "@/components/child/space-friend";
import { TeacherBar } from "@/components/child/teacher-bar";

export type ChildPhase = "intro" | "item";

type Props = {
  item: NwrItem;
  n: number;
  total: number;
  phase: ChildPhase;
  speaking: boolean;
  answering: boolean;
  answerLabel: string;
  ai: AiState;
  thanks: boolean;
  onScore: (score: number) => void;
};

/**
 * The made-up-word game as the child and teacher see it, built from the real child-mode components
 * (Echo, the space friend, the teacher bar and AI chip). It is a preview: nothing is saved, so the
 * hero child's seeded scores stay as they are.
 */
export const ChildPreview = forwardRef<HTMLDivElement, Props>(function ChildPreview({ item, n, total, phase, speaking, answering, answerLabel, ai, thanks, onScore }, ref) {
  const t = useTranslations("screen");
  const step: Step = { task: "nwr", item, practice: false, n, total };
  const noop = () => {};
  return (
    <div ref={ref} className="child-mode absolute inset-0 flex flex-col bg-gradient-to-b from-indigo-950 via-indigo-900 to-violet-900">
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-6">
        {phase === "intro" && (
          <div className="flex flex-col items-center gap-6">
            <EchoBat className="size-56" animate />
            <span className="flex size-32 items-center justify-center rounded-full bg-white/90 shadow-xl">
              <Play className="size-14 translate-x-1 text-indigo-700" />
            </span>
          </div>
        )}
        {phase === "item" && (
          <div className="flex items-center gap-10">
            <EchoBat className="size-40" mood="listening" animate />
            <span className="relative">
              <EchoRings active={speaking} />
              <SpaceFriend seed={item.id} className="echo-pop size-72 drop-shadow-2xl" />
            </span>
          </div>
        )}
        {answering && (
          <div className="absolute bottom-6 start-1/2 flex -translate-x-1/2 items-center gap-3 rounded-full bg-white/15 px-6 py-3 text-2xl font-semibold text-white" data-testid="stage-child-answer">
            <span className="size-3 animate-pulse rounded-full bg-rose-400" /> {answerLabel}
          </div>
        )}
        {(ai.kind === "score" || ai.kind === "unavailable") && (
          // The same chip as in the teacher bar, enlarged so the room can read the sound-by-sound alignment.
          <div className="absolute bottom-8 start-1/2 -translate-x-1/2" style={{ zoom: 2.1 }} data-testid="stage-chip-zoom">
            <AiChip state={ai} audioOn />
          </div>
        )}
        {thanks && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-white/10" data-testid="item-feedback">
            <div className="relative">
              <EchoBat className="echo-nod size-40" />
              <span className="echo-pop absolute -end-3 -top-2 text-4xl" style={{ animationDelay: "0.15s" }} aria-hidden>⭐</span>
            </div>
            <span className="mt-3 text-5xl font-bold text-white drop-shadow-[0_2px_0_rgba(0,0,0,0.3)]">{t("thanks")}</span>
          </div>
        )}
      </div>
      <TeacherBar
        phase={phase}
        step={step}
        pendingSaves={0}
        audioOn
        error={null}
        onReplay={noop}
        onScore={onScore}
        onSkip={noop}
        onEndGame={noop}
        onFinish={noop}
        ai={ai}
        canRecord
        onRecord={noop}
        onStopRecording={noop}
      />
    </div>
  );
});
