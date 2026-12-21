import { defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import { baseConfig } from '../../eslint.config.mjs';

// Baseline only (A21.2): the root rules and the React hooks rules. The layer limits, the hex color ban, the
// hard-coded text ban and the process.env rule are added in A21.6.
// Every glob starts with '**/': see the note at the top of the root eslint.config.mjs.
export default defineConfig([
  ...baseConfig,
  reactHooks.configs.flat.recommended,
  {
    // babel.config.js, metro.config.js and tailwind.config.js are CommonJS files that Node loads.
    files: ['**/*.js'],
    languageOptions: { sourceType: 'commonjs' },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  prettier,
]);
