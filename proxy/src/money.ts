/** Money is counted in whole millionths of a dollar. */
export const DOLLAR = 1_000_000;

interface Price {
  readonly dollarsIn: number;
  readonly dollarsOut: number;
}

/** A price for a million tokens is the same number of millionths for one token. */
export const cost = (tokensIn: number, tokensOut: number, { dollarsIn, dollarsOut }: Price) =>
  Math.ceil(tokensIn * dollarsIn + tokensOut * dollarsOut);

/** More tokens than any text can be: one for every byte. */
export const mostTokens = (text: string) => new TextEncoder().encode(text).length;
