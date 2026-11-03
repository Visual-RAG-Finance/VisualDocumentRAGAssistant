import type { ReactNode } from "react";

export function PageHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border px-7">
      <h1 className="truncate text-sm font-semibold text-ink">{title}</h1>
      {actions}
    </header>
  );
}
