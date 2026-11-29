import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { LogOut } from "lucide-react";
import { logout, setTeacherLocale } from "@/app/(teacher)/actions";
import { isDemoMode } from "@/lib/dates";
import { isAdmin } from "@/lib/hosted";
import { EchoBat } from "@/components/child/echo-bat";

type Props = { kitaName: string; groupName: string; teacherName: string };

export async function TopBar({ kitaName, groupName, teacherName }: Props) {
  const t = await getTranslations();
  const locale = await getLocale();
  // Hosted demo: admin links only for the device holding the admin cookie (always true locally).
  const admin = await isAdmin();
  return (
    <header className="sticky top-0 z-30 border-b bg-white/90 backdrop-blur print:hidden">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
        <Link href="/dashboard" className="flex items-center gap-2 font-semibold">
          <EchoBat className="size-8" />
          <span>{t("common.appName")}</span>
        </Link>
        <span className="hidden truncate text-sm text-slate-600 lg:inline">
          {kitaName} · {groupName}
        </span>
        <nav className="ms-auto flex items-center gap-0.5 whitespace-nowrap text-sm">
          <Link className="rounded-md px-2.5 py-2 hover:bg-slate-100" href="/dashboard">{t("nav.dashboard")}</Link>
          {isDemoMode() && admin && <Link className="rounded-md px-2.5 py-2 hover:bg-slate-100" href="/demo">{t("nav.demo")}</Link>}
          <Link className="rounded-md px-2.5 py-2 hover:bg-slate-100" href="/followups">{t("nav.followups")}</Link>
          {admin && <Link className="rounded-md px-2.5 py-2 hover:bg-slate-100" href="/settings">{t("nav.settings")}</Link>}
          <Link className="rounded-md px-2.5 py-2 hover:bg-slate-100" href="/about">{t("nav.about")}</Link>
          <form action={setTeacherLocale}>
            <input type="hidden" name="locale" value={locale === "de" ? "en" : "de"} />
            <button className="rounded-md px-2.5 py-2 hover:bg-slate-100">{t("common.languageToggle")}</button>
          </form>
          <span className="hidden px-2 text-slate-500 xl:inline">{teacherName}</span>
          <form action={logout}>
            <button className="flex items-center gap-1 rounded-md px-3 py-2 hover:bg-slate-100" aria-label={t("common.logout")}>
              <LogOut className="size-4" />
            </button>
          </form>
        </nav>
      </div>
    </header>
  );
}
