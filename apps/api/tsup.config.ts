import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/main.ts'],
  format: ['esm'],
  target: 'node24',
  clean: true,
  // The shared package ships TS source, so bundle it into the output.
  noExternal: ['@job-tracker/shared'],
});
