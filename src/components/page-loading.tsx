export function PageLoading() {
  return (
    <main className="mx-auto max-w-xl px-4 py-12" aria-busy="true">
      <div className="h-7 w-48 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      <div className="mt-4 h-4 w-72 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
      <div className="mt-8 h-40 w-full animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800" />
    </main>
  );
}