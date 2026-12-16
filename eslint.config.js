import tseslint from 'typescript-eslint';

const PROXY = {
  group: ['**/proxy', '**/proxy/**'],
  message: 'The site must not import proxy code.',
};
const NO_PROXY = {
  selector: 'ImportExpression[source.value=/(^|\\/)proxy(\\/|$)/]',
  message: 'The site must not import proxy code.',
};

/**
 * Field names that ask for a key or a prompt. A count of tokens, such as "budget_tokens", and a few switches of
 * providers that have "prompt" in their name are ordinary settings.
 */
const SECRET =
  '/^(?!(?:prompt_cache_key|safe_prompt|cache_prompt|add_generation_prompt)$)(?:.*(?:keys?|token|secrets?|passw(?:or)?ds?|credentials?|prompts?|instructions?)$|.*(?:access|auth|api|bearer|refresh|session|id)_?tokens$|.*authori[sz]ation|.*bearer|.*headers|system)/i';

export default tseslint.config(
  { ignores: ['dist/', '**/.wrangler/', 'playwright-report/', 'test-results/'] },
  ...tseslint.configs.recommended,
  { rules: { 'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }] } },
  {
    files: ['src/**/*.{ts,js,mjs}', 'windows/**/*.ts', '{site,story,windows}.config.ts'],
    rules: {
      'no-console': 'error',
      'no-restricted-imports': ['error', { patterns: [PROXY] }],
      'no-restricted-syntax': ['error', NO_PROXY],
      'no-restricted-properties': [
        'error',
        { property: 'innerHTML', message: 'Build elements and set textContent.' },
        { property: 'outerHTML', message: 'Build elements and set textContent.' },
        { property: 'insertAdjacentHTML', message: 'Build elements and set textContent.' },
      ],
    },
  },
  {
    // What a copy writes itself leans on the stable interface, so that updates do not break it.
    files: ['windows/**/*.ts', '{site,story,windows}.config.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            PROXY,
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
    files: ['{site,windows}.config.ts', 'proxy/proxy.config.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        NO_PROXY,
        {
          selector: `Property[key.name=${SECRET}], Property[key.value=${SECRET}]`,
          message: 'Keys and prompts are secrets of the proxy: see docs/proxy.md.',
        },
      ],
    },
  },
);
