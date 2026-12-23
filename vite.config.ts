import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { licenses } from './scripts/licenses.mjs';

// Sortie dans dist/ : c'est ce dossier qu'on charge comme extension non empaquetée.
export default defineConfig({
  plugins: [react(), licenses()],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // esnext + terser : évite l'étape esbuild qui passe par des fichiers temporaires (refusés sur ce poste).
    target: 'esnext',
    minify: 'terser',
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      // Deux pages : la page d'accueil, et la fenêtre du bouton du navigateur.
      input: { newtab: 'newtab.html', popup: 'popup.html' },
      output: {
        // Bibliothèques en morceaux séparés : mise en cache, et fichiers de taille raisonnable.
        manualChunks(id) {
          if (id.includes('node_modules/three/')) return 'three';
          if (id.includes('node_modules/@react-three/')) return 'r3f';
          if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) return 'react';
        },
      },
    },
  },
});
