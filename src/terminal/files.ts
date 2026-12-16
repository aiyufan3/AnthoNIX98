import { site } from '../../site.config.ts';
import { story } from '../../story.config.ts';

/** A folder holds folders, text files, and programs that open a window by id. */
export interface Folder {
  readonly [name: string]: Folder | string | Program;
}

export interface Program {
  readonly opens: string;
}

export const isProgram = (entry: Folder[string]): entry is Program =>
  typeof entry === 'object' && typeof (entry as { opens?: unknown }).opens === 'string';

export const isFolder = (entry: Folder[string] | undefined): entry is Folder =>
  typeof entry === 'object' && !isProgram(entry);

/** A window id as an eight-letter program name. */
export const programName = (id: string) =>
  `${id
    .replace(/[^a-z0-9]/gi, '')
    .slice(0, 8)
    .toUpperCase()}.EXE`;

/** A copy that keeps the original wallpaper or story keeps this line. With your own in place, make it empty. */
export const CREDIT: string =
  'Wallpaper and story from AnthoNIX98: https://github.com/aiyufan3/AnthoNIX98';

export const drive = (appIds: readonly string[]): Folder => ({
  'README.TXT': `${site.name}\n${site.description}\n\nType HELP for the commands, or DIR PROGRAMS to see what can be started.`,
  'LICENSE.TXT': `The code is under the MIT License.${
    CREDIT &&
    `\n\n${CREDIT}\nThey are not under that licence. A non-commercial copy may keep them, unchanged, with this credit.`
  }`,
  STORY: { 'FICTION.TXT': story.label, ...story.files },
  PROGRAMS: Object.fromEntries(appIds.map((id) => [programName(id), { opens: id }])),
});
