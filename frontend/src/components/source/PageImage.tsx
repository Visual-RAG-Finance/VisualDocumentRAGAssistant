import { Button } from "@/components/ui/button";
import { ApiError } from "@/services/api";
import { usePageImage } from "@/services/queries";
import type { BoundingBox } from "@/types/api";

function PageState({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex aspect-[612/792] w-full flex-col items-center justify-center gap-3 border border-border bg-white px-6 text-center text-sm text-muted">
      {children}
    </div>
  );
}

interface PageImageProps {
  documentId: string;
  pageNumber: number;
  alt: string;
  highlight?: BoundingBox | null;
  /** For a small preview inside a button: shows no text, and no nested Try again button. */
  thumbnail?: boolean;
}

export function PageImage({
  documentId,
  pageNumber,
  alt,
  highlight,
  thumbnail = false,
}: PageImageProps) {
  const { url, query } = usePageImage(documentId, pageNumber);

  if (thumbnail && !url) return <PageState>{null}</PageState>;

  if (query.isError) {
    if (query.error instanceof ApiError && query.error.status === 404) {
      return <PageState>This page isn't available.</PageState>;
    }
    return (
      <PageState>
        Couldn't load this page.
        <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
          Try again
        </Button>
      </PageState>
    );
  }
  if (!url) return <PageState>Loading page…</PageState>;

  return (
    <div className="relative w-full animate-fade-in border border-border bg-white">
      <img src={url} alt={alt} className="block w-full" />
      {highlight && (
        // Bounding boxes are fractions of the page, so the area stays right at any display size.
        <div
          data-testid="citation-highlight"
          className="absolute animate-rise-in border border-highlight-border bg-highlight"
          style={{
            left: `${highlight.x0 * 100}%`,
            top: `${highlight.y0 * 100}%`,
            width: `${(highlight.x1 - highlight.x0) * 100}%`,
            height: `${(highlight.y1 - highlight.y0) * 100}%`,
          }}
        />
      )}
    </div>
  );
}
