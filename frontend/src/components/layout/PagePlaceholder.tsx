import type { ReactNode } from "react";

import { PageHeader } from "@/components/layout/PageHeader";

// A page with only a centered message, for loading, error, and not-found states.
export function PagePlaceholder({
  title,
  message,
  children,
}: {
  title: string;
  message: string;
  children?: ReactNode;
}) {
  return (
    <>
      <PageHeader title={title} />
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-sm text-muted">
        {message}
        {children}
      </div>
    </>
  );
}
