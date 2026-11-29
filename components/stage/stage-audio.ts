"use client";

/**
 * All stage audio plays here, in the top frame, after the presenter's first key or click.
 * Never rejects and always ends (timeout), so a beat is never blocked by audio.
 */
export class StageAudio {
  private els = new Map<string, HTMLAudioElement>();
  private finish: (() => void) | null = null;
  unlocked = false;

  preload(urls: Array<string | null>) {
    for (const u of urls) {
      if (!u || this.els.has(u)) continue;
      const a = new Audio(u);
      a.preload = "auto";
      this.els.set(u, a);
    }
  }

  unlock() {
    this.unlocked = true;
  }

  play(url: string | null, maxMs = 8000): Promise<void> {
    this.stop();
    if (!url || !this.unlocked) return Promise.resolve();
    const a = this.els.get(url) ?? new Audio(url);
    this.els.set(url, a);
    return new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        a.onended = null;
        a.onerror = null;
        a.pause();
        if (this.finish === done) this.finish = null;
        resolve();
      };
      this.finish = done;
      const timer = setTimeout(done, maxMs);
      a.onended = done;
      a.onerror = done;
      try {
        a.currentTime = 0;
      } catch {}
      a.play().catch(done);
    });
  }

  stop() {
    this.finish?.();
    this.finish = null;
  }
}
