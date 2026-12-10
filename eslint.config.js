import js from '@eslint/js'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  {
    ignores: ['dist', 'dist-ssr', 'dist-perf', 'node_modules', 'tools', 'art', 'public', 'ai-assistant', 'agents', 'assets', 'mcp-configs', 'test-results', 'playwright-report', 'docs', 'server/system-prompt.js'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
      globals: { ...globals.browser, ...globals.node },
    },
  },
  {
    files: ['src/**/*.tsx'],
    ...jsxA11y.flatConfigs.recommended,
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ['eslint.config.js'],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    // the njs chat guard is plain JavaScript (njs runs it unchanged); its types are in server/chat-guard.d.ts
    files: ['server/**/*.js'],
    ...tseslint.configs.disableTypeChecked,
  },
)
