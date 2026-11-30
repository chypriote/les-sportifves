import type { ReactNode } from "react";
import { Heading } from "./Heading";

export function PitchBanner({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="pitch-banner">
      <Heading>{title}</Heading>
      {children}
    </div>
  );
}
