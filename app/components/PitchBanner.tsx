import type { ReactNode } from "react";
import { Heading } from "./Heading";

// actions: 1 or 2 buttons on the right. Give each a <span className="label"> for its text; phones hide it (icon only).
// children: extra content under the title (the jerseys and the line on /opponents/:id).
export function PitchBanner({ title, actions, children }: { title: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <div className="pitch-banner">
      <Heading>{title}</Heading>
      {actions && <div className="pitch-banner-actions">{actions}</div>}
      {children}
    </div>
  );
}
