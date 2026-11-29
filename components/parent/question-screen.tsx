"use client";

import { useTranslations } from "next-intl";
import type { Question } from "@/lib/content/schemas";
import { AnswerButton } from "./answer-button";
import { SpeakerButton } from "./speaker-button";

type Props = { question: Question; value: string | undefined; onAnswer: (optionId: string) => void; speak: (key: string) => void; fallbackEn?: boolean };

export function QuestionScreen({ question, value, onAnswer, speak, fallbackEn }: Props) {
  const t = useTranslations("parent");
  return (
    // English fallback inside an RTL page must still read left to right.
    <div className="grid gap-5" data-question={question.id} {...(fallbackEn ? { dir: "ltr", lang: "en" } : {})}>
      <div className="flex items-start gap-3">
        <h2 className="flex-1 text-2xl font-semibold leading-snug">{t(`${question.id}.text`)}</h2>
        <SpeakerButton size="lg" onPlay={() => speak(`parent.${question.id}.text`)} label={t("listen")} />
      </div>
      {["q3", "q4", "q5"].includes(question.id) && <p className="text-base text-slate-600">{t("homeLanguageHint")}</p>}
      <div className="grid gap-3">
        {question.options.map((o) => (
          <AnswerButton
            key={o.id}
            tone={o.tone}
            label={t(`${question.id}.opt.${o.id}`)}
            selected={value === o.id}
            onSelect={() => onAnswer(o.id)}
            onListen={() => speak(`parent.${question.id}.opt.${o.id}`)}
            testId={`pc-opt-${question.id}-${o.id}`}
            listenLabel={t("listen")}
          />
        ))}
      </div>
    </div>
  );
}
