import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { ProfileForm, type ProfileRow } from "@/components/profile/profile-form";
import { createClient } from "@/lib/supabase/server";
import { connection } from "next/server";

export default function EditProfilePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <EditProfileContent />
    </Suspense>
  );
}

async function EditProfileContent() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, headline, skills, years_experience, portfolio_links, bio, tone")
    .eq("id", user.id)
    .single();

  return (
    <main className="mx-auto max-w-xl px-4 py-12">
      <Link href="/profile" className="text-sm text-zinc-500 hover:underline">
        ← Back to profile
      </Link>
      <h1 className="mt-6 text-2xl font-bold text-zinc-900 dark:text-zinc-50">Edit profile</h1>
      <p className="mb-8 mt-2 text-sm text-zinc-500">
        Changes apply to everything you generate from now on.
      </p>
      <ProfileForm intent="edit" profile={profile as ProfileRow | null} />
    </main>
  );
}