import { useEffect, useState } from "react";

/**
 * Premium bilingual typing label for the header location chip. Types Kannada
 * (ಬೆಂಗಳೂರು) first, then English (Bengaluru), pausing, deleting and repeating,
 * with a blinking teal caret.
 *
 * Safeguards:
 * - Grapheme-aware via Intl.Segmenter (falls back to Array.from) so Kannada
 *   composed clusters are never split mid-character.
 * - Width is reserved by stacking both phrases as hidden sizers, so the header
 *   never shifts as the text grows or shrinks.
 * - A stable, visually-hidden "Bengaluru" is the accessible name; the animated
 *   text is aria-hidden.
 * - Honours prefers-reduced-motion: renders a static "Bengaluru", no caret.
 * - SSR/first render is the static label (matches reduced-motion default), so
 *   there is no hydration mismatch; the animation starts after mount.
 * - The single timer is cleared on every effect re-run and on unmount.
 */

const PHRASES = ["ಬೆಂಗಳೂರು", "Bengaluru"] as const;
const TYPE_MS = 115;
const DELETE_MS = 60;
const HOLD_FULL_MS = 1500;
const HOLD_EMPTY_MS = 350;

function toGraphemes(value: string): string[] {
  const Segmenter = (Intl as unknown as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  if (Segmenter) {
    try {
      return Array.from(
        new Segmenter("und", { granularity: "grapheme" }).segment(value),
        (s) => s.segment,
      );
    } catch {
      /* fall through */
    }
  }
  return Array.from(value);
}

export function CityTypingLabel() {
  const [animate, setAnimate] = useState(false);
  const [phrase, setPhrase] = useState(0);
  const [count, setCount] = useState(() => toGraphemes(PHRASES[0]).length);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setAnimate(!query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!animate) return;
    const graphemes = toGraphemes(PHRASES[phrase] ?? "");
    let delay = deleting ? DELETE_MS : TYPE_MS;
    if (!deleting && count >= graphemes.length) delay = HOLD_FULL_MS;
    if (deleting && count <= 0) delay = HOLD_EMPTY_MS;
    const timer = window.setTimeout(() => {
      if (!deleting && count >= graphemes.length) {
        setDeleting(true);
        return;
      }
      if (deleting && count <= 0) {
        setDeleting(false);
        setPhrase((p) => (p + 1) % PHRASES.length);
        return;
      }
      setCount((c) => c + (deleting ? -1 : 1));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [animate, phrase, count, deleting]);

  const typed = animate
    ? toGraphemes(PHRASES[phrase] ?? "")
        .slice(0, count)
        .join("")
    : "Bengaluru";

  return (
    <span className="city-typing">
      <span className="sr-only">Bengaluru</span>
      <span className="city-typing-anim" aria-hidden="true">
        <span className="city-typing-sizer">ಬೆಂಗಳೂರು</span>
        <span className="city-typing-sizer">Bengaluru</span>
        <span className="city-typing-text">
          {typed}
          {animate && <span className="city-typing-caret" />}
        </span>
      </span>
    </span>
  );
}
