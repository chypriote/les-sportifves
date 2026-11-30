import { Children, type ReactNode } from "react";

export const SITE = "Les Sportif.ve.s";

// The page title. Its text is also the browser tab title.
export function Heading({ children }: { children: ReactNode }) {
  const text = Children.toArray(children)
    .filter((c) => typeof c === "string" || typeof c === "number")
    .join("")
    .trim();
  return (
    <>
      <title>{text ? `${text} · ${SITE}` : SITE}</title>
      <h1>{children}</h1>
    </>
  );
}
