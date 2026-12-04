"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, CheckCircle2, Share, PlusSquare, MonitorSmartphone } from "lucide-react";
import { getInstallState, promptInstall, startPwa, subscribeInstall, type InstallState } from "@/lib/pwa";

/** Starts the service worker and install listeners once, from the root layout. */
export function PwaRegister() {
  useEffect(() => {
    startPwa();
  }, []);
  return null;
}

export function useInstallState(): InstallState {
  return useSyncExternalStore(subscribeInstall, getInstallState, () => "unsupported" as const);
}

/** Compact button for the sidebar; only shows when the browser can install LifeOS right now. */
export function InstallAppButton({ className = "" }: { className?: string }) {
  const state = useInstallState();
  if (state !== "available") return null;
  return (
    <button type="button" onClick={() => void promptInstall()} className={`nova-solid flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold ${className}`}>
      <Download size={16} aria-hidden /> Install app
    </button>
  );
}

/** Full explanation card for Settings, covering every platform. */
export function InstallAppCard() {
  const state = useInstallState();
  const [result, setResult] = useState("");

  return (
    <section className="home-card rounded-3xl p-6" aria-label="Install LifeOS">
      <h2 className="mb-2 flex items-center gap-2 text-lg font-bold">
        <MonitorSmartphone size={19} className="text-violet-200" aria-hidden /> Install LifeOS
      </h2>
      <p className="mb-4 text-sm text-white/70">
        Use LifeOS like a normal app: its own window and icon, on your phone&apos;s home screen, taskbar or dock.
      </p>

      {state === "installed" && (
        <p className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
          <CheckCircle2 size={17} aria-hidden /> LifeOS is installed on this device.
        </p>
      )}

      {state === "available" && (
        <button
          type="button"
          className="nova-btn-primary"
          onClick={async () => setResult((await promptInstall()) ? "Installed. You can open LifeOS from your apps." : "No problem. You can install it any time from here.")}
        >
          <Download size={16} aria-hidden /> Install LifeOS
        </button>
      )}

      {state === "ios" && (
        <ol className="space-y-2 text-sm text-white/80">
          <li className="flex items-center gap-2"><span className="font-bold text-violet-200">1.</span> Open LifeOS in Safari.</li>
          <li className="flex items-center gap-2"><span className="font-bold text-violet-200">2.</span> Tap Share <Share size={15} aria-label="Share icon" />.</li>
          <li className="flex items-center gap-2"><span className="font-bold text-violet-200">3.</span> Choose Add to Home Screen <PlusSquare size={15} aria-label="Add icon" />, then Add.</li>
        </ol>
      )}

      {state === "unsupported" && (
        <ul className="space-y-2 text-sm text-white/80">
          <li><span className="font-semibold text-white">Chrome or Edge (Windows, Mac, Android):</span> use the install icon at the right of the address bar, or the browser menu, then Install LifeOS.</li>
          <li><span className="font-semibold text-white">iPhone or iPad:</span> in Safari, tap Share, then Add to Home Screen.</li>
          <li><span className="font-semibold text-white">Firefox:</span> open LifeOS in Chrome, Edge or Safari to install it.</li>
        </ul>
      )}

      {result && <p role="status" className="mt-3 text-sm text-white/80">{result}</p>}
    </section>
  );
}
