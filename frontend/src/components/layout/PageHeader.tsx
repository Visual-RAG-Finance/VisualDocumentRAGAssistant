import type { ReactNode } from "react";

import { OpenSidebarButton } from "@/components/layout/SidebarContext";

export function PageHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-3 md:px-7">
      <div className="flex min-w-0 items-center gap-2">
        <OpenSidebarButton />
        <h1 className="truncate text-sm font-semibold text-ink">{title}</h1>
      </div>
      {actions}
    </header>
  );
}
