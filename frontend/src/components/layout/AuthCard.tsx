import type { ReactNode } from "react";

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 bg-bg-panel py-8">
      <p className="text-base font-semibold text-ink">Visual Docs</p>
      <main className="flex w-[400px] flex-col gap-2.5 rounded-xl border border-border bg-white p-8">
        <h1 className="text-lg font-semibold text-ink">{title}</h1>
        {children}
      </main>
    </div>
  );
}
