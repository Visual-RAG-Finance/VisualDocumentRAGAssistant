import { PageHeader } from "@/components/layout/PageHeader";

// Holds a route's place until its screen is built.
export function PagePlaceholder({ title, message }: { title: string; message: string }) {
  return (
    <>
      <PageHeader title={title} />
      <div className="flex flex-1 items-center justify-center text-sm text-muted">{message}</div>
    </>
  );
}
