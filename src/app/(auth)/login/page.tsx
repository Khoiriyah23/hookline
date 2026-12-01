import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";

type LoginSearchParams = Promise<{ next?: string; error?: string; notice?: string }>;

export default function LoginPage({ searchParams }: { searchParams: LoginSearchParams }) {
  return (
    <>
      <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">Log in</h1>
      <p className="mb-6 mt-1 text-sm text-zinc-500">Welcome back.</p>
      <Suspense fallback={<LoginForm />}>
        <LoginWithParams searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function LoginWithParams({ searchParams }: { searchParams: LoginSearchParams }) {
  const { next, error, notice } = await searchParams;

  return (
    <>
      {notice === "confirmed" && (
        <p className="mb-4 rounded-lg bg-green-50 p-3 text-sm text-green-800 dark:bg-green-950 dark:text-green-300">
          Your email is confirmed. Log in to continue.
        </p>
      )}
      {error === "link_expired" && (
        <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
          This link has expired or was already used. If you&apos;ve already confirmed your email,
          just log in. Otherwise, sign up again to get a new link.
        </p>
      )}
      <LoginForm next={next} />
    </>
  );
}