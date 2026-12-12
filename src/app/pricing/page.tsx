import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { PLAN_LIMITS } from "@/lib/plans";

export const metadata: Metadata = { title: "Free plan | LifeOS" };

const FREE = [
  "Tasks, calendar, money, goals and career tracker",
  `${PLAN_LIMITS.free.docs} documents, up to ${PLAN_LIMITS.free.fileMb} MB each`,
  `${PLAN_LIMITS.free.novaPerDay} Nova messages a day`,
  "Voice, accessibility and the installable app",
];

function List({ items }: { items: string[] }) {
  return (
    <ul className="mt-6 space-y-3 text-sm text-white/80">
      {items.map((i) => (
        <li key={i} className="flex gap-2"><Check size={18} className="shrink-0 text-amber-300" aria-hidden /> {i}</li>
      ))}
    </ul>
  );
}

export default function PricingPage() {
  return (
    <main className="min-h-screen bg-[#081012] px-5 py-12 text-white sm:py-20">
      <div className="mx-auto max-w-4xl">
        <Link href="/" className="text-sm font-semibold text-amber-300 hover:underline">← LifeOS</Link>
        <h1 className="mt-6 text-4xl font-bold tracking-tight sm:text-5xl">Free for everyone</h1>
        <p className="mt-3 max-w-xl text-white/70">LifeOS is free to use. These are the limits of the free plan.</p>

        <div className="mt-10 max-w-md">
          <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-7">
            <h2 className="text-xl font-semibold">Free</h2>
            <p className="mt-4 text-4xl font-bold">No cost</p>
            <p className="mt-1 text-sm text-white/60">No card needed</p>
            <List items={FREE} />
            <Link href="/login?mode=signup" className="mt-8 flex justify-center rounded-2xl bg-amber-400 px-4 py-3 font-semibold text-[#081012] hover:bg-amber-300">Create free account</Link>
          </section>

        </div>

        <p className="mt-8 text-sm text-white/55">
          No card, no trial, no adverts. See the <Link href="/privacy" className="underline">privacy policy</Link>.
        </p>
      </div>
    </main>
  );
}
