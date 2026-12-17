import tseslint from 'typescript-eslint';

/** The rest of the site uses the AI layer through its front door only. */
const AI_DOOR = {
  regex: '(^|/)ai/(?!index\\.ts$)',
  message: 'Use the AI layer through src/ai/index.ts.',
};
const DYNAMIC_AI = {
  selector: 'ImportExpression[source.value=/(^|\\/)ai\\/(?!index\\.ts$)/]',
  message: AI_DOOR.message,
};

/** A path that lint can read, so that the borders above hold for import() too. */
const PLAIN_IMPORT = {
  selector: "ImportExpression[source.type!='Literal']",
  message: 'Write the path of import() as plain text, so that lint can see where it goes.',
};

/** The AI layer reads its own files, the configuration and the archive's types, and nothing else. */
const AI_ALONE = [
  {
    regex:
      '^(?!(?:\\./[\\w-]+\\.ts|\\.\\./archive/archive\\.ts|\\.\\./\\.\\./(?:site|ai)\\.config\\.ts)$)',
    message:
      'The AI layer knows nothing of the page: it reads only its own files and the configuration.',
  },
  {
    regex: '^\\.\\./archive/archive\\.ts$',
    allowTypeImports: true,
    message: "The AI layer takes only the archive's types: loading it is the page's work.",
  },
];
const AI_OFFLINE = [
  'document',
  'window',
  'self',
  'globalThis',
  'navigator',
  'location',
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'EventSource',
  'localStorage',
  'sessionStorage',
  'indexedDB',
].map((name) => ({
  name,
  message:
    'The AI layer knows nothing of the page and opens no connection: an answer source does that.',
}));

/** Words that name a secret wherever they are in a name: "secretValue", "authHeader", "tokenList". */
const ANYWHERE =
  'secret|passw|credential|api_?key|private_?key|access_?key|bearer|authori[sz]ation|header|token(?!s|iz|_?ids?|_?budget|_?count|_?limit)';

/** Counts of tokens, and switches of providers that happen to have "prompt" or "key" in their name. */
const ORDINARY =
  '.*(?:max|new|min|budget|top_n|prompt|completion|output|input|special|reasoning|cached|thinking|return|banned)_?tokens$|(?:prompt_cache_key|safe_prompt|cache_prompt|add_generation_prompt)$';

/** A name that asks for a key, a token or a prompt. `headers`, the option of fetch, is no secret by itself. */
const SECRET = `/^(?!headers$)(?:.*(?:${ANYWHERE})|(?!${ORDINARY}).*(?:keys?|tokens?|prompts?|instructions?)$|system)/i`;

const SRC_DOOR = {
  regex: '(^|/)src/(?!public\\.ts$)',
  message: 'Import from src/public.ts: the rest of src/ may change at any time.',
};
const DYNAMIC_SRC = {
  selector: 'ImportExpression[source.value=/(^|\\/)src\\/(?!public\\.ts$)/]',
  message: SRC_DOOR.message,
};

const CONFIGURATION = '{site,story,windows,ai}.config.ts';

export default tseslint.config(
  { ignores: ['dist/', 'playwright-report/', 'test-results/'] },
  ...tseslint.configs.recommended,
  { rules: { 'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }] } },
  {
    files: ['src/**/*.{ts,js,mjs}', 'windows/**/*.ts', CONFIGURATION],
    rules: {
      'no-console': 'error',
      'no-restricted-imports': ['error', { patterns: [AI_DOOR] }],
      'no-restricted-syntax': ['error', DYNAMIC_AI, PLAIN_IMPORT],
      'no-restricted-properties': [
        'error',
        { property: 'innerHTML', message: 'Build elements and set textContent.' },
        { property: 'outerHTML', message: 'Build elements and set textContent.' },
        { property: 'insertAdjacentHTML', message: 'Build elements and set textContent.' },
      ],
    },
  },
  {
    files: ['src/ai/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: AI_ALONE }],
      'no-restricted-syntax': [
        'error',
        { selector: 'ImportExpression', message: 'The AI layer loads nothing while it runs.' },
      ],
      'no-restricted-globals': ['error', ...AI_OFFLINE],
    },
  },
  {
    // What a copy writes itself leans on the stable interface, so that updates do not break it.
    files: ['windows/**/*.ts', CONFIGURATION],
    rules: {
      'no-restricted-imports': ['error', { patterns: [SRC_DOOR] }],
      'no-restricted-syntax': ['error', DYNAMIC_SRC, PLAIN_IMPORT],
    },
  },
  {
    // The fields of the story are names of files, so it is left out.
    files: ['{site,windows,ai}.config.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        DYNAMIC_SRC,
        PLAIN_IMPORT,
        {
          selector: `Property[key.name=${SECRET}], Property[key.value=${SECRET}]`,
          message: 'Keys and prompts never go in configuration: every visitor can read it.',
        },
      ],
    },
  },
);
