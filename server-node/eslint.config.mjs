// @ts-check
import eslint from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// typescript-eslint loads the `typescript` package for its parser. TypeScript 7 no longer
// ships a JS API, so package.json aliases `typescript` to @typescript/typescript6 (the
// official 6.0 API package) and installs 7.0 as @typescript/native, which provides `tsc`.
export default defineConfig([
  globalIgnores(['dist/**', 'node_modules/**', 'coverage/**']),
  eslint.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['**/*.{ts,mts,js,mjs}'],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
  {
    // mongosh scripts run inside the Mongo shell, which provides these globals.
    files: ['scripts/**/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: { db: 'readonly', print: 'readonly', EJSON: 'readonly' },
    },
  },
]);
