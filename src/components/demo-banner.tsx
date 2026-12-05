"use client";

import { FlaskConical, RotateCcw, UserPlus } from "lucide-react";
import { resetDemo } from "@/lib/demo/client";

/** Shown at the top of /demo so visitors always know the data is sample data. */
export function DemoBanner() {
  return (
    <div
      role="region"
      aria-label="Demo mode"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-violet-300/25 bg-violet-500/[0.12] px-4 py-2.5 text-sm sm:px-7"
    >
      <p className="flex w-full min-w-0 items-center gap-2 text-white/90 sm:w-auto sm:flex-1">
        <FlaskConical size={16} className="shrink-0 text-violet-200" aria-hidden />
        <span>
          <span className="font-semibold text-white">You&apos;re trying LifeOS with sample data.</span>{" "}
          <span className="hidden md:inline">Add, tick and delete anything, and ask Nova. </span>
          Changes stay in this browser only.
        </span>
      </p>
      <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
        <button
          type="button"
          onClick={() => {
            resetDemo();
            window.location.reload();
          }}
          className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-white/80 hover:bg-white/10 hover:text-white"
        >
          <RotateCcw size={14} aria-hidden /> Reset demo
        </button>
        <a href="/login?mode=signup" className="nova-solid flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold">
          <UserPlus size={14} aria-hidden /> Create free account
        </a>
      </div>
    </div>
  );
}
