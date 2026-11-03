export function PageHeader({ title }: { title: string }) {
  return (
    <header className="flex h-14 shrink-0 items-center border-b border-border px-7">
      <h1 className="truncate text-sm font-semibold text-ink">{title}</h1>
    </header>
  );
}
