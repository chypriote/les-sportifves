export const GENDERS = ["woman", "man", "non_binary_woman", "non_binary_man"] as const;
export type Gender = (typeof GENDERS)[number];
