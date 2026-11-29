import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { isHostedDemo } from "@/lib/hosted";
import "../globals.css";

export const metadata: Metadata = { title: "Echo", description: "Sprachscreening für jedes Kind (Prototyp)" };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function TeacherRootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const messages = await getMessages();
  return (
    <html lang={locale} dir="ltr">
      <body className="min-h-dvh bg-slate-50 text-slate-900 antialiased">
        <NextIntlClientProvider locale={locale} messages={messages}>
          {children}
          {isHostedDemo() && <HostedBadge label={(await getTranslations("common"))("hostedBadge")} />}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

function HostedBadge({ label }: { label: string }) {
  return (
    <div className="pointer-events-none fixed bottom-2 start-2 z-50 rounded-full bg-amber-300 px-3 py-1 text-xs font-semibold text-amber-950 shadow print:hidden" data-testid="hosted-badge">
      {label}
    </div>
  );
}
