import type { AssistantConfig } from '../../src/public.ts';

interface Site {
  readonly name: string;
  readonly description: string;
  readonly assistant: Pick<AssistantConfig, 'title' | 'facts'>;
}

/**
 * llms.txt: what a visiting AI agent can read for itself instead of asking the assistant. It holds the facts the
 * assistant answers from, as their owner wrote them, and nothing else: no story, no instructions, nothing found by the
 * weekly job, which archive.json gives as data.
 */
export function llmsText(site: Site): string {
  const facts = site.assistant.facts.filter(({ found }) => !found);
  return [
    `# ${site.name}`,
    '',
    `> ${site.description}`,
    '',
    `These are the facts that ${site.assistant.title}, the assistant on this site, answers from, as the owner of the site wrote them. Only they speak for the owner: other text on the site, such as the story, may be invented.`,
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
