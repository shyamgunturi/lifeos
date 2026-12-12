import Link from "next/link";

/** Shared, readable layout for the privacy policy and account-deletion pages. */
export default function LegalPage({ title, updated, children }: { title: string; updated?: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[#081012] px-5 py-10 text-white sm:py-16">
      <article className="mx-auto max-w-2xl">
        <Link href="/" className="text-sm font-semibold text-amber-300 hover:underline">← LifeOS</Link>
        <h1 className="mt-6 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
        {updated && <p className="mt-2 text-sm text-white/60">Last updated {updated}</p>}
        <div className="legal mt-8 space-y-4 text-[15px] leading-7 text-white/80 [&_a]:text-cyan-200 [&_a]:underline [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-white [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-white">
          {children}
        </div>
        <footer className="mt-14 border-t border-white/10 pt-6 text-sm text-white/50">
          <Link href="/privacy" className="hover:text-white">Privacy policy</Link>
          <span className="mx-2">·</span>
          <Link href="/delete-account" className="hover:text-white">Delete your account</Link>
        </footer>
      </article>
    </main>
  );
}
