/*
 * From Uiverse.io by marcelodolza - https://uiverse.io/marcelodolza/fat-zebra-11
 * MIT License, Copyright (c) marcelodolza (Marcelo Dolza)
 *
 * Adapted for TOLIV: compact property-card "Request this stay" action. Keeps the
 * reference button's recognizable traits (layered coral surface, rounded corners,
 * dimensional shadow, animated paper-plane, letter-by-letter hover wave, rotating
 * gold outline, press animation) while preserving the card's existing link/button
 * semantics. Styles live in src/styles.css, scoped under .toliv-request-btn with
 * toliv-request- keyframes. No "Send"/"Sent" state, no success confirmation.
 */
import { Fragment, useEffect, useRef, useState, type CSSProperties } from "react";

const LABEL = "Request this stay";

function PaperPlane() {
  return (
    <svg
      className="toliv-request-plane"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M2 21l21-9L2 3v7l15 2-15 2z" fill="currentColor" />
    </svg>
  );
}

function Letters() {
  // Letters are grouped into words so the label can wrap between words (never mid-word)
  // on very narrow cards instead of clipping. A breakable space sits between words.
  // The wave index runs continuously across all letters.
  let index = 0;
  const words = LABEL.split(" ");
  return (
    <span className="toliv-request-text" aria-hidden="true">
      {words.map((word, w) => (
        <Fragment key={w}>
          {w > 0 ? " " : null}
          <span className="toliv-request-word">
            {Array.from(word).map((ch) => {
              const i = index++;
              return (
                <span key={i} style={{ "--toliv-request-i": i } as CSSProperties}>
                  {ch}
                </span>
              );
            })}
          </span>
        </Fragment>
      ))}
    </span>
  );
}

type RequestStayButtonProps =
  | { href: string; onClick?: never; className?: string }
  | { onClick: () => void; href?: never; className?: string };

/**
 * Shared animated "Request this stay" control.
 * - Pass `href` to render a native link (opens the WhatsApp enquiry in a new tab).
 * - Pass `onClick` to render a button (e.g. relocation's review-proposal interaction).
 * The paper-plane takeoff runs on real activation only (click/tap/Enter), never on focus,
 * and never delays or intercepts the underlying action.
 */
export function RequestStayButton(props: RequestStayButtonProps) {
  const [flying, setFlying] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const takeoff = () => {
    clearTimeout(timer.current);
    setFlying(true);
    timer.current = setTimeout(() => setFlying(false), 700);
  };

  const className = [
    "toliv-request-btn",
    flying ? "is-flying" : "",
    props.className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  const inner = (
    <span className="toliv-request-face">
      <PaperPlane />
      <Letters />
    </span>
  );

  if ("href" in props && props.href !== undefined) {
    return (
      <a
        className={className}
        href={props.href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={LABEL}
        onClick={takeoff}
      >
        {inner}
      </a>
    );
  }

  return (
    <button
      type="button"
      className={className}
      aria-label={LABEL}
      onClick={() => {
        takeoff();
        props.onClick();
      }}
    >
      {inner}
    </button>
  );
}
