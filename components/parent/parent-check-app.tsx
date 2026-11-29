"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import { AlertTriangle, ChevronLeft, ChevronRight, Heart } from "lucide-react";
import type { Question } from "@/lib/content/schemas";
import { PARENT_LOCALE_COOKIE, dirFor, isParentLocale, type ParentLocale } from "@/lib/locales";
import { playOrSpeak, stopAudio } from "@/lib/audio/play";
import { unlockAudio } from "@/lib/audio/unlock";
import { cn } from "@/lib/utils";
import { EchoBat } from "@/components/child/echo-bat";
import { LanguagePicker, LanguageSwitcher } from "./language-picker";
import { QuestionScreen } from "./question-screen";

type Bundle = { messages: Record<string, unknown>; untranslated: string[]; unverified: string[] };
type Props = {
  token: string;
  state: "ok" | "not_found" | "expired" | "done";
  childFirstName: string;
  questions: Question[];
  bundles: Record<ParentLocale, Bundle>;
  savedLocale: ParentLocale | null;
  audioFiles: string[];
  /** Unverified-translation badge is a demo aid only (decision 2026-11-28). */
  demoMode: boolean;
};

type Stage = "pick" | "intro" | "questions" | "submitting" | "thanks";
type Draft = { locale?: ParentLocale; answers: Record<string, string>; index: number };

const draftKey = (token: string) => `echo_pc_${token}`;
function loadDraft(token: string): Draft | null {
  try {
    const raw = localStorage.getItem(draftKey(token));
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}
function saveDraft(token: string, d: Draft) {
  try {
    localStorage.setItem(draftKey(token), JSON.stringify(d));
  } catch {
    // private mode: answers still live in memory
  }
}

export function ParentCheckApp(props: Props) {
  const [locale, setLocale] = useState<ParentLocale | null>(props.savedLocale);
  const [ready, setReady] = useState(false);

  // FR-6.3: navigator.language if supported, else the picker. Runs once on the client.
  useEffect(() => {
    const draft = loadDraft(props.token);
    const nav = navigator.language?.slice(0, 2).toLowerCase();
    setLocale((l) => l ?? draft?.locale ?? (isParentLocale(nav) ? nav : null));
    setReady(true);
  }, [props.token]);

  const active: ParentLocale = locale ?? "de";
  useEffect(() => {
    document.documentElement.lang = active;
    document.documentElement.dir = dirFor(active);
  }, [active]);

  const choose = (l: ParentLocale) => {
    document.cookie = `${PARENT_LOCALE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    setLocale(l);
  };

  return (
    <NextIntlClientProvider locale={active} messages={props.bundles[active].messages} timeZone="Europe/Berlin">
      <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-4 py-4">
        {ready && <Flow {...props} locale={locale} onLocale={choose} />}
      </main>
    </NextIntlClientProvider>
  );
}

function Flow(props: Props & { locale: ParentLocale | null; onLocale: (l: ParentLocale) => void }) {
  const t = useTranslations("parent");
  const { token, questions, bundles, audioFiles } = props;
  const locale = props.locale;
  const initial = useMemo(() => loadDraft(token), [token]);
  const [stage, setStage] = useState<Stage>(locale ? (initial?.index ? "questions" : "intro") : "pick");
  const [answers, setAnswers] = useState<Record<string, string>>(initial?.answers ?? {});
  const [index, setIndex] = useState(initial?.index ?? 0);
  const [retrying, setRetrying] = useState(false);
  const [gone, setGone] = useState<"not_found" | "expired" | null>(null);
  const unlocked = useRef(false);

  useEffect(() => {
    if (locale) saveDraft(token, { locale, answers, index });
  }, [token, locale, answers, index]);

  const bundle = locale ? bundles[locale] : undefined;
  const speak = useCallback(
    (key: string) => {
      if (!locale) return;
      const url = `/audio/${locale}/${key}.mp3`;
      const fallbackEn = bundle?.untranslated.includes(key);
      const text = t.raw(key.replace(/^parent\./, "")) as string;
      void playOrSpeak({ url: audioFiles.includes(url) ? url : null, text: text.replace("{name}", props.childFirstName), lang: fallbackEn ? "en" : locale });
    },
    [locale, bundle, audioFiles, t, props.childFirstName],
  );

  // Question audio on open, once the first tap unlocked audio (FR-6.5).
  const q = questions[index];
  useEffect(() => {
    if (stage === "questions" && q && unlocked.current) speak(`parent.${q.id}.text`);
    return () => stopAudio();
  }, [stage, q, speak]);

  if (props.state !== "ok" || gone) {
    const state = gone ?? props.state;
    const msg = state === "expired" ? t("expired") : state === "done" ? t("alreadyDone") : t("notFound");
    return (
      <>
        {locale && <LanguageSwitcher value={locale} onChange={props.onLocale} />}
        <div className="mt-16 flex flex-col items-center gap-6 text-center">
          <EchoBat className="size-28" />
          <p className="text-xl">{msg}</p>
        </div>
      </>
    );
  }

  if (stage === "pick" || !locale) {
    return (
      <LanguagePicker
        onPick={(l) => {
          props.onLocale(l);
          setStage("intro");
        }}
      />
    );
  }

  const untranslated = Boolean(bundle && bundle.untranslated.length > 0);
  const unverified = Boolean(props.demoMode && bundle && bundle.unverified.length > 0);
  const answer = (optionId: string) => {
    setAnswers((a) => ({ ...a, [q.id]: optionId }));
    // Small delay so the parent sees the selection before the next screen.
    setTimeout(() => {
      if (index < questions.length - 1) setIndex(index + 1);
    }, 250);
  };
  const allAnswered = questions.every((x) => answers[x.id]);

  async function submit() {
    setStage("submitting");
    stopAudio();
    // FR-6.7: failed submits retry until they get through.
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await fetch(`/api/parent-checks/${token}`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ language: locale, answers }),
        });
        if (res.status === 200) {
          const body: unknown = await res.json().catch(() => null);
          const state = (body as { state?: string } | null)?.state;
          if (state === "not_found" || state === "expired") {
            setRetrying(false);
            setGone(state);
            return;
          }
          break;
        }
        if (res.ok || res.status === 409) break;
        if (res.status === 400 || res.status === 404 || res.status === 410) {
          setRetrying(true);
          setStage("questions");
          return;
        }
      } catch {
        // offline: retry
      }
      setRetrying(true);
      await new Promise((r) => setTimeout(r, Math.min(8000, 1000 * 2 ** attempt)));
    }
    try {
      localStorage.removeItem(draftKey(token));
    } catch {}
    setRetrying(false);
    setStage("thanks");
  }

  return (
    <>
      <LanguageSwitcher value={locale} onChange={props.onLocale} />
      {untranslated && (
        <p className="flex items-start gap-2 rounded-xl bg-amber-100 p-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("untranslated")}
        </p>
      )}
      {!untranslated && unverified && (
        <span className="inline-flex items-center gap-1 self-start rounded-full bg-amber-100 px-2.5 py-1 text-xs text-amber-900" title={t("unverified")}>
          <AlertTriangle className="size-3" aria-hidden /> {t("unverified")}
        </span>
      )}
      {stage === "intro" && (
        <div className="flex flex-col gap-6 pt-4">
          <EchoBat className="mx-auto size-28" />
          <h1 className="text-2xl font-semibold">{t("introTitle", { name: props.childFirstName })}</h1>
          <p className="text-lg leading-relaxed">{t("intro")}</p>
          <button
            onClick={() => {
              unlockAudio();
              unlocked.current = true;
              setStage("questions");
            }}
            className="h-16 rounded-2xl bg-indigo-600 text-xl font-semibold text-white shadow hover:bg-indigo-700"
            data-testid="pc-start"
          >
            {t("start")}
          </button>
        </div>
      )}

      {(stage === "questions" || stage === "submitting") && q && (
        <div
          className="flex flex-1 flex-col gap-5"
          onClickCapture={() => {
            // Any tap counts as the gesture that allows autoplay (e.g. after a reload mid-flow).
            if (!unlocked.current) {
              unlockAudio();
              unlocked.current = true;
            }
          }}
        >
          <div className="flex items-center gap-1.5" aria-label={t("progress", { n: index + 1, total: questions.length })}>
            {questions.map((x, i) => (
              <span key={x.id} className={cn("h-2.5 flex-1 rounded-full", i === index ? "bg-indigo-600" : answers[x.id] ? "bg-indigo-300" : "bg-slate-200")} />
            ))}
          </div>
          <p className="text-sm text-slate-600">{t("progress", { n: index + 1, total: questions.length })}</p>
          <QuestionScreen question={q} value={answers[q.id]} onAnswer={answer} speak={speak} fallbackEn={bundle?.untranslated.includes(`parent.${q.id}.text`)} />
          <div className="mt-auto flex gap-3 pt-4">
            <button
              onClick={() => setIndex(Math.max(0, index - 1))}
              disabled={index === 0}
              className="flex h-14 items-center gap-1 rounded-2xl border-2 bg-white px-4 font-medium disabled:opacity-40"
            >
              <ChevronLeft className="size-5 rtl:rotate-180" aria-hidden /> {t("back")}
            </button>
            {index < questions.length - 1 ? (
              <button
                onClick={() => setIndex(index + 1)}
                disabled={!answers[q.id]}
                className="flex h-14 flex-1 items-center justify-center gap-1 rounded-2xl bg-indigo-600 font-semibold text-white disabled:opacity-40"
              >
                {t("next")} <ChevronRight className="size-5 rtl:rotate-180" aria-hidden />
              </button>
            ) : (
              <button
                onClick={submit}
                disabled={!allAnswered || stage === "submitting"}
                className="h-14 flex-1 rounded-2xl bg-green-600 font-semibold text-white disabled:opacity-40"
                data-testid="pc-submit"
              >
                {stage === "submitting" ? t("sending") : t("submit")}
              </button>
            )}
          </div>
          {retrying && <p className="text-sm text-amber-800">{t("retry")}</p>}
        </div>
      )}

      {stage === "thanks" && (
        // FR-6.8: thank-you and two tips. The route is never shown here (CLAUDE.md rule 3).
        <div className="flex flex-col gap-6 pt-6" data-testid="pc-thanks">
          <EchoBat className="mx-auto size-28" />
          <h1 className="flex items-center gap-2 text-3xl font-semibold">
            <Heart className="size-7 text-rose-500" aria-hidden /> {t("thanksTitle")}
          </h1>
          <p className="text-xl">{t("thanks")}</p>
          <section className="grid gap-3 rounded-2xl bg-white p-4 shadow-sm">
            <h2 className="font-semibold">{t("tipsTitle")}</h2>
            {(["tip1", "tip2"] as const).map((k) => (
              <div key={k} className="flex items-start gap-3">
                <p className="flex-1 text-lg">{t(k)}</p>
                <button onClick={() => speak(`parent.${k}`)} className="rounded-full bg-indigo-100 p-2 text-indigo-800" aria-label={t("listen")}>
                  🔊
                </button>
              </div>
            ))}
          </section>
        </div>
      )}
    </>
  );
}
