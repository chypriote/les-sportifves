import type { ReactNode } from "react";
import { Heading } from "./Heading";

// actions: 1 or 2 buttons on the right. Give each a <span className="label"> for its text; phones hide it (icon only).
export function PitchBanner({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <div className="pitch-banner">
      <Heading>{title}</Heading>
      {actions && <div className="pitch-banner-actions">{actions}</div>}
    </div>
  );
}
