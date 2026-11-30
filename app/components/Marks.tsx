import { useT } from "../i18n";

export type Gender = "woman" | "man" | "non_binary_woman" | "non_binary_man";
export type Level = "beginner" | "intermediate" | "confirmed";

// Non-binary women show ♀ and non-binary men ♂.
export function genderSign(gender: Gender | null): "♀" | "♂" | null {
  if (!gender) return null;
  return gender === "woman" || gender === "non_binary_woman" ? "♀" : "♂";
}

export function GenderMark({ gender }: { gender: Gender | null }) {
  const sign = genderSign(gender);
  if (!sign) return null;
  return (
    <span className={`gender-mark ${sign === "♀" ? "female" : "male"}`} aria-hidden="true">
      {sign}
    </span>
  );
}

const SHORT = { beginner: "level.beginner.short", intermediate: "level.intermediate.short", confirmed: "level.confirmed.short" } as const;
const FULL = { beginner: "level.beginner", intermediate: "level.intermediate", confirmed: "level.confirmed" } as const;
const TONE = { beginner: "neutral", intermediate: "warn", confirmed: "" } as const;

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
