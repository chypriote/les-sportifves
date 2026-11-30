import type { ReactNode } from "react";
import { Heading } from "./Heading";

// The frame of the 404, 403 and sign-in-required pages: pitch lines behind, a tag pill, a big code and a title.
// `danger` draws the red card of the 403.
export function StateFrame({ tag, code, title, danger = false, children }: { tag?: string; code?: string; title: string; danger?: boolean; children?: ReactNode }) {
  return (
    <section className={danger ? "state-frame danger" : "state-frame"}>
      {tag && <span className="state-tag">{tag}</span>}
      {code && (
        <p className="state-code" aria-hidden="true">
          {danger && <span className="red-card" />}
          {code}
        </p>
      )}
      <Heading>{title}</Heading>
      {children}
    </section>
  );
}
