import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/ui";
import { getSessionUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getSessionUser()) redirect("/dashboard");
  const { next } = await searchParams;
  const safeNext = next?.startsWith("/dashboard") ? next : "/dashboard";

  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo href="/" />
        </div>
        <div className="card p-6">
          <h1 className="text-lg font-semibold tracking-tight">Sign in to your workspace</h1>
          <p className="mt-1 text-sm text-zinc-500">Review what Claude drafted, then send it for signature.</p>
          <LoginForm next={safeNext} />
        </div>
      </div>
    </main>
  );
}
