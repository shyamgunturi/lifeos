import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import Link from "next/link";
import { Check } from "lucide-react";
import { PLAN_LIMITS, priceFor, COUNTRY_NAMES } from "@/lib/plans";
import { CONTACT_EMAIL } from "@/lib/legal";

export const metadata: Metadata = { title: "Pricing | LifeOS" };

const FREE = [
  "Tasks, calendar, money, goals and career tracker",
  `${PLAN_LIMITS.free.docs} documents, up to ${PLAN_LIMITS.free.fileMb} MB each`,
  `${PLAN_LIMITS.free.novaPerDay} Nova messages a day`,
  "Voice, accessibility and the installable app",
];
const PRO = [
  "Everything in Free",
  `${PLAN_LIMITS.pro.docs} documents`,
  `${PLAN_LIMITS.pro.novaPerDay} Nova messages a day`,
  "Early access to new features",
];

/** Reads the visitor's country from the hosting network (Vercel) to show a local price. */
async function ProPrice() {
  const country = (await headers()).get("x-vercel-ip-country");
  const price = priceFor(country);
  const where = country && COUNTRY_NAMES[country.toUpperCase()];
  return (
    <>
      <p className="mt-4 text-4xl font-bold">{price.monthly}<span className="text-base font-medium text-white/60"> / month</span></p>
      <p className="mt-1 text-sm text-white/60">or {price.yearly} a year{where ? ` · price for ${where}` : ""}</p>
    </>
  );
}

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
  const subject = encodeURIComponent("LifeOS Pro waitlist");
  return (
    <main className="min-h-screen bg-[#081012] px-5 py-12 text-white sm:py-20">
      <div className="mx-auto max-w-4xl">
        <Link href="/" className="text-sm font-semibold text-amber-300 hover:underline">← LifeOS</Link>
        <h1 className="mt-6 text-4xl font-bold tracking-tight sm:text-5xl">Simple pricing</h1>
        <p className="mt-3 max-w-xl text-white/70">Start free. Upgrade when you need more room and more of Nova. Prices are set for your country.</p>

        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <section className="rounded-3xl border border-white/10 bg-white/[0.03] p-7">
            <h2 className="text-xl font-semibold">Free</h2>
            <p className="mt-4 text-4xl font-bold">No cost<span className="text-base font-medium text-white/60"> forever</span></p>
            <p className="mt-1 text-sm text-white/60">No card needed</p>
            <List items={FREE} />
            <Link href="/login?mode=signup" className="mt-8 flex justify-center rounded-2xl bg-amber-400 px-4 py-3 font-semibold text-[#081012] hover:bg-amber-300">Create free account</Link>
          </section>

          <section className="rounded-3xl border border-cyan-300/40 bg-cyan-300/[0.05] p-7">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Pro</h2>
              <span className="rounded-full bg-cyan-300/15 px-3 py-1 text-xs font-semibold text-cyan-100">Coming soon</span>
            </div>
            <Suspense fallback={<p className="mt-4 h-14 text-white/50">Loading your local price…</p>}>
              <ProPrice />
            </Suspense>
            <List items={PRO} />
            <a href={`mailto:${CONTACT_EMAIL}?subject=${subject}`} className="mt-8 flex justify-center rounded-2xl border border-cyan-300/40 px-4 py-3 font-semibold text-cyan-100 hover:bg-cyan-300/10">Join the waitlist</a>
          </section>
        </div>

        <p className="mt-8 text-sm text-white/55">
          Pro is not on sale yet, so nobody is charged today. When it launches, prices include local taxes where required,
          and you can cancel any time. See the <Link href="/privacy" className="underline">privacy policy</Link>.
        </p>
      </div>
    </main>
  );
}
