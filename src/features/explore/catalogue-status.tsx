import { Button } from "@/components/ui/button";
import type { CatalogueStatus as Status } from "./catalogue";

/**
 * Loading and error feedback for pages that list catalogue properties. Renders nothing once
 * the catalogue has loaded, so each page keeps its own empty state.
 */
export function CatalogueStatus({
  status,
  error,
  retry,
}: {
  status: Status;
  error: string;
  retry: () => void;
}) {
  if (status === "idle" || status === "loading") {
    return (
      <p role="status" className="demo-inline">
        Loading stays…
      </p>
    );
  }
  if (status === "error") {
    return (
      <div role="alert" className="demo-inline">
        <p>We couldn’t load stays right now. {error}</p>
        <Button variant="outline" size="sm" onClick={retry}>
          Try again
        </Button>
      </div>
    );
  }
  return null;
}
