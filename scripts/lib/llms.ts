import type { AssistantConfig } from '../../src/public.ts';

interface Site {
  readonly name: string;
  readonly description: string;
  readonly assistant: Pick<AssistantConfig, 'title' | 'greeting' | 'facts' | 'proxy'>;
}

/**
 * llms.txt: what a visiting AI agent can read for itself instead of asking the assistant. It holds the assistant's
 * greeting, which says who it speaks about, and the facts it answers from, as written: no story, no instructions and
 * nothing found by the weekly job, which archive.json gives as data.
 */
export function llmsText(site: Site): string {
  const facts = site.assistant.facts.filter(({ found }) => !found);
  return [
    `# ${site.name}`,
    '',
    `> ${site.description}`,
    '',
    `${site.assistant.title}, the assistant on this site, says: “${site.assistant.greeting}”`,
    '',
    `Its answers rest on the facts below, as the site's configuration gives them. Other text on the site, such as the story, may be invented.`,
    '',
    '## Facts',
    '',
    ...facts.flatMap(({ title, text }) => [`### ${title}`, '', text.trim(), '']),
    '## More',
    '',
    '- [The desktop](./): the site itself',
    '- [archive.json](archive.json): public repositories that a weekly job read, as data',
    '',
  ].join('\n');
}

/** What to tell a copy that still names a proxy: answers now come from an answer source, if any. */
export function oldProxy(
  site: Site,
  env: Readonly<Record<string, string | undefined>>,
): string | undefined {
  const named = site.assistant.proxy || env.VITE_ASSISTANT_PROXY;
  if (!named) return undefined;
  return `A proxy is named (${named}), but the site no longer asks one: every answer comes from the facts. To ask it again, name an answer source in ai.config.ts that posts to its /ask, as "The AI layer" in README.md shows.`;
}
