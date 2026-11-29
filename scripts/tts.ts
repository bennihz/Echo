/**
 * FR-16.2 build-time TTS. Runs on a laptop with internet, never at request time.
 * Only generic strings are sent: no child names, no answers (NFR-4). Every mp3 under
 * public/audio comes from this script, so the audio is reproducible from the repo.
 *
 *   pnpm content:tts                  # generate missing or changed clips (hash cache)
 *   pnpm content:tts --dry-run        # privacy check + character/credit plan, nothing sent
 *   pnpm content:tts --fit            # if the plan exceeds the quota, generate in priority order until it is used up
 *   pnpm content:tts --only=tr,ar     # subset of locales (stimuli count as de)
 *   pnpm content:tts --nwr            # also try the experimental nonword stimuli (validated by /nwr)
 *   pnpm content:tts --force          # regenerate clips this script made, even if unchanged
 *   pnpm content:tts --stage          # only the /stage answer clip (content/stage.json answer.text)
 *
 * Env (.env.local): TTS_PROVIDER=elevenlabs|openai (default openai), ELEVENLABS_API_KEY (or
 * TTS_API_KEY), TTS_VOICE, TTS_MODEL, TTS_STIMULUS_MODEL, TTS_RESERVE (credits left untouched, default 300).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import de from "../messages/de.json";
import en from "../messages/en.json";
import tr from "../messages/tr.json";
import ar from "../messages/ar.json";
import uk from "../messages/uk.json";
import seedJson from "../content/seed.json";
import stageJson from "../content/stage.json";
import { allAudioJobs, nwrJobs, type AudioJob } from "../lib/audio-scripts";
import { generatedFirstNames } from "../lib/seed-data";
import { TtsCacheSchema, type TtsCache, type TtsClip } from "../lib/audio/tts-cache";

const LOCALES = { de, en, tr, ar, uk } as const;
type Locale = keyof typeof LOCALES;
const args = process.argv.slice(2);
const force = args.includes("--force");
const dryRun = args.includes("--dry-run");
const fit = args.includes("--fit");
const withNwr = args.includes("--nwr");
const stageOnly = args.includes("--stage");
const only = args.find((a) => a.startsWith("--only="))?.slice(7).split(",") as Locale[] | undefined;
const OUT = path.join(process.cwd(), "public", "audio");
const CACHE_FILE = path.join(process.cwd(), "content", "tts-cache.json");

const provider = process.env.TTS_PROVIDER ?? "openai";
const key = provider === "elevenlabs" ? (process.env.ELEVENLABS_API_KEY ?? process.env.TTS_API_KEY) : process.env.TTS_API_KEY;
const EL = process.env.TTS_BASE_URL ?? "https://api.elevenlabs.io";
const SCORING = process.env.SCORING_URL ?? "http://localhost:8000";

// ---------- voice specs ----------

type VoiceSettings = { stability: number; similarity_boost: number; speed?: number };
type Spec = { provider: string; model: string; voice: string; languageCode: string; settings: VoiceSettings };

/** Stock voice "Sarah" (premade): calm, clear, 0 ASR errors in de/tr/ar/uk in the audition. */
const EL_VOICE = process.env.TTS_VOICE ?? "EXAVITQu4vr4xnSDxMaL";

/** Parent/letter audio at adult pace; child stimuli slower on a model that honours `speed` (v4 turbo ignores it). */
function specFor(kind: AudioJob["kind"] | "nwr", locale: string): Spec {
  if (provider !== "elevenlabs") return { provider, model: process.env.TTS_MODEL ?? "gpt-4o-mini-tts", voice: process.env.TTS_VOICE ?? "coral", languageCode: locale, settings: { stability: 0, similarity_boost: 0 } };
  if (kind === "stimulus") return { provider, model: process.env.TTS_STIMULUS_MODEL ?? "eleven_multilingual_v2", voice: EL_VOICE, languageCode: "de", settings: { stability: 0.6, similarity_boost: 0.75, speed: 0.85 } };
  if (kind === "nwr") return { provider, model: process.env.TTS_STIMULUS_MODEL ?? "eleven_multilingual_v2", voice: EL_VOICE, languageCode: "de", settings: { stability: 0.8, similarity_boost: 0.75, speed: 0.8 } };
  return { provider, model: process.env.TTS_MODEL ?? "eleven_v4_turbo", voice: EL_VOICE, languageCode: locale, settings: { stability: 0.5, similarity_boost: 0.75 } };
}

const hashOf = (text: string, spec: Spec) => crypto.createHash("sha256").update(JSON.stringify({ text, ...spec })).digest("hex").slice(0, 16);

// ---------- provider calls ----------

async function synthesize(text: string, spec: Spec): Promise<Buffer> {
  if (!key) throw new Error("API key missing (ELEVENLABS_API_KEY in .env.local)");
  if (spec.provider === "elevenlabs") {
    const res = await fetch(`${EL}/v1/text-to-speech/${spec.voice}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({ text, model_id: spec.model, language_code: spec.languageCode, voice_settings: spec.settings }),
    });
    if (!res.ok) throw new Error(`elevenlabs ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return Buffer.from(await res.arrayBuffer());
  }
  const res = await fetch(`${process.env.TTS_BASE_URL ?? "https://api.openai.com"}/v1/audio/speech`, {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ model: spec.model, voice: spec.voice, input: text, response_format: "mp3" }),
  });
  if (!res.ok) throw new Error(`openai ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return Buffer.from(await res.arrayBuffer());
}

async function quota(): Promise<{ used: number; limit: number; multipliers: Record<string, number> } | null> {
  if (provider !== "elevenlabs" || !key) return null;
  const h = { "xi-api-key": key };
  const [sub, models] = await Promise.all([fetch(`${EL}/v1/user/subscription`, { headers: h }), fetch(`${EL}/v1/models`, { headers: h })]);
  if (!sub.ok || !models.ok) throw new Error(`quota check failed (${sub.status}/${models.status})`);
  const s = (await sub.json()) as { character_count: number; character_limit: number };
  const m = (await models.json()) as Array<{ model_id: string; model_rates?: { character_cost_multiplier?: number } }>;
  return { used: s.character_count, limit: s.character_limit, multipliers: Object.fromEntries(m.map((x) => [x.model_id, x.model_rates?.character_cost_multiplier ?? 1])) };
}

// ---------- privacy (NFR-4) ----------

/** Refuse to send anything that looks like child data: a demo name, a teacher name or an unfilled placeholder. */
function privacyViolations(texts: Array<{ rel: string; text: string }>): string[] {
  const names = [...new Set([...seedJson.keyChildren.map((c) => c.firstName), ...generatedFirstNames(), ...seedJson.teachers.map((t) => t.split(" ")[0])])];
  const nameRe = new RegExp(`(?<![\\p{L}])(${names.join("|")})(?![\\p{L}])`, "u");
  const out: string[] = [];
  for (const { rel, text } of texts) {
    const n = text.match(nameRe);
    if (n) out.push(`${rel}: contains the name "${n[1]}"`);
    if (/[{}]/.test(text)) out.push(`${rel}: unfilled placeholder`);
  }
  return out;
}

// ---------- cache ----------

function loadCache(): TtsCache {
  if (!fs.existsSync(CACHE_FILE)) return { version: 1, clips: {}, nwr: {} };
  return TtsCacheSchema.parse(JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")));
}
function saveCache(c: TtsCache) {
  const sorted = { version: 1, clips: Object.fromEntries(Object.entries(c.clips).sort(([a], [b]) => a.localeCompare(b))), nwr: c.nwr };
  fs.writeFileSync(CACHE_FILE, JSON.stringify(sorted, null, 2) + "\n");
}
function writeAtomic(file: string, data: Buffer) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, data);
  fs.renameSync(`${file}.tmp`, file);
}

// ---------- plan ----------

/** Demo path first: child stimuli, then the Turkish/Arabic families of the demo, then the rest. */
const PRIORITY: Record<string, number> = { stimulus: 0, tr: 1, ar: 2, de: 3, uk: 4, en: 5 };
const KIND_ORDER: Record<string, number> = { parent: 0, letter: 1, coaching: 2, stimulus: 0 };

type Planned = AudioJob & { spec: Spec; hash: string };

function plan(cache: TtsCache): { todo: Planned[]; upToDate: number; human: string[] } {
  const jobs = allAudioJobs(LOCALES as unknown as Record<string, Record<string, unknown>>, only);
  const todo: Planned[] = [];
  const human: string[] = [];
  let upToDate = 0;
  for (const j of jobs) {
    const spec = specFor(j.kind, j.locale);
    const hash = hashOf(j.text, spec);
    const exists = fs.existsSync(path.join(OUT, `${j.rel}.mp3`));
    const cached = cache.clips[j.rel];
    if (exists && !cached) human.push(j.rel); // provided by hand: never overwrite
    else if (exists && cached?.hash === hash && !force) upToDate++;
    else todo.push({ ...j, spec, hash });
  }
  todo.sort((a, b) => PRIORITY[a.kind === "stimulus" ? "stimulus" : a.locale] - PRIORITY[b.kind === "stimulus" ? "stimulus" : b.locale] || KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
  return { todo, upToDate, human };
}

// ---------- nonwords (experimental) ----------

const NwrResult = (v: unknown) => v as { ppc: number; suggestedCorrect: boolean; recognized: string[] };

async function validateNwr(mp3: Buffer, phones: string[]) {
  const form = new FormData();
  form.append("audio", new Blob([new Uint8Array(mp3)], { type: "audio/mpeg" }), "clip.mp3");
  form.append("target", phones.join(" "));
  const res = await fetch(`${SCORING}/nwr`, { method: "POST", body: form });
  if (!res.ok) throw new Error(`/nwr ${res.status}`);
  return NwrResult(await res.json());
}

/** Syllable-separated first; a second spelling only if the first one is not heard cleanly. */
const nwrVariants = (syll: string) => [syll, syll.split("-").map((s) => s[0].toUpperCase() + s.slice(1)).join(". ") + "."];

async function runNwr(cache: TtsCache, budget: { left: number; mult: (m: string) => number }) {
  try {
    const h = await fetch(`${SCORING}/health`);
    if (!h.ok) throw new Error();
  } catch {
    console.error(`NWR experiment skipped: scoring service not reachable at ${SCORING}`);
    return;
  }
  const rows: string[] = [];
  for (const n of nwrJobs()) {
    const file = path.join(OUT, `${n.rel}.mp3`);
    const spec = specFor("nwr", "de");
    const prior = cache.nwr[n.id];
    if (fs.existsSync(file) && !cache.clips[n.rel]) {
      rows.push(`${n.id}  ${n.phones.join("")}  human recording present, not touched`);
      continue;
    }
    const variants = nwrVariants(n.text);
    const hashes = variants.map((v) => hashOf(v, spec));
    if (prior && prior.hashes.join() === hashes.join() && !force) {
      rows.push(`${n.id}  ${n.phones.join("")}  unchanged since last run: ${prior.kept ? "kept" : "needs a human recording"}`);
      continue;
    }
    const attempts: TtsCache["nwr"][string]["attempts"] = [];
    let kept = false;
    for (const [i, text] of variants.entries()) {
      const cost = text.length * budget.mult(spec.model);
      if (cost > budget.left) {
        attempts.push({ text, ppc: -1, suggestedCorrect: false, recognized: "skipped: quota" });
        break;
      }
      if (privacyViolations([{ rel: n.rel, text }]).length) throw new Error(`privacy check failed for ${n.rel}`);
      const mp3 = await synthesize(text, spec);
      budget.left -= cost;
      const r = await validateNwr(mp3, n.phones);
      attempts.push({ text, ppc: r.ppc, suggestedCorrect: r.suggestedCorrect, recognized: r.recognized.join(" ") });
      if (r.ppc === 1 && r.suggestedCorrect) {
        writeAtomic(file, mp3);
        cache.clips[n.rel] = { hash: hashes[i], text, provider: spec.provider, model: spec.model, voice: spec.voice, chars: text.length, generatedAt: new Date().toISOString() };
        kept = true;
        break;
      }
    }
    if (!kept && cache.clips[n.rel] && fs.existsSync(file)) {
      // A previously kept TTS file that no longer validates is removed: better browser speech than a wrong stimulus.
      fs.rmSync(file);
      delete cache.clips[n.rel];
    }
    cache.nwr[n.id] = { phones: n.phones.join(" "), hashes, kept, attempts };
    saveCache(cache);
    rows.push(`${n.id}  ${n.phones.join("")}  ${attempts.map((a) => `"${a.text}" ppc ${a.ppc} ${a.suggestedCorrect ? "correct" : "not correct"} [${a.recognized}]`).join("  →  ")}  ⇒ ${kept ? "KEPT" : "needs a human recording"}`);
  }
  console.log("\nNonword experiment (kept only if /nwr gives ppc 1.0 and suggests correct):");
  for (const r of rows) console.log("  " + r);
}

// ---------- /stage answer clip ----------

/** A synthetic "child's answer" for the pitch stage: a generic nonword, no child data (NFR-4). */
async function runStage(cache: TtsCache) {
  const rel = stageJson.answer.file.replace(/^\/audio\//, "").replace(/\.mp3$/, "");
  const text = stageJson.answer.text;
  const spec = specFor("nwr", "de");
  const hash = hashOf(text, spec);
  const file = path.join(OUT, `${rel}.mp3`);
  if (fs.existsSync(file) && !cache.clips[rel]) return console.log(`${rel}.mp3 is a human recording, not touched`);
  if (fs.existsSync(file) && cache.clips[rel]?.hash === hash && !force) return console.log(`${rel}.mp3 up to date`);
  const bad = privacyViolations([{ rel, text }]);
  if (bad.length) throw new Error(`Privacy check failed (NFR-4), nothing sent: ${bad.join("; ")}`);
  writeAtomic(file, await synthesize(text, spec));
  cache.clips[rel] = { hash, text, provider: spec.provider, model: spec.model, voice: spec.voice, chars: text.length, generatedAt: new Date().toISOString() };
  saveCache(cache);
  console.log(`wrote ${rel}.mp3 (${text.length} chars)`);
}

// ---------- main ----------

async function main() {
  const cache = loadCache();
  if (stageOnly) return runStage(cache);
  const { todo, upToDate, human } = plan(cache);

  const bad = privacyViolations(todo);
  if (bad.length) {
    console.error(`Privacy check failed (NFR-4), nothing sent:\n  ${bad.join("\n  ")}`);
    process.exitCode = 1;
    return;
  }
  console.log(`Privacy check: ${todo.length} texts, no names or placeholders.`);

  const q = await quota();
  const mult = (m: string) => q?.multipliers[m] ?? 1;
  const reserve = Number(process.env.TTS_RESERVE ?? 300);
  const left = q ? q.limit - q.used - reserve : Infinity;

  const byLang = new Map<string, { n: number; chars: number; credits: number }>();
  for (const j of todo) {
    const k = j.kind === "stimulus" ? "de stimuli" : j.locale;
    const e = byLang.get(k) ?? { n: 0, chars: 0, credits: 0 };
    e.n++;
    e.chars += j.text.length;
    e.credits += j.text.length * mult(j.spec.model);
    byLang.set(k, e);
  }
  const total = [...byLang.values()].reduce((a, e) => ({ n: a.n + e.n, chars: a.chars + e.chars, credits: a.credits + e.credits }), { n: 0, chars: 0, credits: 0 });
  console.log(`\nTo generate (${upToDate} up to date, ${human.length} provided by hand and left alone):`);
  for (const [k, e] of byLang) console.log(`  ${k.padEnd(11)} ${String(e.n).padStart(4)} clips ${String(e.chars).padStart(6)} chars ${String(Math.round(e.credits)).padStart(6)} credits`);
  console.log(`  ${"total".padEnd(11)} ${String(total.n).padStart(4)} clips ${String(total.chars).padStart(6)} chars ${String(Math.round(total.credits)).padStart(6)} credits`);
  if (q) console.log(`Quota: ${q.used}/${q.limit} used, ${q.limit - q.used} left, keeping ${reserve} in reserve → ${Math.max(0, left)} available.`);

  // The nonword experiment is small but ranks above English parent audio, so budget it first.
  const nwrCost = withNwr && provider === "elevenlabs" ? nwrJobs().reduce((a, n) => a + nwrVariants(n.text).join("").length * mult(specFor("nwr", "de").model), 0) : 0;
  if (nwrCost) console.log(`NWR experiment: up to ${Math.round(nwrCost)} credits set aside.`);
  const forClips = left - nwrCost;

  let selected = todo;
  if (total.credits > forClips) {
    if (!fit) {
      console.error(`\nNot enough quota for everything (${Math.round(total.credits)} > ${Math.round(forClips)}). Rerun with --fit to generate in priority order, or raise the quota.`);
      process.exitCode = 1;
      return;
    }
    let budget = forClips;
    selected = [];
    for (const j of todo) {
      const c = j.text.length * mult(j.spec.model);
      if (c <= budget) {
        selected.push(j);
        budget -= c;
      }
    }
    console.log(`--fit: generating ${selected.length}/${todo.length} clips in priority order; ${todo.length - selected.length} stay on browser speech.`);
  }
  if (dryRun) {
    for (const j of selected) console.log(`would write ${j.rel}.mp3  (${j.text.length} chars, ${j.spec.model})`);
    return;
  }

  let failed = 0;
  let written = 0;
  let spent = 0;
  for (const j of selected) {
    try {
      const mp3 = await synthesize(j.text, j.spec);
      writeAtomic(path.join(OUT, `${j.rel}.mp3`), mp3);
      cache.clips[j.rel] = { hash: j.hash, text: j.text, provider: j.spec.provider, model: j.spec.model, voice: j.spec.voice, chars: j.text.length, generatedAt: new Date().toISOString() } satisfies TtsClip;
      saveCache(cache);
      spent += j.text.length * mult(j.spec.model);
      written++;
      console.log(`wrote ${j.rel}.mp3`);
    } catch (e) {
      failed += 1;
      console.error(`FAILED ${j.rel}: ${e instanceof Error ? e.message : String(e)}`);
      // The subscription endpoint's usage figure lags behind, so the API's own quota error is the real stop.
      if (e instanceof Error && /quota_exceeded|401/.test(e.message)) break;
    }
  }
  const notTried = selected.length - written - failed;
  console.log(`\n${written}/${selected.length} written, ${failed} failed${notTried ? `, ${notTried} not attempted (quota)` : ""}, ~${Math.round(spent)} credits.`);

  if (withNwr && provider === "elevenlabs") await runNwr(cache, { left: left - spent, mult });
  else console.log("NWR stimuli: recorded by a person (or try --nwr with TTS_PROVIDER=elevenlabs).");
  if (failed) process.exitCode = 1;
}

void main();
