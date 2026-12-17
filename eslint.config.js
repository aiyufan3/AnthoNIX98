import tseslint from 'typescript-eslint';

/** The rest of the site uses the AI layer through its front door only. */
const AI_DOOR = {
  regex: '(^|/)ai/(?!index\\.ts$)',
  message: 'Use the AI layer through src/ai/index.ts.',
};

/** The AI layer reads the configuration and the archive, and nothing else outside it. */
const AI_ALONE = {
  regex: '^\\.\\./(?!archive/archive\\.ts$|\\.\\./(?:site|ai)\\.config\\.ts$)',
  message:
    'The AI layer knows nothing of the page: it may read only the configuration and the archive.',
};
const AI_OFFLINE = [
  'document',
  'window',
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'localStorage',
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

/** A name that asks for a key, a token or a prompt. */
const SECRET = `/${ANYWHERE}|^(?!${ORDINARY}).*(?:keys?|tokens?|prompts?|instructions?)$|^system/i`;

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
      'no-restricted-imports': ['error', { patterns: [AI_ALONE] }],
      'no-restricted-globals': ['error', ...AI_OFFLINE],
    },
  },
  {
    // What a copy writes itself leans on the stable interface, so that updates do not break it.
    files: ['windows/**/*.ts', CONFIGURATION],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^|/)src/(?!public\\.ts$)',
              message: 'Import from src/public.ts: the rest of src/ may change at any time.',
            },
          ],
        },
      ],
    },
  },
  {
    // The fields of the story are names of files, so it is left out.
    files: ['{site,windows,ai}.config.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: `Property[key.name=${SECRET}], Property[key.value=${SECRET}]`,
          message: 'Keys and prompts never go in configuration: every visitor can read it.',
        },
      ],
    },
  },
);
