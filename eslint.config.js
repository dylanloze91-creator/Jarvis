import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/out/**',
      '**/release/**',
      '**/release-test/**', // construction de Jarvis Test (code tiers recopié)
      '**/node_modules/**',
      // Runtime ONNX, Whisper, openWakeWord et Vosk copiés par setup:voice : code tiers, non commité.
      'apps/desktop/voice-assets/**',
      // Environnement Python et sources llama.cpp installés par training/setup-windows.ps1 : code tiers, non commité.
      'training/.venv/**',
      'training/llama.cpp/**',
      // Copies de travail des autres agents (git worktree) : leur code n'est pas celui de cette branche.
      '.claude/worktrees/**',
      // Paquet de la surveillance qui agit, fabriqué par build-veille.mjs à partir du cœur : non commité.
      'apps/desktop/scripts/surveillance-veille.mjs',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
    },
  },
  {
    // Les scripts de build d'electron-builder sont chargés en CommonJS.
    files: ['**/*.cjs'],
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
  prettier,
);
