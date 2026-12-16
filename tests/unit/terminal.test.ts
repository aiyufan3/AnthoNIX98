import { beforeEach, expect, test } from 'vitest';
import { programName, type Folder } from '../../src/terminal/files.ts';
import { createSession } from '../../src/terminal/session.ts';

const root: Folder = {
  'NOTE.TXT': 'hello',
  DOCS: { 'DEEP.TXT': 'further in', MORE: {} },
  PROGRAMS: { 'ABOUT.EXE': { opens: 'about' }, 'TERMINAL.EXE': { opens: 'terminal' } },
};
let session: ReturnType<typeof createSession>;
beforeEach(() => {
  session = createSession(
    root,
    'Version 0.98',
    () => new Date(1998, 5, 25, 9, 30),
    (question) => `about ${question}`,
  );
});
const text = (line: string) => session.run(line).text;

test('moves between folders, in any case and either slash', () => {
  expect(session.prompt()).toBe('C:\\>');
  session.run('cd docs');
  expect(session.prompt()).toBe('C:\\DOCS>');
  expect(text('type deep.txt')).toBe('further in');
  session.run('cd more');
  session.run('CD ..\\..');
  expect(session.prompt()).toBe('C:\\>');
  session.run('cd c:/docs/more');
  expect(text('cd')).toBe('C:\\DOCS\\MORE');
  session.run('cd \\');
  session.run('cd ..');
  expect(session.prompt()).toBe('C:\\>');
});

test('lists and shows files, and says when there is nothing there', () => {
  expect(text('dir')).toMatch(/NOTE\.TXT\s+5\nDOCS\s+<DIR>\nPROGRAMS\s+<DIR>/);
  expect(text('dir programs')).toMatch(/ABOUT\.EXE\s+<PROGRAM>/);
  expect(text('type note.txt')).toBe('hello');
  for (const line of ['type', 'type docs', 'type gone.txt', 'dir gone'])
    expect(text(line)).toBe('File not found');
  expect(text('cd note.txt')).toBe('Invalid directory');
});

test('starts a program by name from any folder', () => {
  session.run('cd docs');
  for (const line of ['start about', 'ABOUT', 'about.exe', 'start c:\\programs\\about.exe']) {
    expect(session.run(line), line).toEqual({ open: 'about' });
  }
  expect(text('start note')).toBe('Program not found');
});

test('clears, closes, echoes and tells the time', () => {
  expect(session.run('cls')).toEqual({ clear: true });
  expect(session.run('exit')).toEqual({ close: true });
  expect(text('echo  <b>hi</b>')).toBe('<b>hi</b>');
  expect(text('date')).toBe('Thursday, June 25, 1998');
  expect(text('ver')).toBe('Version 0.98');
  expect(text('help')).toContain('START');
  expect(text('ask  who are you')).toBe('about who are you');
});

test('answers odd input without failing', () => {
  expect(session.run('   ')).toEqual({});
  for (const line of ['nonsense', 'constructor', '__proto__', 'toString'])
    expect(text(line)).toContain('Unknown command');
  expect(text('cd __proto__')).toBe('Invalid directory');
});

test('Tab finishes a word only when one thing fits', () => {
  expect(session.complete('ty')).toBe('TYPE');
  expect(session.complete('type no')).toBe('type NOTE.TXT');
  expect(session.complete('type docs\\de')).toBe('type docs\\DEEP.TXT');
  expect(session.complete('d')).toBe('d');
  expect(session.complete('')).toBe('');
});

test('program names are eight letters and different for every window', async () => {
  const { apps } = await import('../../src/apps/index.ts');
  expect(programName('anthony-helper')).toBe('ANTHONYH.EXE');
  expect(new Set(apps.map(({ id }) => programName(id))).size).toBe(apps.length);
});

test('CD needs no space before dots or a slash, and START finishes program names', () => {
  session.run('cd docs');
  session.run('cd..');
  expect(session.prompt()).toBe('C:\\>');
  session.run('cd\\docs');
  expect(session.prompt()).toBe('C:\\DOCS>');
  expect(session.complete('start ab')).toBe('start ABOUT.EXE');
  expect(session.complete('cd \\pro')).toBe('cd \\PROGRAMS');
  expect(session.complete('cd /pro')).toBe('cd /PROGRAMS');
});

test('the licence on the drive carries the credit, while there is one', async () => {
  const { CREDIT, drive } = await import('../../src/terminal/files.ts');
  const shown = createSession(
    drive([]),
    '',
    () => new Date(),
    () => '',
  ).run('type license.txt').text;
  expect(shown).toContain('MIT License');
  expect(shown).toContain(CREDIT);
  expect(shown?.includes('with this credit')).toBe(CREDIT !== '');
});

test('the story folder says it is fiction', async () => {
  const { drive } = await import('../../src/terminal/files.ts');
  const { story } = await import('../../story.config.ts');
  expect(drive([]).STORY).toMatchObject({ 'FICTION.TXT': story.label });
});
