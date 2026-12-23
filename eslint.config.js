import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'dist/',
      'node_modules/',
      'coverage/',
      'playwright-report/',
      'test-results/',
      'scripts/*.d.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      globals: { ...globals.node },
      parserOptions: {
        projectService: {
          maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 24,
          allowDefaultProject: ['eslint.config.js', 'scripts/*.ts', 'e2e/*.ts'],
          defaultProject: 'tsconfig.scripts.json',
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ['src/ui/**/*.ts', 'src/main.ts'],
    languageOptions: { globals: { ...globals.browser } },
  },
  {
    // The core is pure (ADR 0004): no clock and no randomness. Time and ids come in as arguments.
    files: ['src/core/**/*.ts', 'src/store/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[object.name='Date'][property.name='now']",
          message: 'Pass the time in.',
        },
        { selector: "NewExpression[callee.name='Date']", message: 'Pass the time in.' },
        {
          selector: "MemberExpression[object.name='Math'][property.name='random']",
          message: 'Pass ids in.',
        },
      ],
    },
  },
  {
    files: ['sw/*.js'],
    languageOptions: { globals: { ...globals.serviceworker, __FILES__: 'readonly' } },
  },
  {
    // The guide's one small script runs in the browser.
    files: ['public/guide/**/*.js'],
    languageOptions: { globals: { ...globals.browser } },
  },
  { files: ['**/*.js'], ...tseslint.configs.disableTypeChecked },
);
