"use client";

import { useSyncExternalStore } from "react";
import DashboardClient from "../dashboard-client";
import { demoUser } from "@/lib/demo/client";

const subscribe = () => () => {};

/** Public demo: the real LifeOS app, backed by a private in-browser sandbox. */
export default function DemoPage() {
  // Render only in the browser, where the sandbox (localStorage) exists.
  const ready = useSyncExternalStore(subscribe, () => true, () => false);

  if (!ready) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#081012] text-white">
        <div className="text-center">
          <div className="text-3xl font-bold">LifeOS</div>
          <p className="mt-3 text-sm text-white/70">Loading the demo…</p>
        </div>
      </main>
    );
  }

  return <DashboardClient user={demoUser()} />;
}
