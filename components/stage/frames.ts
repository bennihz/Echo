"use client";

/** Same-origin iframe helpers for /stage. Every function is best effort and never throws. */

export class Aborted extends Error {}

export function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new Aborted());
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(t), reject(new Aborted())), { once: true });
  });
}

export function frameDoc(f: HTMLIFrameElement | null | undefined): Document | null {
  try {
    const d = f?.contentDocument;
    return d && d.readyState !== "loading" && d.body ? d : null;
  } catch {
    return null;
  }
}

/** Poll for an element (iframe content renders asynchronously). */
export async function waitFor<T extends Element>(find: () => T | null | undefined, ms: number, signal: AbortSignal): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const el = find();
    if (el) return el;
    if (Date.now() > end) throw new Error("not found");
    await sleep(40, signal);
  }
}

/**
 * The stage plays all audio itself (top frame, unlocked by the presenter), so the devices are muted:
 * their own play()/speech calls become no-ops. Their UI is otherwise untouched.
 */
export function muteFrame(f: HTMLIFrameElement | null) {
  try {
    const w = f?.contentWindow as (Window & typeof globalThis) | null;
    if (!w) return;
    w.HTMLMediaElement.prototype.play = function () {
      return new Promise<void>(() => {});
    };
    if (w.speechSynthesis) w.speechSynthesis.speak = () => {};
  } catch {}
}

/** Keep a page on what it shows: its 3 s poll for a newer result never answers (the stage swaps frames instead). */
export function holdResultPoll(f: HTMLIFrameElement | null) {
  try {
    const w = f?.contentWindow as (Window & typeof globalThis) | null;
    if (!w) return;
    const orig = w.fetch.bind(w);
    w.fetch = (input: RequestInfo | URL, init?: RequestInit) => (String(input instanceof Request ? input.url : input).includes("?poll=1") ? new Promise<Response>(() => {}) : orig(input, init));
  } catch {}
}

/** Fit a long page (doctor summary) into the device height. */
export function fitHeight(f: HTMLIFrameElement | null, height: number) {
  const d = frameDoc(f);
  if (!d) return;
  d.documentElement.style.zoom = "1";
  const h = d.documentElement.scrollHeight;
  if (h > height) d.documentElement.style.zoom = String(Math.max(0.5, height / h));
}

/** Restart a CSS animation class on an element. */
export function flash(el: Element | null | undefined, cls: string) {
  if (!el) return;
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
}
