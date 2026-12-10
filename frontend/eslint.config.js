// @ts-check
import reactHooks from 'eslint-plugin-react-hooks';
import { reactRefresh } from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import rootConfig from '../eslint.config.js';

/**
 * ESLint uses the config file closest to each linted file, so this file replaces
 * the root config for `frontend/`. It reuses the root rules and adds React ones.
 * (Root `files` patterns such as `frontend/**` do not match from here, hence the
 * browser globals are declared again.)
 */
export default defineConfig(
  globalIgnores(['public/mockServiceWorker.js']),
  rootConfig,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      globals: { ...globals.browser },
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite()],
  },
);
