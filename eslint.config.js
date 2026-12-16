import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/', '**/.wrangler/', 'playwright-report/', 'test-results/'] },
  ...tseslint.configs.recommended,
  { rules: { 'max-lines': ['error', { max: 300, skipBlankLines: true, skipComments: true }] } },
  {
    files: ['src/**/*.{ts,js,mjs}', 'site.config.ts'],
    rules: {
      'no-console': 'error',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['**/proxy', '**/proxy/**'], message: 'The site must not import proxy code.' },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportExpression[source.value=/(^|\\/)proxy(\\/|$)/]',
          message: 'The site must not import proxy code.',
        },
      ],
      'no-restricted-properties': [
        'error',
        { property: 'innerHTML', message: 'Build elements and set textContent.' },
        { property: 'outerHTML', message: 'Build elements and set textContent.' },
        { property: 'insertAdjacentHTML', message: 'Build elements and set textContent.' },
      ],
    },
  },
);
