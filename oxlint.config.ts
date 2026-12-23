import { defineConfig } from 'oxlint';

export default defineConfig({
  categories: {
    correctness: 'error',
    pedantic: 'warn',
    perf: 'warn',
    restriction: 'warn',
    style: 'warn',
    suspicious: 'warn',
  },
  env: {
    es2022: true,
    node: true,
  },
  ignorePatterns: ['evals/*/fixtures/**'],
  overrides: [
    {
      files: ['**/scripts/*.ts'],
      rules: {
        'no-console': 'off',
      },
    },
    {
      // The engine's 'claude-code' types exist only where Claude Code has loaded the plugin, so here every value from them reads as `any`.
      files: ['plugins/**'],
      rules: {
        // The engine's plugin layout keeps the state contract in ../types.
        'import/no-relative-parent-imports': 'off',
        'typescript/no-unsafe-argument': 'off',
        'typescript/no-unsafe-assignment': 'off',
        'typescript/no-unsafe-call': 'off',
        'typescript/no-unsafe-member-access': 'off',
        'typescript/no-unsafe-return': 'off',
      },
    },
    {
      files: ['evals/**/*.ts'],
      rules: {
        'typescript/no-floating-promises': 'off',
      },
    },
  ],
  plugins: ['typescript', 'unicorn', 'oxc', 'import', 'promise'],
  rules: {
    'capitalized-comments': 'off',
    complexity: ['error', { max: 10 }],
    curly: 'off',
    'func-names': 'off',
    'func-style': ['warn', 'declaration'],
    'id-length': 'off',
    // Each lib exports where it declares, so a reader sees what is public at the definition.
    'import/exports-last': 'off',
    'import/extensions': 'error',
    'import/group-exports': 'off',
    'import/no-default-export': 'off',
    'import/no-named-export': 'off',
    'import/no-nodejs-modules': 'off',
    'init-declarations': 'off',
    'max-lines': 'off',
    'max-lines-per-function': 'off',
    'max-statements': 'off',
    'no-console': 'warn',
    // The repo imports types in their own `import type` statement, as consistent-type-specifier-style asks.
    'no-duplicate-imports': ['warn', { allowSeparateTypeImports: true }],
    'no-implicit-globals': 'off',
    'no-inline-comments': 'off',
    'no-magic-numbers': 'off',
    'no-nested-ternary': 'off',
    'no-ternary': 'off',
    'no-undefined': 'off',
    'no-underscore-dangle': ['warn', { allow: ['__typename'] }],
    'no-void': 'off',
    'one-var': 'off',
    'oxc/no-async-await': 'off',
    'oxc/no-optional-chaining': 'off',
    'oxc/no-rest-spread-properties': 'off',
    'promise/prefer-await-to-then': 'warn',
    'require-await': 'off',
    'sort-imports': 'off',
    'typescript/explicit-function-return-type': 'off',
    'typescript/explicit-module-boundary-types': 'off',
    'typescript/no-non-null-assertion': 'off',
    'typescript/no-unsafe-type-assertion': 'off',
    'typescript/prefer-nullish-coalescing': 'off',
    'typescript/prefer-readonly-parameter-types': 'off',
    'typescript/strict-boolean-expressions': 'off',
    'unicorn/filename-case': 'off',
    'unicorn/max-nested-calls': 'off',
    // The scripts' JSON output and GitHub's API both use null for a value that is absent.
    'unicorn/no-null': 'off',
    'unicorn/prefer-global-this': 'off',
  },
});
