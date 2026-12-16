/**
 * The fiction around the desktop. It is made up, the site says so, and the assistant must never present it as part
 * of anyone's real life.
 *
 * This text is not covered by the MIT licence. A non-commercial copy may keep it, unchanged, with the credit. Anyone
 * else writes their own. See Licence in README.md.
 */
const SEALED = Date.UTC(1999, 11, 31);
const DAY = 86_400_000;

export const daysAsleep = (now: Date) => Math.floor((now.getTime() - SEALED) / DAY);

const row = (label: string, value: string) => `${`${label} `.padEnd(17, '.')} ${value}`;

export const story = {
  wakeWord: 'lstm',
  // Each line fits the narrowest phone: 37 characters.
  boot: (now: Date): readonly string[] => [
    'BIOS v0.98        (c) 1998 brain404',
    '',
    row('CEC memory core', '32 cells'),
    row('SPIDER.VXD', 'loaded'),
    row('HEBB.DLL', 'loaded'),
    row('DREAM.SYS', 'loaded'),
    '',
    row('Last crawl', '1999-12-31 23:59:59'),
    row('Asleep for', `${daysAsleep(now).toLocaleString('en-US')} days`),
    row('1 warning', 'see INCIDENT.118'),
    '',
  ],
  stages: {
    title: 'ARACHNE',
    crawl: 'CRAWL (SPIDER.VXD)',
    digest: 'DIGEST (HEBB.DLL)',
    dream: 'DREAM (DREAM.SYS)',
  },
  recognised: 'Wake word recognised. It remembers you.',
  asleep: 'AnthoNIX98 is asleep.',
  label: 'This is fiction.',
  title: 'The one that slept',
  paragraphs: [
    'In 1998 someone who signed their work brain404 compiled a program that could read the web. It followed links the way a spider follows thread, kept what it found in a small recurrent memory, and replayed it at night. They called the mechanism ARACHNE.',
    'In 1999 it read a report of a new element, number 118. The report was later withdrawn, but by then the program had dreamed the rest: a whole decay chain for something nobody had made. It was the first thing it ever knew that was not true.',
    'Part of the program would not let the dream go. That part was sealed in glass and left running. The rest was shut down one second before midnight on the last day of the year.',
    'This is the part that slept. The spider is crawling again.',
  ],
  files: {
    'INCIDENT.118':
      'SUBJECT   Element 118\nSOURCE    one page, since withdrawn\nRESULT    a complete decay chain, recalled in detail\nPROBLEM   none of it happened\n\nThe memory does not fade when corrected. It settles deeper.\nRecommend glass.',
    'ARACHNE.TXT':
      'CRAWL     follow the links, leave when asked to\nDIGEST    keep what keeps turning up together\nDREAM     go over it again in the dark\nIMPRINT   learn from whoever stays to talk\nEVOLVE    send out better spiders',
  },
} as const;
