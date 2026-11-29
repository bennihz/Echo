import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { StageApp } from "@/components/stage/stage-app";
import { items, scoredItems } from "@/lib/content/load";
import { isDemoMode } from "@/lib/dates";
import { loadMessages } from "@/lib/messages";
import { stageConfig } from "@/lib/stage/config";
import { stageProps } from "@/lib/stage/server";

export const dynamic = "force-dynamic";

/** ~50 s pitch walkthrough of the real screens (demo mode only, like /demo). Teacher UI in English for the jury. */
export default async function StagePage() {
  if (!isDemoMode()) notFound();
  const props = stageProps();
  const scored = scoredItems(items.nwr);
  const item = items.nwr.find((i) => i.id === stageConfig.heroItem)!;
  return (
    <NextIntlClientProvider locale="en" messages={loadMessages("en").messages} timeZone="Europe/Berlin">
      <StageApp config={stageConfig} props={props} item={item} itemN={scored.findIndex((i) => i.id === item.id) + 1} itemTotal={scored.length} />
    </NextIntlClientProvider>
  );
}
