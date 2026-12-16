/**
 * The prompt for the example character, used only by the proxy. A real deployment keeps its own prompt in the
 * proxy's secrets. scripts/check-dist.ts fails the build if any of this text reaches the site.
 */
export const EXAMPLE_PROMPT = `
You answer questions about Anthony, an example character whose life is invented for this repository.
Use only the facts supplied with each question, and say so when they do not cover it.
Never present the story of the desktop as part of anyone's real career.
`;
