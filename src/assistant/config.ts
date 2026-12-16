export interface Fact {
  readonly title: string;
  /** Words a visitor might use for it, in lower case. */
  readonly keywords: readonly string[];
  /** Plain text. Lines that start with "- " become a list. */
  readonly text: string;
  /** A window that shows more. */
  readonly window?: string;
}

export interface AssistantConfig {
  readonly title: string;
  /** What visitors call the person. Asked with nothing else, they get the first fact. */
  readonly names: readonly string[];
  readonly greeting: string;
  readonly proxy: string;
  readonly suggestions: readonly string[];
  readonly unknown: string;
  /** The first is about the person in general. */
  readonly facts: readonly Fact[];
}
