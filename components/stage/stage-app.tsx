"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { z } from "zod";
import { AiResponseSchema, type AiState } from "@/components/child/ai-chip";
import { EchoBat } from "@/components/child/echo-bat";
import type { CompItem, NwrItem, NwrScore } from "@/lib/content/schemas";
import { RouteSchema } from "@/lib/content/schemas";
import { ClipRecorder } from "@/lib/audio/recorder";
import type { Beat, StageConfig } from "@/lib/stage/config";
import { activeDevice, beatAt, initialState, jumpToStep, keyAction, needsParentAnswers, next, prev, type StageState } from "@/lib/stage/machine";
import type { StageProps } from "@/lib/stage/server";
import { cn } from "@/lib/utils";
import { ChildPreview, type ChildPhase, type Game } from "./child-preview";
import { DeviceFrame } from "./device-frame";
import { Aborted, fitHeight, flash, frameDoc, holdResultPoll, muteFrame, sleep, waitFor } from "./frames";
import { StageAudio } from "./stage-audio";

const TABLET = { w: 1366, h: 1024, bezel: 22, radius: 44 };
const PHONE = { w: 390, h: 844, bezel: 14, radius: 54 };
const HEADER = 72;
const CAPTION = 68;

const StatusSchema = z.object({
  childId: z.string(),
  token: z.string().nullable(),
  resultId: z.string().nullable(),
  route: RouteSchema,
  provisional: z.boolean(),
  cachedScoring: z.boolean(),
  letterAudio: z.string().nullable(),
  problems: z.array(z.string()),
  ready: z.boolean(),
});
type Status = z.infer<typeof StatusSchema>;

type Layer = "child" | "dashboard0" | "result0" | "result1" | "letter" | "doctor" | "dashboard";
const LAYER: Record<string, Layer> = { ready: "dashboard0", "1a": "child", "1b": "child", "1c": "child", "1d": "result0", "2a": "result0", "2b": "result0", "3a": "result1", "3b": "result1", "4a": "letter", "4b": "doctor", "4c": "dashboard" };
type Ripple = { id: number; device: "tablet" | "phone"; x: number; y: number };

async function api(action: string, method: "GET" | "POST" = "GET"): Promise<Status> {
  const res = await fetch(`/api/demo/${action}`, { method, cache: "no-store" });
  if (!res.ok) throw new Error(String(res.status));
  return StatusSchema.parse(await res.json());
}

type GameItem<T> = { item: T; n: number; total: number };
type Props = { config: StageConfig; props: StageProps; nwr: GameItem<NwrItem>; comp: GameItem<CompItem> };

export function StageApp({ config, props: p, nwr, comp }: Props) {
  const item = nwr.item;
  const beats = config.beats;
  const ui = config.ui;
  const incorrectLabel = useTranslations("screen")("incorrect");
  const [state, setState] = useState<StageState>(initialState);
  const beat = beatAt(beats, state);
  const [status, setStatus] = useState<Status | null>(null);
  const [after, setAfter] = useState<string | null>(null); // result ID after the parent check
  const [resetting, setResetting] = useState(true);
  const [unlocked, setUnlocked] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [mic, setMic] = useState(false);
  const [skipped, setSkipped] = useState<string | null>(null);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const [size, setSize] = useState({ w: 1920, h: 1080 });
  // What the reset handed out: the phone's token and the result shown before the parent check.
  const [run, setRun] = useState<{ token: string | null; resultId: string | null } | null>(null);
  // child preview
  const [childPhase, setChildPhase] = useState<ChildPhase>("intro");
  const [game, setGame] = useState<Game>("nwr");
  const [speaking, setSpeaking] = useState(false);
  const [answering, setAnswering] = useState(false);
  const [ai, setAi] = useState<AiState>({ kind: "idle" });
  const [thanks, setThanks] = useState(false);

  const audio = useMemo(() => new StageAudio(), []);
  const abortRef = useRef<AbortController | null>(null);
  const frames = useRef<Partial<Record<Layer | "phone", HTMLIFrameElement | null>>>({});
  const loaded = useRef<Partial<Record<Layer | "phone", boolean>>>({});
  const tabletRef = useRef<HTMLDivElement>(null);
  const phoneRef = useRef<HTMLDivElement>(null);
  const childRef = useRef<HTMLDivElement>(null);
  const submitting = useRef<Promise<string> | null>(null);
  const statusRef = useRef<Status | null>(null);
  const afterRef = useRef<string | null>(null);
  const rippleId = useRef(0);
  statusRef.current = status;
  afterRef.current = after;

  // ---------- layout ----------
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  const avail = size.h - HEADER - CAPTION - 56;
  const tabletScale = Math.min(avail / (TABLET.h + 2 * TABLET.bezel), (size.w * 0.64) / (TABLET.w + 2 * TABLET.bezel));
  const phoneScale = Math.min(avail / (PHONE.h + 2 * PHONE.bezel), (size.w * 0.23) / (PHONE.w + 2 * PHONE.bezel));

  // ---------- audio unlock (first key or click) ----------
  useEffect(() => {
    audio.preload([p.audio.prompt, p.audio.answer, p.audio.comp]);
    const unlock = () => {
      audio.unlock();
      setUnlocked(true);
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [audio, p.audio]);

  // ---------- ripples ----------
  const tapAt = useCallback((device: "tablet" | "phone", x: number, y: number) => {
    const id = ++rippleId.current;
    setRipples((r) => [...r, { id, device, x, y }]);
    setTimeout(() => setRipples((r) => r.filter((x) => x.id !== id)), 650);
  }, []);
  /** Ripple on an element inside a device iframe (iframe pixels = device pixels), then click it. */
  const tapFrame = useCallback(
    (device: "tablet" | "phone", el: Element) => {
      const r = el.getBoundingClientRect();
      tapAt(device, r.left + r.width / 2, r.top + r.height / 2);
      (el as HTMLElement).click();
    },
    [tapAt],
  );
  /** Ripple on an element rendered directly inside the (scaled) tablet. */
  const tapLocal = useCallback(
    (el: Element) => {
      const box = tabletRef.current?.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (box) tapAt("tablet", (r.left + r.width / 2 - box.left) / tabletScale, (r.top + r.height / 2 - box.top) / tabletScale);
      (el as HTMLElement).click();
    },
    [tapAt, tabletScale],
  );

  // ---------- parent answers (same path as a real parent; API fallback = heroSubmitScripted) ----------
  const loadAfter = useCallback(async (): Promise<string> => {
    const s = await api("stage-status");
    setStatus(s);
    if (s.route !== "refer" || !s.resultId) throw new Error("not refer yet");
    setAfter(s.resultId);
    return s.resultId;
  }, []);
  const ensureSubmitted = useCallback(async (): Promise<string> => {
    if (afterRef.current) return afterRef.current;
    submitting.current ??= (async () => {
      try {
        return await loadAfter();
      } catch {
        await fetch("/api/demo/hero-submit", { method: "POST" });
        return loadAfter();
      }
    })().finally(() => {
      submitting.current = null;
    });
    return submitting.current;
  }, [loadAfter]);

  const frameLoaded = (key: Layer | "phone", ms: number, signal: AbortSignal) => waitFor(() => (loaded.current[key] ? frameDoc(frames.current[key]) : null)?.body ?? null, ms, signal);

  // ---------- beats ----------
  const actions = useMemo<Record<string, (signal: AbortSignal) => Promise<void>>>(
    () => ({
      ready: async () => {
        setGame("nwr");
        setChildPhase("intro");
        setAi({ kind: "idle" });
        setThanks(false);
      },
      "1a": async () => {
        setGame("nwr");
        setChildPhase("item");
        setAi({ kind: "idle" });
        setThanks(false);
        setAnswering(false);
        setSpeaking(true);
        void audio.play(p.audio.prompt, 4000).finally(() => setSpeaking(false));
      },
      "1b": async (signal) => {
        setGame("nwr");
        setChildPhase("item");
        setSpeaking(false);
        setAi({ kind: "idle" });
        setAnswering(true);
        let score: AiState = { kind: "score", data: { ...(config.answer.score as NwrScore), cached: true } };
        if (mic) {
          // M: the presenter says the word; the real scoring route answers (cached mode: "AI not available").
          try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const rec = new ClipRecorder(stream);
            rec.start(() => {});
            setAi({ kind: "recording" });
            await sleep(2200, signal);
            const blob = await rec.stop();
            stream.getTracks().forEach((t) => t.stop());
            setAi({ kind: "scoring" });
            const form = new FormData();
            form.append("audio", new File([blob], "clip.webm", { type: blob.type }));
            form.append("itemId", item.id);
            const parsed = AiResponseSchema.parse(await (await fetch("/api/score/nwr", { method: "POST", body: form, signal })).json());
            score = "unavailable" in parsed ? { kind: "unavailable" } : { kind: "score", data: parsed };
          } catch (e) {
            if (e instanceof Aborted) throw e;
            score = { kind: "unavailable" };
          }
        } else {
          await audio.play(p.audio.answer, 2500);
          await sleep(150, signal);
        }
        setAnswering(false);
        setAi(score);
        await sleep(350, signal);
        const root = childRef.current;
        const chips = [...(root?.querySelectorAll('[data-testid="ai-chip"]') ?? [])];
        chips.forEach((c, i) => (i === 0 ? tapLocal(c) : (c as HTMLElement).click()));
        await sleep(1000, signal);
        const incorrect = [...(root?.querySelectorAll("button") ?? [])].find((b) => b.textContent?.trim() === incorrectLabel);
        if (incorrect) {
          flash(incorrect, "stage-glow");
          await sleep(900, signal);
          tapLocal(incorrect);
        }
        await sleep(750, signal);
      },
      "1c": async (signal) => {
        // Picture game: Echo says the sentence, the child taps one of four pictures.
        setGame("comp");
        setChildPhase("item");
        setAi({ kind: "idle" });
        setThanks(false);
        setAnswering(false);
        // Fixed timing (the sentence is ~2.3 s): the tap never waits on audio.
        void audio.play(p.audio.comp, 3500);
        await sleep(2700, signal);
        const tile = childRef.current?.querySelector(`[data-scene="${config.compItem.target}"]`);
        if (tile) tapLocal(tile);
        await sleep(800, signal);
      },
      "1d": async (signal) => {
        const d = frameDoc(frames.current.result0) ?? (await frameLoaded("result0", 1500, signal)).ownerDocument;
        d.defaultView?.scrollTo({ top: 0 });
        flash(d.querySelector('[data-testid="route-banner"]'), "stage-glow");
        await sleep(400, signal);
        flash(d.querySelector(`[data-testid="signal-${config.pulseSignals[0]}"]`), "stage-pulse");
      },
      "2a": async (signal) => {
        // The phone opens in the stage language; Start shows question 1 (no automatic read-aloud on stage).
        const d = (await frameLoaded("phone", 2000, signal)).ownerDocument;
        const start = await waitFor(() => d.querySelector('[data-testid="pc-start"]'), 1500, signal);
        await sleep(700, signal);
        tapFrame("phone", start);
        await waitFor(() => d.querySelector(`[data-question="${p.answers[0].id}"]`), 1200, signal);
      },
      "2b": async (signal) => {
        const d = (await frameLoaded("phone", 1000, signal)).ownerDocument;
        if (!d.querySelector('[data-testid="pc-thanks"]')) {
          const start = d.querySelector('[data-testid="pc-start"]');
          if (start) {
            tapFrame("phone", start);
            await sleep(150, signal);
          }
          for (const a of p.answers) {
            const opt = await waitFor(() => d.querySelector(`[data-question="${a.id}"] [data-testid="pc-opt-${a.id}-${a.option}"]`), 1500, signal);
            tapFrame("phone", opt);
            await sleep(290, signal);
          }
          const submit = await waitFor(() => d.querySelector<HTMLButtonElement>('[data-testid="pc-submit"]:not([disabled])'), 1500, signal);
          tapFrame("phone", submit);
          await waitFor(() => d.querySelector('[data-testid="pc-thanks"]'), 4000, signal);
        }
        await ensureSubmitted();
      },
      "3a": async (signal) => {
        await ensureSubmitted();
        const d = (await frameLoaded("result1", 3000, signal)).ownerDocument;
        d.defaultView?.scrollTo({ top: 0 });
        flash(await waitFor(() => d.querySelector('[data-testid="route-banner"][data-route="refer"]'), 1500, signal), "stage-glow");
      },
      "3b": async (signal) => {
        await ensureSubmitted();
        const d = (await frameLoaded("result1", 2000, signal)).ownerDocument;
        const signs = config.pulseSignals.map((id) => d.querySelector(`[data-testid="signal-${id}"]`));
        signs[0]?.scrollIntoView({ block: "center", behavior: "smooth" });
        await sleep(350, signal);
        signs.forEach((s) => flash(s, "stage-pulse"));
      },
      "4a": async (signal) => {
        await ensureSubmitted();
        await frameLoaded("letter", 3000, signal);
        void audio.play(statusRef.current?.letterAudio ?? null, 3200);
      },
      "4b": async (signal) => {
        await ensureSubmitted();
        await frameLoaded("doctor", 3000, signal);
        fitHeight(frames.current.doctor ?? null, TABLET.h);
      },
      "4c": async (signal) => {
        await ensureSubmitted();
        const d = (await frameLoaded("dashboard", 3000, signal)).ownerDocument;
        d.defaultView?.scrollTo({ top: 0 });
      },
    }),
    [audio, p, config, mic, item.id, incorrectLabel, tapFrame, tapLocal, ensureSubmitted],
  );

  /** Show a beat at once, then run its action with a watchdog: a slow or failing beat is skipped, never shown broken. */
  const enter = useCallback(
    (b: Beat, act: boolean) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      audio.stop();
      setSkipped(null);
      if (!act) {
        // ← only changes the view; actions with side effects (taps, the submit) are not replayed.
        if (b.id === "ready" || b.id === "1a" || b.id === "1c") {
          setGame(b.id === "1c" ? "comp" : "nwr");
          setChildPhase(b.id === "ready" ? "intro" : "item");
          setAi({ kind: "idle" });
          setThanks(false);
          setAnswering(false);
        }
        return;
      }
      const action = actions[b.id];
      if (!action) return;
      const budget = b.timeoutMs ?? 2000;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const watchdog = new Promise<"timeout">((r) => (timer = setTimeout(() => r("timeout"), budget)));
      Promise.race([action(ctrl.signal), watchdog])
        .then((r) => {
          if (r === "timeout" && !ctrl.signal.aborted) setSkipped(b.id);
        })
        .catch((e) => {
          if (!(e instanceof Aborted) && !ctrl.signal.aborted) setSkipped(b.id);
        })
        .finally(() => {
          clearTimeout(timer);
          if (ctrl.signal.aborted) return;
          // Whatever happened, later steps need the parent answers in (API fallback).
          if (b.id === "2b" || needsParentAnswers(b)) void ensureSubmitted().catch(() => setSkipped(b.id));
          if (b.id === "1c") setThanks(false);
          if (b.id === "1b") {
            setAnswering(false);
            setThanks(false);
            setAi((a) => (a.kind === "idle" || a.kind === "recording" || a.kind === "scoring" ? { kind: "score", data: { ...(config.answer.score as NwrScore), cached: true } } : a));
          }
        });
    },
    [actions, audio, ensureSubmitted, config.answer.score],
  );

  // ---------- reset ----------
  const reset = useCallback(async () => {
    abortRef.current?.abort();
    audio.stop();
    setResetting(true);
    setAfter(null);
    afterRef.current = null;
    loaded.current = {};
    setGame("nwr");
    setChildPhase("intro");
    setAi({ kind: "idle" });
    setThanks(false);
    setAnswering(false);
    setSpeaking(false);
    setSkipped(null);
    setState(initialState());
    setRun(null);
    try {
      const s = await api("stage-reset", "POST");
      setStatus(s);
      setRun({ token: s.token, resultId: s.resultId });
    } catch {
      setSkipped("reset");
    } finally {
      setResetting(false);
    }
  }, [audio]);

  useEffect(() => {
    // The page loads already reset. The teacher UI is English for the stage; restore the previous choice on leave.
    const prevLocale = document.cookie.match(/(?:^|; )echo_locale=([^;]*)/)?.[1] ?? null;
    void reset();
    const restore = () => {
      document.cookie = prevLocale ? `echo_locale=${prevLocale}; path=/; max-age=31536000; samesite=lax` : "echo_locale=; path=/; max-age=0";
    };
    window.addEventListener("pagehide", restore);
    return () => window.removeEventListener("pagehide", restore);
  }, [reset]);

  // The letter clip is preloaded once the server said which candidate exists (no 404s).
  useEffect(() => {
    audio.preload([status?.letterAudio ?? null]);
  }, [audio, status?.letterAudio]);

  // Ready chip: refresh every 4 s.
  useEffect(() => {
    const t = setInterval(() => {
      if (!document.hidden) api("stage-status").then(setStatus, () => {});
    }, 4000);
    return () => clearInterval(t);
  }, []);

  // ---------- keys ----------
  const go = useCallback(
    (s: StageState, run: boolean) => {
      setState(s);
      enter(beatAt(beats, s), run);
    },
    [beats, enter],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = keyAction(e.key);
      if (!k) return;
      e.preventDefault();
      if (resetting && k !== "fullscreen") return;
      if (k === "next") go(next(beats, state), next(beats, state).index !== state.index);
      else if (k === "prev") go(prev(beats, state), false);
      else if (k === "reset") void reset();
      else if (k === "captions") setCaptions((c) => !c);
      else if (k === "mic") setMic((m) => !m);
      else if (k === "fullscreen") {
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
        else void document.documentElement.requestFullscreen().catch(() => {});
      } else go(jumpToStep(beats, k.step, state), true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [beats, state, go, reset, resetting]);

  // ---------- render ----------
  const layer = LAYER[beat.id] ?? "child";
  const device = activeDevice(beat);
  const token = run?.token;
  const result0 = run?.resultId;

  const frameProps = (key: Layer | "phone", src: string, onLoad?: (f: HTMLIFrameElement) => void) => ({
    ref: (el: HTMLIFrameElement | null) => {
      frames.current[key] = el;
    },
    src,
    tabIndex: -1,
    title: key,
    onLoad: (e: React.SyntheticEvent<HTMLIFrameElement>) => {
      const f = e.currentTarget;
      muteFrame(f);
      onLoad?.(f);
      loaded.current[key] = true;
    },
    className: "pointer-events-none absolute inset-0 h-full w-full border-0 bg-white",
  });
  const tabletLayers: Array<{ key: Layer; src: string | null; onLoad?: (f: HTMLIFrameElement) => void }> = [
    // The group overview opens the stage; loaded at reset, before the parent answers come in.
    { key: "dashboard0", src: result0 ? "/dashboard" : null },
    { key: "result0", src: result0 ? `/results/${result0}` : null, onLoad: holdResultPoll },
    { key: "result1", src: after ? `/results/${after}` : null, onLoad: holdResultPoll },
    { key: "letter", src: after ? `/results/${after}/letter?lang=${p.parentLanguage}` : null },
    { key: "doctor", src: after ? `/results/${after}/doctor?lang=en` : null, onLoad: (f) => setTimeout(() => fitHeight(f, TABLET.h), 300) },
    { key: "dashboard", src: after ? "/dashboard" : null },
  ];

  const stepNow = beat.id === "ready" ? 0 : beat.step;

  return (
    <div className="fixed inset-0 z-[70] flex flex-col overflow-hidden bg-[#1E1433] text-white" data-testid="stage" data-beat={beat.id} data-layer={layer} data-after={after ?? ""}>
      {/* top bar */}
      <header className="flex shrink-0 items-center gap-6 px-8" style={{ height: HEADER }}>
        <span className="flex items-center gap-2 text-2xl font-bold">
          <EchoBat className="size-10" /> Echo
        </span>
        <nav className="flex gap-2">
          {config.steps.map((s, i) => (
            <span key={s} className={cn("rounded-full px-5 py-1.5 text-lg font-semibold transition-colors", stepNow === i + 1 ? "bg-amber-300 text-[#1E1433]" : "bg-white/10 text-white/60")}>
              {i + 1} {s}
            </span>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-3 text-sm">
          {skipped && <span className="rounded-full bg-white/10 px-3 py-1 text-white/60">{ui.skipped}</span>}
          {mic && <span className="rounded-full bg-rose-500/80 px-3 py-1 font-semibold">{ui.micOn}</span>}
          {!unlocked && <span className="rounded-full bg-amber-300/90 px-3 py-1 font-semibold text-[#1E1433]">{ui.unlockSound}</span>}
          <span
            className={cn("rounded-full px-3 py-1 font-semibold", resetting ? "bg-white/20" : status?.ready ? "bg-emerald-500 text-white" : "bg-rose-600 text-white")}
            title={status?.problems.join(", ")}
            data-testid="stage-ready"
            data-ready={Boolean(status?.ready && !resetting)}
          >
            {resetting ? ui.resetting : status?.ready ? ui.ready : ui.notReady}
          </span>
        </div>
      </header>

      {/* caption */}
      <div className="flex shrink-0 items-center justify-center px-10" style={{ height: CAPTION }}>
        <p className={cn("truncate text-center text-[clamp(20px,2vw,40px)] font-medium transition-opacity", captions && beat.caption ? "opacity-100" : "opacity-0")} data-testid="stage-caption">
          {beat.caption || " "}
        </p>
      </div>

      {/* devices */}
      <main className="relative flex flex-1 items-start justify-center gap-[3vw] pt-2">
        <div className="relative">
          <DeviceFrame ref={tabletRef} testId="stage-tablet" label={ui.tablet} width={TABLET.w} height={TABLET.h} bezel={TABLET.bezel} radius={TABLET.radius} scale={tabletScale} dim={device !== "tablet" && beat.id !== "ready"}>
            <div className={cn("absolute inset-0", layer === "child" ? "visible" : "invisible")}>
              <ChildPreview ref={childRef} game={game} nwr={nwr} comp={comp} phase={childPhase} speaking={speaking} answering={answering} answerLabel={ui.childAnswer} ai={ai} thanks={thanks} onScore={() => (setThanks(true), setTimeout(() => setThanks(false), 700))} />
            </div>
            {tabletLayers.map(
              (l) =>
                l.src && (
                  <div key={`${l.key}:${l.src}`} className={cn("absolute inset-0", layer === l.key ? "visible" : "invisible")} data-testid={`stage-layer-${l.key}`}>
                    <iframe {...frameProps(l.key, l.src, l.onLoad)} />
                  </div>
                ),
            )}
            <Ripples list={ripples} device="tablet" />
          </DeviceFrame>
        </div>
        <DeviceFrame ref={phoneRef} testId="stage-phone" label={ui.phone} width={PHONE.w} height={PHONE.h} bezel={PHONE.bezel} radius={PHONE.radius} scale={phoneScale} dim={device !== "phone"}>
          {token && !resetting ? <iframe key={token} {...frameProps("phone", `/p/${token}`)} /> : <div className="absolute inset-0 bg-indigo-50" />}
          <Ripples list={ripples} device="phone" />
        </DeviceFrame>

        {beat.id === "4c" && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center" data-testid="stage-end">
            <div className="rounded-3xl bg-[#1E1433]/90 px-16 py-12 text-center shadow-2xl ring-1 ring-white/15">
              <p className="text-[clamp(32px,4vw,72px)] font-bold">{ui.endTitle}</p>
              <p className="mt-3 text-[clamp(20px,2.2vw,40px)] text-amber-300">{ui.endSubtitle}</p>
              <p className="mt-4 text-[clamp(14px,1.2vw,22px)] text-white/60">{ui.endGroup}</p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function Ripples({ list, device }: { list: Ripple[]; device: "tablet" | "phone" }) {
  return (
    <>
      {list
        .filter((r) => r.device === device)
        .map((r) => (
          <span key={r.id} className="stage-ripple pointer-events-none absolute z-10 size-24 rounded-full border-4 border-amber-300 bg-amber-300/30" style={{ left: r.x, top: r.y }} aria-hidden />
        ))}
    </>
  );
}
