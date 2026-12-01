import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LogoutButton } from "@/components/auth/logout-button";
import { PageLoading } from "@/components/page-loading";
import { createClient } from "@/lib/supabase/server";
import { connection } from "next/server";

type ProfileSearchParams = Promise<{ saved?: string }>;

const TONE_LABELS: Record<string, string> = {
  professional: "Professional",
  friendly: "Friendly",
  confident: "Confident",
  concise: "Concise",
};

export default function ProfilePage({ searchParams }: { searchParams: ProfileSearchParams }) {
  return (
    <Suspense fallback={<PageLoading />}>
      <ProfileContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ProfileContent({ searchParams }: { searchParams: ProfileSearchParams }) {
  await connection();
  const { saved } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, headline, skills, years_experience, portfolio_links, bio, tone, plan")
    .eq("id", user.id)
    .single();

  if (!profile) redirect("/onboarding");

  const years: number | null = profile.years_experience;
  const skills: string[] = profile.skills ?? [];
  const links: string[] = profile.portfolio_links ?? [];

  return (
    <main className="mx-auto max-w-xl px-4 py-12">
      <div className="mb-8 flex items-center justify-between">
        <Link href="/generate" className="text-sm text-zinc-500 hover:underline">
          ← Back to generator
        </Link>
        <LogoutButton />
      </div>

      {saved === "1" && (
        <div
          role="status"
          className="mb-6 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-300"
        >
          <p className="font-medium">Profile updated</p>
          <p className="mt-0.5">Your next proposals, cover letters and emails will use these details.</p>
        </div>
      )}

      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50">{profile.full_name}</h1>
          <p className="mt-1 text-sm text-zinc-500">{profile.headline}</p>
        </div>
        <Link
          href="/profile/edit"
          className="shrink-0 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          Edit profile
        </Link>
      </div>

      <dl className="mt-8 divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        <Row label="Email">{user.email}</Row>
        <Row label="Plan">{profile.plan === "pro" ? "Pro" : "Free"}</Row>
        <Row label="Experience">
          {years === null ? "Not set" : `${years} year${years === 1 ? "" : "s"}`}
        </Row>
        <Row label="Tone">{TONE_LABELS[profile.tone] ?? profile.tone}</Row>
        <Row label="Skills">
          <div className="flex flex-wrap gap-1.5">
            {skills.map((skill) => (
              <span
                key={skill}
                className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              >
                {skill}
              </span>
            ))}
          </div>
        </Row>
        <Row label="Portfolio">
          {links.length === 0 ? (
            "None added"
          ) : (
            <ul className="space-y-1">
              {links.map((link) => (
                <li key={link}>
                  <a
                    href={link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all underline hover:text-zinc-500"
                  >
                    {link}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Row>
        <Row label="Bio">
          <span className="whitespace-pre-line">{profile.bio || "Not added"}</span>
        </Row>
      </dl>
    </main>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-4 py-4">
      <dt className="text-sm text-zinc-500">{label}</dt>
      <dd className="col-span-2 text-sm text-zinc-900 dark:text-zinc-100">{children}</dd>
    </div>
  );
}