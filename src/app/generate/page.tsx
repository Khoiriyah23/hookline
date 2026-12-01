import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { LogoutButton } from "@/components/auth/logout-button";
import { Generator } from "@/components/generator/generator";
import { PageLoading } from "@/components/page-loading";
import { createClient } from "@/lib/supabase/server";
import { FREE_DAILY_LIMIT, PRO_DAILY_LIMIT, type Plan } from "@/types/api";

export default function GeneratePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <GenerateContent />
    </Suspense>
  );
}

async function GenerateContent() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, onboarded, plan")
    .eq("id", user.id)
    .single();

  if (!profile?.onboarded) redirect("/onboarding");

  const plan: Plan = profile.plan === "pro" ? "pro" : "free";
  const dailyLimit = plan === "pro" ? PRO_DAILY_LIMIT : FREE_DAILY_LIMIT;

  // Today's usage (UTC day, same as the database quota function).
  const today = new Date().toISOString().slice(0, 10);
  const { data: usage } = await supabase
    .from("usage_daily")
    .select("used")
    .eq("usage_date", today)
    .maybeSingle();
  const remaining = Math.max(dailyLimit - (usage?.used ?? 0), 0);

  const firstName = String(profile.full_name ?? "").split(" ")[0];

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-8 flex items-center justify-between">
        <span className="text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Hookline
        </span>
        <nav className="flex items-center gap-4">
          <Link href="/profile" className="text-sm text-zinc-500 hover:underline">
            Profile
          </Link>
          <LogoutButton />
        </nav>
      </header>

      <div className="mb-8">
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">
          {firstName ? `What are we winning today, ${firstName}?` : "What are we winning today?"}
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Paste a job post and get a draft written from your profile.
        </p>
      </div>

      <Generator initialRemaining={remaining} dailyLimit={dailyLimit} plan={plan} />
    </main>
  );
}