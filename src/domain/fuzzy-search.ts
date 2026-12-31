import { foldAccents } from "./fold-accents";

export interface FuzzySearchResult<T> {
  matches: T[];
  /** False when no item holds the query as typed: the matches are the near ones, if any. */
  isExact: boolean;
}

const WORD_SEPARATOR = /[^\p{L}\p{N}]+/u;
const DIGIT = /\p{N}/u;

const wordsOf = (foldedText: string): string[] => foldedText.split(WORD_SEPARATOR).filter(Boolean);

/** A short word has too many neighbours to forgive a typo, and a number names something exact. */
function typosAllowedIn(word: string): number {
  if (word.length < 4 || DIGIT.test(word)) return 0;
  return word.length < 8 ? 1 : 2;
}

/**
 * The fewest typos (a letter missing, added, replaced or swapped with the next) that turn `typed`
 * into the start of `word`: the start, so that a word still being typed is found too.
 */
function typosToStartOf(word: string, typed: string): number {
  let beforePrevious: number[] = [];
  let previous = Array.from({ length: word.length + 1 }, (_, index) => index);
  for (let row = 1; row <= typed.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= word.length; column += 1) {
      const isSame = typed[row - 1] === word[column - 1];
      let typos = Math.min(
        previous[column]! + 1,
        current[column - 1]! + 1,
        previous[column - 1]! + (isSame ? 0 : 1),
      );
      const isSwap = typed[row - 1] === word[column - 2] && typed[row - 2] === word[column - 1];
      if (isSwap && row > 1 && column > 1) typos = Math.min(typos, beforePrevious[column - 2]! + 1);
      current.push(typos);
    }
    beforePrevious = previous;
    previous = current;
  }
  return Math.min(...previous);
}

function isNear(foldedText: string, typedWords: readonly string[]): boolean {
  const words = wordsOf(foldedText);
  return typedWords.every((typed) => {
    if (foldedText.includes(typed)) return true;
    const allowed = typosAllowedIn(typed);
    return (
      allowed > 0 &&
      words.some(
        (word) => typed.length - word.length <= allowed && typosToStartOf(word, typed) <= allowed,
      )
    );
  });
}

/**
 * The items whose text holds every word of the query, whatever the case, the accents and the order.
 * The near ones only come when there is none: "loyer" must not bring "foyer" along.
 */
export function fuzzySearch<T>(
  items: readonly T[],
  query: string,
  textOf: (item: T) => string,
): FuzzySearchResult<T> {
  const typedWords = wordsOf(foldAccents(query));
  const texts = items.map((item) => foldAccents(textOf(item)));
  const matching = (isMatch: (text: string) => boolean) =>
    items.filter((_, index) => isMatch(texts[index]!));

  const exact = matching((text) => typedWords.every((typed) => text.includes(typed)));
  if (exact.length > 0 || items.length === 0) return { matches: exact, isExact: true };
  return { matches: matching((text) => isNear(text, typedWords)), isExact: false };
}
