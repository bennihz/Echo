import { audioManifest } from "@/lib/audio/manifest";
import { get, letterAudioFileKey } from "@/lib/audio-scripts";
import { items, questionnaire, seed } from "@/lib/content/load";
import { RouteSchema } from "@/lib/content/schemas";
import { db } from "@/lib/db";
import { demoReset, heroPending } from "@/lib/demo";
import { loadMessages } from "@/lib/messages";
import { cachedScoringForced, setCachedScoring } from "@/lib/scoring/mode";
import { stageConfig } from "./config";

/** The hero is the key child whose parent check is pending in seed.json (Emir), as in lib/demo.ts. */
const heroSeed = () => {
  const c = seed.keyChildren.find((k) => k.parentCheck.status === "pending");
  if (!c || c.parentCheck.status !== "pending") throw new Error("no hero child in seed.json");
  return { firstName: c.firstName, scripted: c.parentCheck.scripted };
};

/** Static inputs for the stage page: audio URLs, scripted answers in question order, subtitle. */
export function stageProps() {
  const hero = heroSeed();
  const item = items.nwr.find((i) => i.id === stageConfig.heroItem);
  if (!item) throw new Error(`stage.json heroItem ${stageConfig.heroItem} not in items.json`);
  const lang = hero.scripted.language;
  const msgs = loadMessages(lang === "de" || lang === "en" || lang === "tr" || lang === "ar" || lang === "uk" ? lang : "tr").messages;
  const multi = letterAudioFileKey(msgs, "refer", true);
  const letterAudio = [`/audio/${lang}/${multi}.mp3`, `/audio/${lang}/letter_refer.mp3`];
  const en = loadMessages("en").messages;
  const subtitle = stageConfig.letterSubtitleKeys.map((keys) => keys.map((k) => (get(en, k) ?? "").replace("{childName}", hero.firstName)).join(" "));
  const answers = questionnaire.questions.map((q) => ({ id: q.id, option: hero.scripted.answers[q.id] })).filter((a): a is { id: string; option: string } => Boolean(a.option));
  return {
    heroName: hero.firstName,
    item: { id: item.id, text: item.text },
    parentLanguage: lang,
    answers,
    subtitle,
    audio: {
      prompt: `/audio/stimuli/nwr/${item.id}.mp3`,
      answer: stageConfig.answer.file,
      question1: `/audio/${lang}/parent.${questionnaire.questions[0].id}.text.mp3`,
      letterCandidates: letterAudio,
    },
  };
}
export type StageProps = ReturnType<typeof stageProps>;

/** Which stage audio files the server can serve (letter: the first candidate that exists). */
function audioCheck(p: StageProps) {
  const served = new Set(["stage", "stimuli", p.parentLanguage].flatMap((d) => audioManifest(d)));
  const letter = p.audio.letterCandidates.find((u) => served.has(u)) ?? null;
  const missing = [p.audio.prompt, p.audio.answer, p.audio.question1].filter((u) => !served.has(u));
  if (!letter) missing.push(p.audio.letterCandidates[0]);
  return { letter, missing };
}

export async function stageStatus() {
  const p = stageProps();
  const child = await db.child.findFirstOrThrow({ where: { firstName: p.heroName, isGuest: false } });
  const [open, latest] = await Promise.all([
    db.parentCheck.findFirst({ where: { childId: child.id, completedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } }),
    db.result.findFirst({ where: { childId: child.id }, orderBy: { createdAt: "desc" } }),
  ]);
  const audio = audioCheck(p);
  const route = RouteSchema.parse(latest?.route ?? "pending");
  const provisional = latest?.provisional ?? true;
  const cachedScoring = cachedScoringForced();
  const problems = [
    ...(open ? [] : ["no open parent check"]),
    ...(route === "recheck" && provisional ? [] : [`hero route is ${route}${provisional ? " (provisional)" : ""}`]),
    ...(cachedScoring ? [] : ["cached scoring off"]),
    ...audio.missing.map((u) => `missing ${u}`),
  ];
  return { childId: child.id, token: open?.token ?? null, resultId: latest?.id ?? null, route, provisional, cachedScoring, letterAudio: audio.letter, problems, ready: problems.length === 0 };
}

/** R on the stage: full demo reset, a fresh parent-check token for the hero, cached scoring on. */
export async function stageReset() {
  setCachedScoring(true);
  const teacher = await demoReset();
  await heroPending();
  return { teacherId: teacher.id, status: await stageStatus() };
}
