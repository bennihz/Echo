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
  const game = <T extends { id: string; practice?: boolean }>(list: T[], id: string) => {
    const scored = scoredItems(list);
    const item = list.find((i) => i.id === id)!;
    return { item, n: scored.findIndex((i) => i.id === id) + 1, total: scored.length };
  };
  return (
    <NextIntlClientProvider locale="en" messages={loadMessages("en").messages} timeZone="Europe/Berlin">
      <StageApp config={stageConfig} props={props} nwr={game(items.nwr, stageConfig.heroItem)} comp={game(items.comp, stageConfig.compItem.id)} />
    </NextIntlClientProvider>
  );
}
