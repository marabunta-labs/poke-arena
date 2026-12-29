import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { networkInterfaces } from 'node:os';
import { createRelay } from './server/relay';

// So that invitation links work from a phone, which cannot open "localhost".
const lanIp = Object.values(networkInterfaces()).flat().find((i) => i?.family === 'IPv4' && !i.internal)?.address ?? '';

/** The relay other devices play through, in `npm run dev`, `lan` and `preview`. */
const relay = (): Plugin => {
  const attach = (server: { httpServer: { on(event: 'upgrade', listener: ReturnType<typeof createRelay>): void } | null }) => {
    server.httpServer?.on('upgrade', createRelay());
  };
  return { name: 'relay', configureServer: attach, configurePreviewServer: attach };
};

export default defineConfig(({ command }) => ({
  plugins: [react(), relay()],
  // Never baked into a build that could be published.
  define: { __LAN_IP__: JSON.stringify(command === 'build' ? '' : lanIp) },
  build: {
    target: 'es2022',
    // The Pokémon Showdown simulator is big by nature (all species, moves, abilities and items).
    chunkSizeWarningLimit: 4000,
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    testTimeout: 60_000,
  },
}));
