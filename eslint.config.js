import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  // decors/scenes : dessins 3D repris tels quels de Seuil 0.29, non typés.
  { ignores: ['dist', 'dist-firefox', 'node_modules', 'src/decors/scenes', 'src/decors/kit.ts'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { plugins: { 'react-hooks': reactHooks }, rules: { ...reactHooks.configs.recommended.rules } },
  // Le domaine ne connaît ni l'écran, ni le navigateur, ni three.js : il doit rester testable seul.
  {
    files: ['src/domain/**', 'src/commands/**'],
    rules: {
      'no-restricted-globals': ['error', 'window', 'document', 'chrome', 'localStorage'],
      'no-restricted-imports': ['error', { patterns: ['react*', 'three*', '@react-three/*', 'zustand*', '**/storage/*', '**/state/*'] }],
    },
  },
);
