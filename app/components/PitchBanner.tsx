import { Heading } from "./Heading";

export function PitchBanner({ title }: { title: string }) {
  return (
    <div className="pitch-banner">
      <Heading>{title}</Heading>
    </div>
  );
}
