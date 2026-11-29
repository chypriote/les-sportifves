import type { ReactNode } from "react";
import { Heading } from "./Heading";

export function PhotoBand({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="photo-band">
      <div className="photo-band-head">
        <img src="/header-photo.jpg" alt="" />
        <Heading>{title}</Heading>
      </div>
      <div className="photo-band-card">{children}</div>
    </div>
  );
}
