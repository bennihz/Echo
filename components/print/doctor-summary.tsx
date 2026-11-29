import { getTranslations } from "next-intl/server";
import { formatAge, formatDate, formatYearMonth, monthsBetween } from "@/lib/dates";
import type { ResultView } from "@/lib/results";

const PARENT_ORDER = ["q1", "q2", "q3", "q5", "q6", "q4", "q7", "q9", "q8", "q10"];

/**
 * FR-10: one A4 page in clinical German. The child appears as first name and birth month only,
 * plus a blank name line the parent fills in (FR-10.3). The only place the word
 * "Sprachentwicklungsstörung" may appear (CLAUDE.md rule 2); it uses the clinical rationales (D9).
 */
/** `locale` defaults to German (the real use); English exists only for an international audience (/stage). */
export async function DoctorSummary({ view, locale = "de" }: { view: ResultView; locale?: "de" | "en" }) {
  const t = await getTranslations({ locale });
  const e = view.evaluation;
  const m = e.measures;
  const s = view.screening;
  const band = view.band;
  const sig = (id: string) => e.signals.find((x) => x.id === id);
  const screenedAt = view.session?.completedAt ? new Date(view.session.completedAt) : new Date(view.createdAt);
  const assess = (id: string) => {
    const x = sig(id);
    if (!x || !x.evaluated) return t("doctor.notEvaluated");
    return x.fired ? t("doctor.below") : t("doctor.ok");
  };
  const deLow = e.notes.some((n) => n.id === "IND-DE-LOW") || sig("IND-DE-LOW-LONG")?.fired;
  const compositeAssess = m.germanComposite === undefined ? t("doctor.notEvaluated") : deLow ? t("doctor.below") : t("doctor.ok");
  const fired = e.signals.filter((x) => x.fired);
  const langs = view.child.languages.map((l) => (t.has(`lang.${l}`) ? t(`lang.${l}`) : l)).join(", ");

  const cell = "border border-slate-300 px-2 py-1 align-top";
  return (
    <article lang={locale} className="mx-auto grid w-full max-w-[210mm] gap-3 bg-white p-8 text-[12px] leading-snug shadow-sm print:max-w-none print:p-0 print:shadow-none" data-testid="doctor-summary">
      <header className="border-b-2 border-slate-800 pb-2">
        <h1 className="text-[16px] font-bold">{t("doctor.header")}</h1>
        <p className="mt-1 text-slate-700">
          {t("doctor.kita")}: {view.kita.name}, {view.kita.city} · {t("doctor.group")}: {view.kita.group}
          {view.teacherName && ` · ${t("doctor.teacher")}: ${view.teacherName}`} · {t("doctor.screeningDate")}: {formatDate(screenedAt, locale)} ·{" "}
          {t("doctor.indicatorSet")}: {view.indicatorSetVersion}
        </p>
      </header>

      <section className="grid grid-cols-2 gap-4">
        <div>
          <h2 className="mb-1 font-bold">{t("doctor.child")}</h2>
          <p>{t("doctor.firstName")}: {view.child.firstName}</p>
          <p>{t("doctor.birthMonth")}: {formatYearMonth(view.child.birthMonth, locale)}</p>
          <p>{t("doctor.ageAtScreening")}: {formatAge(m.ageMonths)}</p>
          <p className="mt-2">{t("doctor.nameLine")}</p>
        </div>
        <div>
          <h2 className="mb-1 font-bold">{t("doctor.languages")}</h2>
          <p>{t("doctor.homeLanguages")}: {langs}</p>
          <p>{t("doctor.strongest")}: {t.has(`lang.${view.child.strongestLanguage}`) ? t(`lang.${view.child.strongestLanguage}`) : view.child.strongestLanguage}</p>
          <p>
            {t("doctor.germanSince")}: {formatYearMonth(view.child.germanExposureStart, locale)} ({t("doctor.germanMonths", { n: monthsBetween(view.child.germanExposureStart, screenedAt) })})
          </p>
          <p>{t("doctor.attendance")}: {t("doctor.attendanceValue", { group: view.kita.group })}</p>
        </div>
      </section>

      {s && (
        <section>
          <h2 className="mb-1 font-bold">{t("doctor.results")}</h2>
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-slate-100 text-start">
                <th className={`${cell} text-start`}>{t("doctor.task")}</th>
                <th className={`${cell} text-start`}>{t("doctor.result")}</th>
                <th className={`${cell} text-start`}>{t("doctor.threshold")}</th>
                <th className={`${cell} text-start`}>{t("doctor.assessment")}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className={cell}>{t("task.nwr")}</td>
                <td className={cell}>{s.nwrCorrect}/8</td>
                <td className={cell}>{band ? `< ${band.nwrLowBelow}/8` : "–"}</td>
                <td className={cell}>{assess("IND-NWR-LOW")}</td>
              </tr>
              <tr>
                <td className={cell}>{t("task.sr")}</td>
                <td className={cell}>{s.srPoints}/12</td>
                <td className={cell}>–</td>
                <td className={cell}>–</td>
              </tr>
              <tr>
                <td className={cell}>{t("task.comp")}</td>
                <td className={cell}>{s.compCorrect}/6</td>
                <td className={cell}>–</td>
                <td className={cell}>–</td>
              </tr>
              <tr>
                <td className={cell}>{t("task.composite")}</td>
                <td className={cell}>
                  {m.germanComposite?.toFixed(2) ?? "–"} <span className="text-slate-600">({t("doctor.compositeNote", { n: m.exposureMonths })})</span>
                </td>
                <td className={cell}>{band ? `< ${band.germanLowBelow.toFixed(2)}` : "–"}</td>
                <td className={cell}>{compositeAssess}</td>
              </tr>
            </tbody>
          </table>
        </section>
      )}

      <section>
        <h2 className="mb-1 font-bold">{t("doctor.parentReport")}</h2>
        {view.parent ? (
          <>
            {view.parent.language && <p className="mb-1 text-slate-600">{t("doctor.parentLanguage", { lang: t(`lang.${view.parent.language}`) })}</p>}
            <table className="w-full border-collapse">
              <tbody>
                {PARENT_ORDER.map((q) => {
                  const a = view.parent?.answers[q];
                  return (
                    <tr key={q}>
                      <td className={`${cell} w-1/2`}>{t(`doctor.pq.${q}`)}</td>
                      <td className={cell}>{a ? t(`parent.${q}.opt.${a}`) : "–"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        ) : (
          <p>{t("doctor.parentMissing")}</p>
        )}
      </section>

      <section>
        <h2 className="mb-1 font-bold">{t("doctor.assessmentTitle")}</h2>
        <p className="font-semibold">
          {t(`route.${view.route}.label`)}
          {view.provisional && ` (${t("common.provisional")})`}
        </p>
        {view.route === "refer" && <p className="font-semibold">{t("doctor.referText")}</p>}
        {fired.length === 0 ? (
          <p>{t("doctor.noSignals")}</p>
        ) : (
          <ul className="mt-1 list-disc ps-5">
            {fired.map((x) => (
              <li key={x.id}>
                <strong>{t(x.titleKey)}</strong> ({x.id}; {String(x.value)}, {x.threshold}): {t.has(`${x.rationaleKey}Clinical`) ? t(`${x.rationaleKey}Clinical`) : t(x.rationaleKey)}
              </li>
            ))}
          </ul>
        )}
        {e.notes.length > 0 && (
          <p className="mt-1">
            <strong>{t("doctor.notes")}:</strong> {e.notes.map((n) => t(n.messageKey)).join(" ")}
          </p>
        )}
      </section>

      <section>
        <h2 className="mb-1 font-bold">{t("doctor.nextSteps")}</h2>
        <p>{t("doctor.nextStepsText")}</p>
      </section>

      <footer className="mt-2 border-t pt-2 text-[11px] font-semibold">{t("doctor.footer")}</footer>
    </article>
  );
}
