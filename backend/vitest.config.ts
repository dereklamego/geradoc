import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        globals: true,
        environment: 'node',
        // Test files must match this pattern to be picked up
        include: ['src/**/*.spec.ts', 'test/**/*.spec.ts', 'test/**/*.e2e-spec.ts'],
        // Global setup before all tests
        globalSetup: './test/setup.ts',
        // Booting the full Fastify app (swagger, stripe, prisma) in beforeAll
        // takes well over the 10s default on slow disks (e.g. WSL /mnt/c).
        hookTimeout: 120_000,
        // The integration suites share one test database and truncate its
        // tables: with TEST_DATABASE_URL set, test files run one at a time.
        fileParallelism: !process.env.TEST_DATABASE_URL,
        coverage: {
            provider: 'v8',
            reporter: ['text', 'json', 'html'],
            include: ['src/domains/**', 'src/shared/**'],
            exclude: ['**/*.spec.ts', '**/*.d.ts'],
        },
    },
});
