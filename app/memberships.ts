// Player Level and Régularité of a Membership: both are answers of the HelloAsso membership form.
export const PLAYER_LEVELS = [1, 2, 3, 4, 5] as const;
export type PlayerLevel = (typeof PLAYER_LEVELS)[number];

export const REGULARITIES = ["always", "often", "half", "sometimes", "rarely"] as const;
export type Regularity = (typeof REGULARITIES)[number];

// The answers of the HelloAsso form, as they are.
const ANSWERS: Record<Regularity, string> = {
  always: "tout le temps",
  often: "regulierement",
  half: "une fois sur deux",
  sometimes: "de temps en temps",
  rarely: "rarement",
};

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();

// "4" or "1 (grand débutant)" give the number; anything out of 1 to 5 gives none.
export function playerLevelFromAnswer(answer: string | null | undefined): PlayerLevel | null {
  const digit = answer?.trim().match(/^([1-5])(?!\d)/)?.[1];
  return digit ? (Number(digit) as PlayerLevel) : null;
}

export function regularityFromAnswer(answer: string | null | undefined): Regularity | null {
  const text = plain(answer ?? "");
  return REGULARITIES.find((r) => ANSWERS[r] === text) ?? null;
}
