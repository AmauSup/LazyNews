import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // SWC émet les métadonnées de décorateurs nécessaires à l'injection NestJS
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['test/**/*.spec.ts'],
    // Les tests d'intégration partagent la même base de test
    fileParallelism: false,
  },
});
