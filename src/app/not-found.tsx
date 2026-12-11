import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center px-4 text-center">
      <div>
        <p className="eyebrow">404</p>
        <h1 className="mt-2 text-xl font-semibold">This page doesn&apos;t exist</h1>
        <p className="mt-1 text-sm text-zinc-500">The proposal link may be mistyped or no longer available.</p>
        <Link href="/" className="btn-secondary mt-6">
          Go home
        </Link>
      </div>
    </main>
  );
}
