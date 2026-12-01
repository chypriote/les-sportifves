import { useT } from "../i18n";

export type Gender = "woman" | "man" | "non_binary_woman" | "non_binary_man";
export type Level = "beginner" | "intermediate" | "advanced";

// Non-binary women show ♀ and non-binary men ♂.
export function genderSign(gender: Gender | null): "♀" | "♂" | null {
  if (!gender) return null;
  return gender === "woman" || gender === "non_binary_woman" ? "♀" : "♂";
}

// The one gender mark of the app: ♀ or ♂, bold, in the gender colour. Give `label` to name it for screen readers.
export function SideMark({ side, label }: { side: "women" | "men" | null; label?: string }) {
  if (!side) return null;
  return (
    <span className={`gender-mark ${side === "women" ? "female" : "male"}`} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      {side === "women" ? "♀" : "♂"}
    </span>
  );
}

export function GenderMark({ gender }: { gender: Gender | null }) {
  const sign = genderSign(gender);
  return <SideMark side={sign === "♀" ? "women" : sign === "♂" ? "men" : null} />;
}

const SHORT = { beginner: "level.beginner.short", intermediate: "level.intermediate.short", advanced: "level.advanced.short" } as const;
const FULL = { beginner: "level.beginner", intermediate: "level.intermediate", advanced: "level.advanced" } as const;
const TONE = { beginner: "neutral", intermediate: "warn", advanced: "" } as const;

// The tooltip gives the full word.
export function LevelPill({ level }: { level: Level | null }) {
  const t = useT();
  if (!level) return null;
  return (
    <span className={`pill ${TONE[level]}`} data-tip={t(FULL[level])} aria-label={t(FULL[level])}>
      {t(SHORT[level])}
    </span>
  );
}
