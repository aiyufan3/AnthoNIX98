export interface Fact {
  readonly title: string;
  /** Words a visitor might use for it, in lower case. */
  readonly keywords: readonly string[];
  /** Plain text. Lines that start with "- " become a list. */
  readonly text: string;
  /** A window that shows more. */
  readonly window?: string;
  /**
   * Found by the weekly job, not written by the owner. It answers only a question that names it, and is never left to
   * an answer source, which does not know it.
   */
  readonly found?: boolean;
}

export interface AssistantConfig {
  readonly title: string;
  /** What visitors call the person. Asked with nothing else, they get the first fact. */
  readonly names: readonly string[];
  readonly greeting: string;
  /** @deprecated Not used any more: answer sources are named in ai.config.ts. */
  readonly proxy?: string;
  readonly suggestions: readonly string[];
  readonly unknown: string;
  /** The first is about the person in general. */
  readonly facts: readonly Fact[];
}
