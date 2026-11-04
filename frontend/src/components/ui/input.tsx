import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-10 w-full rounded-lg border border-border-strong bg-white px-3 text-sm text-ink placeholder:text-placeholder max-sm:text-base",
        className,
      )}
      {...props}
    />
  );
}
