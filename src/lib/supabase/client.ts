import { createBrowserClient } from "@supabase/ssr";
import { createDemoClient } from "@/lib/demo/client";
import { isDemo } from "@/lib/demo/mode";

function createSupabaseClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Supabase environment variables are missing.");
  }

  return createBrowserClient(supabaseUrl, supabaseKey);
}

export function createClient() {
  // On /demo, every screen talks to a private in-browser sandbox instead of Supabase.
  if (isDemo()) return createDemoClient() as unknown as ReturnType<typeof createSupabaseClient>;
  return createSupabaseClient();
}
