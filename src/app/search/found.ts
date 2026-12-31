import type { FuzzySearchResult } from "../../domain/fuzzy-search";

/** What a search found: null on a list that is not searched. */
export interface Found {
  count: number;
  /** False when nothing holds the text as typed. */
  isExact: boolean;
}

export const foundOf = ({ matches, isExact }: FuzzySearchResult<unknown>): Found => ({
  count: matches.length,
  isExact,
});

/** Whether at least one value of a search is set; spaces alone search nothing. */
export const isSearching = (values: object): boolean =>
  Object.values(values).some((value) => typeof value === "string" && value.trim() !== "");
