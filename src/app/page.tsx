
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import DashboardClient from "./dashboard-client";

export default function Home() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <AuthenticatedDashboard />
    </Suspense>
  );
}

async function AuthenticatedDashboard() {
  // Wait for a real request before accessing Supabase authentication.
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/login");
  }

  return <DashboardClient user={user} />;
}

function DashboardLoading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#081012] text-white">
      <div className="text-center">
        <div className="text-3xl font-bold">LifeOS</div>
        <p className="mt-3 text-sm text-gray-400">
          Loading your workspace...
        </p>
      </div>
    </main>
  );
}
