import Link from "next/link";

const MODES = [
  {
    title: "Upwork proposals",
    text: "Paste a job post and get a proposal that opens with the client's problem, not a generic intro.",
  },
  {
    title: "Cover letters",
    text: "Tailored to the role and the company, and matched to your real experience.",
  },
  {
    title: "Cold emails",
    text: "Short, personal outreach with subject line options and one clear ask.",
  },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-50">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-6">
        <span className="text-lg font-bold tracking-tight">Hookline</span>
        <nav className="flex items-center gap-2">
          <Link
            href="/login"
            className="rounded-lg px-3 py-2 text-sm text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            Get started
          </Link>
        </nav>
      </header>

      <section className="mx-auto max-w-3xl px-4 pb-16 pt-20 text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Win the job with your first line.
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-lg text-zinc-600 dark:text-zinc-400">
          Paste a job post. Hookline writes a proposal, cover letter or cold email that sounds
          like you, in seconds.
        </p>
        <div className="mt-8 flex flex-col items-center gap-3">
          <Link
            href="/signup"
            className="rounded-lg bg-zinc-900 px-6 py-3 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            Start free
          </Link>
          <p className="text-xs text-zinc-500">3 free generations a day. No card needed.</p>
        </div>
      </section>

      <section className="mx-auto grid max-w-5xl gap-4 px-4 pb-24 sm:grid-cols-3">
        {MODES.map((mode) => (
          <div
            key={mode.title}
            className="rounded-2xl border border-zinc-200 p-6 dark:border-zinc-800"
          >
            <h2 className="font-semibold">{mode.title}</h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{mode.text}</p>
          </div>
        ))}
      </section>

      <footer className="border-t border-zinc-200 py-8 text-center text-xs text-zinc-500 dark:border-zinc-800">
        Hookline
      </footer>
    </main>
  );
}