import { useEffect, useRef, useState, type MouseEvent } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Building2, ChevronLeft, ChevronRight, X } from "lucide-react";

export interface ViewerPhoto {
  url: string;
  alt: string;
}

/**
 * Full-screen photo viewer: dark see-through backdrop, no card. The photo is contained in a
 * fixed stage, so switching photos never moves the controls. A click anywhere that is not the
 * photo or a control closes it; Escape and focus trapping come from Radix Dialog.
 */
export function PhotoViewer({
  open,
  onOpenChange,
  title,
  photos,
  index,
  onIndexChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  photos: readonly ViewerPhoto[];
  index: number;
  onIndexChange: (index: number) => void;
}) {
  const count = photos.length;
  const photo = photos[index];
  const go = (delta: number) => onIndexChange((index + count + delta) % count);
  const touchX = useRef<number | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [photo?.url]);

  useEffect(() => {
    if (!open || count < 2) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        onIndexChange((index + count - 1) % count);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onIndexChange((index + 1) % count);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, count, index, onIndexChange]);

  // Anything that is not the photo or a control is backdrop: clicking it closes the viewer.
  const closeOnBackdrop = (e: MouseEvent<HTMLDivElement>) => {
    if (!(e.target as HTMLElement).closest("img, button")) onOpenChange(false);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="photo-viewer-backdrop" />
        <DialogPrimitive.Content
          className="photo-viewer"
          onClick={closeOnBackdrop}
          aria-describedby={undefined}
          onTouchStart={(e) => {
            touchX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            const sx = touchX.current;
            touchX.current = null;
            if (sx == null || count < 2) return;
            const dx = (e.changedTouches[0]?.clientX ?? sx) - sx;
            if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
          }}
        >
          <header className="photo-viewer-head">
            <span className="photo-viewer-count" aria-live="polite">
              {index + 1} / {count}
            </span>
            <DialogPrimitive.Title className="photo-viewer-title">{title}</DialogPrimitive.Title>
            <DialogPrimitive.Close
              className="photo-viewer-btn photo-viewer-close"
              aria-label="Close"
            >
              <X />
            </DialogPrimitive.Close>
          </header>

          <div className="photo-viewer-stage">
            {photo && !failed ? (
              <img
                key={photo.url}
                className="photo-viewer-image"
                src={photo.url}
                alt={photo.alt}
                decoding="async"
                onError={() => setFailed(true)}
              />
            ) : (
              <span className="photo-viewer-missing">
                <Building2 /> Photo unavailable
              </span>
            )}
          </div>

          {count > 1 && (
            <>
              <button
                type="button"
                className="photo-viewer-btn photo-viewer-nav photo-viewer-prev"
                aria-label="Previous photo"
                onClick={() => go(-1)}
              >
                <ChevronLeft />
              </button>
              <button
                type="button"
                className="photo-viewer-btn photo-viewer-nav photo-viewer-next"
                aria-label="Next photo"
                onClick={() => go(1)}
              >
                <ChevronRight />
              </button>
              <div className="photo-viewer-thumbs" role="tablist" aria-label="Choose photo">
                {photos.map((p, i) => (
                  <button
                    key={p.url}
                    type="button"
                    role="tab"
                    aria-selected={i === index}
                    aria-label={`Photo ${i + 1}`}
                    className={`photo-viewer-thumb${i === index ? " is-active" : ""}`}
                    onClick={() => onIndexChange(i)}
                  >
                    <img src={p.url} alt="" loading="lazy" decoding="async" />
                  </button>
                ))}
              </div>
            </>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
