import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // In GitHub Actions, label this package's section of the run summary.
    reporters: process.env.GITHUB_ACTIONS
      ? ['default', ['github-actions', { jobSummary: { title: 'API tests' } }]]
      : ['default'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: [
        '**/*.test.ts',
        'src/test/**',
        'src/main.ts',
        'src/migrate-cli.ts',
        'src/db/client.ts',
        'src/db/migrate.ts',
        'src/db/schema.ts',
        'src/vite-env.d.ts',
        'src/main.tsx',
        'src/pages/**',
        'src/App.tsx',
        'src/auth/AuthContext.tsx',
        'src/auth/ProtectedRoute.tsx',
      ],
      thresholds: { lines: 70, statements: 70, functions: 70, branches: 70 },
    },
    include: ['src/**/*.test.ts'],
    globalSetup: ['./src/test/global-setup.ts'],
    testTimeout: 20_000,
    hookTimeout: 120_000,
  },
});
