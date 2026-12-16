import { isFolder, isProgram, type Folder } from './files.ts';

export interface Result {
  readonly text?: string;
  readonly clear?: boolean;
  readonly close?: boolean;
  /** The window to open. */
  readonly open?: string;
}

interface Command {
  readonly about: string;
  readonly run: (argument: string) => Result;
}

const COLUMN = 14;
const bytes = (text: string) => new TextEncoder().encode(text).length.toLocaleString('en-US');

/** A command prompt over a small read-only drive. It returns what to show and never touches the page. */
export function createSession(
  root: Folder,
  version: string,
  now: () => Date,
  ask: (question: string) => string,
) {
  let path: string[] = [];

  const resolve = (argument: string): string[] | undefined => {
    const typed = argument.replace(/^c:/i, '').replaceAll('/', '\\');
    const parts = typed.startsWith('\\') ? [] : [...path];
    let here = parts.reduce<Folder[string] | undefined>(
      (at, name) => (isFolder(at) ? at[name] : undefined),
      root,
    );
    for (const part of typed.split('\\')) {
      if (!part || part === '.') continue;
      if (part === '..') parts.pop();
      else {
        const name = isFolder(here) && Object.keys(here).find((key) => key === part.toUpperCase());
        if (!name) return undefined;
        parts.push(name);
      }
      here = find(parts);
    }
    return parts;
  };
  const find = (parts: readonly string[]): Folder[string] | undefined =>
    parts.reduce<Folder[string] | undefined>(
      (at, name) => (isFolder(at) ? at[name] : undefined),
      root,
    );
  const at = (argument: string) => {
    const parts = resolve(argument);
    return parts && { parts, entry: find(parts) };
  };
  const show = (parts: readonly string[]) => `C:\\${parts.join('\\')}`;

  const start = (argument: string): Result | undefined => {
    const name = argument.toUpperCase().replace(/\.EXE$/, '');
    const programs = root.PROGRAMS;
    const entry =
      at(argument)?.entry ??
      at(`${argument}.EXE`)?.entry ??
      (isFolder(programs) ? programs[`${name.slice(0, 8)}.EXE`] : undefined);
    return entry !== undefined && isProgram(entry) ? { open: entry.opens } : undefined;
  };

  const commands: Readonly<Record<string, Command>> = {
    ASK: {
      about: 'Ask a question, such as ASK WHO ARE YOU',
      run: (argument) => ({ text: argument ? ask(argument) : 'Ask what?' }),
    },
    CD: {
      about: 'Show or change the folder',
      run: (argument) => {
        if (!argument) return { text: show(path) };
        const found = at(argument);
        if (!found || !isFolder(found.entry)) return { text: 'Invalid directory' };
        path = found.parts;
        return {};
      },
    },
    CLS: { about: 'Clear the screen', run: () => ({ clear: true }) },
    DATE: {
      about: 'Show the date',
      run: () => ({ text: now().toLocaleDateString('en-US', { dateStyle: 'full' }) }),
    },
    DIR: {
      about: 'List a folder',
      run: (argument) => {
        const found = at(argument);
        if (!found || !isFolder(found.entry)) return { text: 'File not found' };
        const rows = Object.entries(found.entry).map(([name, entry]) => {
          const kind = isFolder(entry)
            ? '<DIR>'
            : isProgram(entry)
              ? '<PROGRAM>'
              : bytes(entry as string);
          return `${name.padEnd(COLUMN)}${kind}`;
        });
        return { text: [`Directory of ${show(found.parts)}`, '', ...rows].join('\n') };
      },
    },
    ECHO: { about: 'Repeat some text', run: (argument) => ({ text: argument }) },
    EXIT: { about: 'Close the window', run: () => ({ close: true }) },
    HELP: {
      about: 'List the commands',
      run: () => ({
        text: Object.entries(commands)
          .map(([name, { about }]) => `${name.padEnd(COLUMN)}${about}`)
          .join('\n'),
      }),
    },
    START: {
      about: 'Open a program, such as START ABOUT',
      run: (argument) => (argument && start(argument)) || { text: 'Program not found' },
    },
    TIME: { about: 'Show the time', run: () => ({ text: now().toLocaleTimeString('en-US') }) },
    TYPE: {
      about: 'Show a text file',
      run: (argument) => {
        const entry = argument ? at(argument)?.entry : undefined;
        return { text: typeof entry === 'string' ? entry : 'File not found' };
      },
    },
    VER: { about: 'Show the version', run: () => ({ text: version }) },
  };

  return {
    prompt: () => `${show(path)}>`,
    run(line: string): Result {
      // CD.. and CD\ need no space.
      const spaced = line.replace(/^(\s*cd)(?=[.\\/])/i, '$1 ');
      const [, name = '', argument = ''] = /^\s*(\S*)\s*(.*?)\s*$/s.exec(spaced) ?? [];
      if (!name) return {};
      const command = Object.hasOwn(commands, name.toUpperCase()) && commands[name.toUpperCase()];
      if (command) return command.run(argument);
      return start(name) ?? { text: `Unknown command: ${name}\nType HELP for a list.` };
    },
    /** The line with its last word finished, when only one command or file fits. */
    complete(line: string): string {
      const [, before = '', folder = '', word = ''] =
        /^(.*\s)?(.*[\\/])?([^\\/\s]*)$/s.exec(line) ?? [];
      const here = at(folder)?.entry;
      const names = isFolder(here) ? Object.keys(here) : [];
      const programs = isFolder(root.PROGRAMS) ? Object.keys(root.PROGRAMS) : [];
      const starting = before.trim().toUpperCase() === 'START' && !folder;
      const options = starting
        ? programs
        : before.trim() || folder
          ? names
          : [...Object.keys(commands), ...names];
      const fits = options.filter((option) => option.startsWith(word.toUpperCase()));
      return word && fits.length === 1 ? `${before}${folder}${fits[0]}` : line;
    },
  };
}
