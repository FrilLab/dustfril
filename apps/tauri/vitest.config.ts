import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // One test compares the dictionaries with the sentences of Core.
  server: { fs: { allow: ['.', '../../crates/core/src'] } },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
});
