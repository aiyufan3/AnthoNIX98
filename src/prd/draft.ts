/** A first product draft from a few lines, by rule. The same shape comes back from the proxy. */
export interface Idea {
  readonly idea: string;
  readonly user: string;
  readonly context: string;
  readonly limits: string;
}

export interface Draft {
  readonly name: string;
  readonly problem: string;
  readonly user: string;
  readonly goal: string;
  readonly scope: readonly string[];
  readonly metrics: readonly string[];
  readonly risks: readonly string[];
  readonly rollout: readonly string[];
}

export const LIMITS = { idea: 500, user: 200, context: 300, limits: 200 } as const;

export function problemsWith(idea: Idea): Partial<Record<keyof Idea, string>> {
  return {
    ...(idea.idea.trim().length < 10 && { idea: 'Say a little more: at least 10 characters.' }),
    ...(idea.user.trim().length < 3 && { user: 'Say who it is for: at least 3 characters.' }),
  };
}

type Rules = readonly (readonly [RegExp, string])[];

const SCOPE: Rules = [
  [/\b(find|discover|search|browse)/i, 'Search and browse'],
  [/\b(create|make|build|generate|write)/i, 'Create and edit'],
  [/\b(share|send|connect|collaborat)/i, 'Share with others'],
  [/\b(track|monitor|measure|analy[sz])/i, 'Track progress over time'],
  [/\b(schedul|plan|organi[sz]|manag|remind)/i, 'Plan and organise'],
  [/\b(learn|study|practi[cs]e|train|teach)/i, 'Lessons with visible progress'],
  [/\b(buy|sell|pay|shop|order)/i, 'Checkout and payment'],
  [/\b(chat|messag|communicat|notif)/i, 'Messages and alerts'],
  [/\b(recommend|suggest|personali[sz])/i, 'Personal suggestions'],
];
const METRICS: Rules = [
  [/\b(find|discover|match|search)/i, 'Share of searches that end in an action'],
  [/\b(create|generate|write|make)/i, 'Items finished per active user each week'],
  [/\b(team|group|collaborat|share)/i, 'Groups with two or more active people'],
  [/\b(buy|sell|pay|order)/i, 'Share of started orders that are paid'],
];
const RISKS: Rules = [
  [
    /\b(social|group|community|share|connect)/i,
    'Cold start: it is worth little until others are there',
  ],
  [/\b(ai|ml|recommend|suggest|smart|predict)/i, 'Wrong suggestions lose trust early'],
  [/\b(location|nearby|local|map)/i, 'Location data needs clear consent'],
  [/\b(pay|buy|sell|order|money)/i, 'Payments bring fraud and compliance work'],
  [/\b(health|medical|child|kid|school)/i, 'Sensitive users need extra safeguards'],
];

const pick = (text: string, rules: Rules, others: readonly string[], count: number) =>
  [...rules.filter(([pattern]) => pattern.test(text)).map(([, line]) => line), ...others].slice(
    0,
    count,
  );

const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const sentence = (text: string) => (/[.!?。！？]$/.test(text) ? text : `${text}.`);
const FILLER =
  /^(the|that|this|with|for|and|but|not|app|tool|platform|website|service|help|helps|lets|let|people|build|make|create)$/i;

/** "An app that helps crews log tides" becomes "log tides", to follow "to". */
function action(idea: string): string {
  const rest = idea
    .trim()
    .replace(/[.!?]+$/, '')
    .replace(/^(?:i want to |we want to |let's )/i, '')
    .replace(/^(?:build|create|make|design)\s+(?=an?\s)/i, '')
    .replace(
      /^an?\s+(?:[\w-]+\s+){0,3}?(?:app|tool|platform|system|service|product|website|site)\s+(?:that|which|to|for)\s+/i,
      '',
    )
    .replace(/^(?:helps?|lets?|allows?|enables?)\s+(?:[\w-]+\s+){1,3}?(?:to\s+)?(?=[a-z]+\s)/i, '');
  return rest.charAt(0).toLowerCase() + rest.slice(1);
}

function nameFor(idea: string): string {
  const given =
    /["“]([^"”]{2,40})["”]/.exec(idea)?.[1] ?? /\b(?:called|named)\s+([\w-]+)/i.exec(idea)?.[1];
  if (given) return given;
  const words = (action(idea).match(/[\p{L}\p{N}-]+/gu) ?? []).filter(
    (w) => w.length > 2 && !FILLER.test(w),
  );
  return words.slice(0, 3).map(upper).join(' ') || 'Untitled';
}

/** "6 weeks" in the limits sets the pace; otherwise the plan has no dates. */
function rollout(limits: string): string[] {
  const steps = [
    'Build the core and try it inside the team',
    'Open it to a small group of users',
    'Fix what they found and open it to everyone',
  ];
  const [, count = '', unit = ''] = /(\d+)\s*(day|week|month)s?/i.exec(limits) ?? [];
  const total = Number(count);
  if (total < 3) return steps;
  const first = Math.round(total / 2);
  const second = Math.max(1, Math.round(total * 0.3));
  const each = [first, second, Math.max(1, total - first - second)];
  return steps.map(
    (step, i) => `${step} (${each[i]} ${unit.toLowerCase()}${each[i] === 1 ? '' : 's'})`,
  );
}

export function draftFrom({ idea, user, context, limits }: Idea): Draft {
  const who = user.trim();
  const goal = `Let ${who} ${action(idea)}${limits.trim() ? `, within these limits: ${limits.trim()}` : ''}`;
  return {
    name: nameFor(idea),
    problem: [
      `${upper(who)} have no good way to ${action(idea)}.`,
      context.trim() && sentence(upper(context.trim())),
    ]
      .filter(Boolean)
      .join(' '),
    user: upper(who),
    goal: sentence(goal),
    scope: pick(
      idea,
      SCOPE,
      [
        'The one core task, start to finish',
        'A first run that needs no manual',
        'Settings and account',
      ],
      4,
    ),
    metrics: pick(
      idea,
      METRICS,
      [
        'People who come back after 7 days',
        'Share of people who finish the core task',
        'Time to first result',
      ],
      3,
    ),
    risks: pick(
      idea,
      RISKS,
      [
        'People keep the habit they already have',
        'Scope grows past the core task',
        'Early shortcuts slow later work',
      ],
      3,
    ),
    rollout: rollout(limits),
  };
}

export const SECTIONS = [
  ['problem', 'Problem'],
  ['user', 'Target user'],
  ['goal', 'Goal'],
  ['scope', 'Scope'],
  ['metrics', 'Success metrics'],
  ['risks', 'Risks'],
  ['rollout', 'Rollout'],
] as const satisfies readonly (readonly [keyof Draft, string])[];

export const asMarkdown = (draft: Draft): string =>
  [
    `# ${draft.name}`,
    ...SECTIONS.map(([key, title]) => {
      const value = draft[key];
      return `## ${title}\n\n${typeof value === 'string' ? value : value.map((line) => `- ${line}`).join('\n')}`;
    }),
  ].join('\n\n');

const text = (value: unknown, most: number) =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, most) : undefined;
const list = (value: unknown) => {
  const items = Array.isArray(value) ? value.flatMap((item) => text(item, 300) ?? []) : [];
  return items.length ? items.slice(0, 8) : undefined;
};

/** A draft from the proxy, or nothing unless every part is there. */
export function readDraft(body: unknown): Draft | undefined {
  const given = (body ?? {}) as Record<string, unknown>;
  const name = text(given.name, 80);
  const [problem, user, goal] = [given.problem, given.user, given.goal].map((v) => text(v, 600));
  const [scope, metrics, risks, steps] = [
    given.scope,
    given.metrics,
    given.risks,
    given.rollout,
  ].map(list);
  return name && problem && user && goal && scope && metrics && risks && steps
    ? { name, problem, user, goal, scope, metrics, risks, rollout: steps }
    : undefined;
}
