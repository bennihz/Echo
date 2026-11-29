import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeft } from "lucide-react";
import { DoctorSummary } from "@/components/print/doctor-summary";
import { PrintButton } from "@/components/print/print-button";
import { getResultView } from "@/lib/results";

export default async function DoctorPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> }) {
  const [{ id }, { lang }] = await Promise.all([params, searchParams]);
  const view = await getResultView(id);
  if (!view) notFound();
  const t = await getTranslations();
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-4 print:hidden">
        <Link href={`/results/${view.id}`} className="inline-flex items-center gap-1 text-sm text-slate-600 hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> {t("result.title")}: {view.child.firstName}
        </Link>
        <PrintButton label={t("doctor.savePdf")} />
      </div>
      {/* German by default (FR-10); ?lang=en only for the pitch stage. */}
      <DoctorSummary view={view} locale={lang === "en" ? "en" : "de"} />
    </div>
  );
}
