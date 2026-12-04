import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // In GitHub Actions, label this package's section of the run summary.
    reporters: process.env.GITHUB_ACTIONS
      ? ['default', ['github-actions', { jobSummary: { title: 'Web app tests' } }]]
      : ['default'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        '**/*.test.{ts,tsx}',
        'src/test/**',
        'src/main.ts',
        'src/migrate-cli.ts',
        'src/db/client.ts',
        'src/db/migrate.ts',
        'src/db/schema.ts',
        'src/vite-env.d.ts',
        'src/main.tsx',
        // Pages without tests yet. Remove a page from this list when you add its tests.
        'src/pages/{Board,Customers,Home,Jobs,MyJobs,Sites}.tsx',
        'src/components/**',
        'src/lib/useListParams.ts',
        'src/App.tsx',
        'src/auth/AuthContext.tsx',
        'src/auth/ProtectedRoute.tsx',
      ],
      thresholds: { lines: 70, statements: 70, functions: 70, branches: 70 },
    },
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
