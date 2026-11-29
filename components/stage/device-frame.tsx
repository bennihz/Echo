"use client";

import { forwardRef } from "react";
import { cn } from "@/lib/utils";

type Props = { width: number; height: number; scale: number; bezel: number; radius: number; label: string; dim: boolean; children: React.ReactNode; testId: string };

/** A device drawn at its logical size and scaled to the stage; children use logical pixels. */
export const DeviceFrame = forwardRef<HTMLDivElement, Props>(function DeviceFrame({ width, height, scale, bezel, radius, label, dim, children, testId }, ref) {
  const outerW = (width + 2 * bezel) * scale;
  const outerH = (height + 2 * bezel) * scale;
  return (
    <figure className={cn("flex flex-col items-center gap-2 transition-[opacity,filter] duration-300", dim && "opacity-35 saturate-50")} data-testid={testId} data-dim={dim}>
      <div className="relative shrink-0 bg-[#0c0816] shadow-[0_20px_60px_rgba(0,0,0,0.5)] ring-1 ring-white/15" style={{ width: outerW, height: outerH, borderRadius: radius * scale }}>
        <div
          ref={ref}
          className="absolute overflow-hidden bg-white"
          style={{ left: bezel * scale, top: bezel * scale, width, height, transform: `scale(${scale})`, transformOrigin: "top left", borderRadius: (radius - bezel) }}
        >
          {children}
        </div>
      </div>
      <figcaption className="text-sm font-medium uppercase tracking-widest text-white/60">{label}</figcaption>
    </figure>
  );
});
