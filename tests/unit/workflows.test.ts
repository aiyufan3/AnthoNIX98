import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const FOLDER = '.github/workflows';
const workflows = readdirSync(FOLDER).map((name) => ({
  name,
  text: readFileSync(`${FOLDER}/${name}`, 'utf8'),
}));

test('no workflow can be started by the public, apart from the checks on a pull request', () => {
  for (const { name, text } of workflows) {
    const on = /^on:\n([\s\S]*?)^\S/m.exec(text)?.[1] ?? '';
    const events = [...on.matchAll(/^ {2}(\w+):/gm)].map(([, event]) => event);
    expect(events.length, name).toBeGreaterThan(0);
    const allowed = [
      'push',
      'schedule',
      'workflow_dispatch',
      ...(name === 'check.yml' ? ['pull_request'] : []),
    ];
    for (const event of events) expect(allowed, `${name}: ${event}`).toContain(event);
  }
});

test('every workflow starts with no more than reading, and only single jobs get more', () => {
  for (const { name, text } of workflows) {
    const top = /^permissions:(.*)\n((?: {2}.*\n)*)/m.exec(text);
    expect(top, name).not.toBeNull();
    expect(`${top?.[1]}${top?.[2]}`, name).not.toContain('write');
    expect(text, name).not.toMatch(/contents: write|write-all/);
  }
});

test('actions are pinned to a commit, and no token is written down', () => {
  for (const { name, text } of workflows) {
    for (const [, used = ''] of text.matchAll(/uses: (\S+)/g))
      expect(used, name).toMatch(/@[0-9a-f]{40}$/);
    expect(text, name).not.toMatch(/secrets\.(?!GITHUB_TOKEN)/);
  }
});
