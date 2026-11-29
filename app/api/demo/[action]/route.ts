import { NextResponse } from "next/server";
import { z } from "zod";
import { demoStatus, heroPending, heroSubmitScripted } from "@/lib/demo";
import { demoGuard } from "@/lib/demo-guard";
import { setCachedScoring } from "@/lib/scoring/mode";
import { stageConfig } from "@/lib/stage/config";
import { stageReset, stageStatus } from "@/lib/stage/server";
import { TEACHER_COOKIE } from "@/lib/teacher";
import { PARENT_LOCALE_COOKIE, TEACHER_LOCALE_COOKIE } from "@/lib/locales";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ action: string }> }) {
  const blocked = demoGuard();
  if (blocked) return blocked;
  const action = (await params).action;
  if (action === "stage-status") return NextResponse.json(await stageStatus());
  if (action !== "status") return NextResponse.json({ error: "unknown" }, { status: 404 });
  return NextResponse.json(await demoStatus(req.headers));
}

export async function POST(req: Request, { params }: { params: Promise<{ action: string }> }) {
  const blocked = demoGuard();
  if (blocked) return blocked;
  const action = (await params).action;
  if (action === "stage-reset") {
    // /stage: teacher UI in English for the jury; the parent phone opens in the stage language.
    const { teacherId, status } = await stageReset();
    const res = NextResponse.json(status);
    res.cookies.set(TEACHER_COOKIE, teacherId, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    res.cookies.set(TEACHER_LOCALE_COOKIE, "en", { path: "/", sameSite: "lax" });
    res.cookies.set(PARENT_LOCALE_COOKIE, stageConfig.parentLocale, { path: "/", sameSite: "lax" });
    return res;
  }
  if (action === "hero-pending") await heroPending();
  else if (action === "hero-submit") await heroSubmitScripted();
  else if (action === "cached-scoring") {
    const body = z.object({ on: z.boolean() }).safeParse(await req.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "bad body" }, { status: 400 });
    setCachedScoring(body.data.on);
  } else return NextResponse.json({ error: "unknown" }, { status: 404 });
  return NextResponse.json(await demoStatus(req.headers));
}
