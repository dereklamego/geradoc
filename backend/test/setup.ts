// Global test setup. Runs once before all tests.
// Use this file for global mocks, environment variables, or cleanup.

export async function setup() {
    // Most tests mock the database. The integration suites (e.g. the Stripe
    // webhook) run against TEST_DATABASE_URL when it is set; see
    // src/domains/payments/payments.webhook.spec.ts.
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgresql://test:test@localhost:5432/geradoc_test';
    process.env.JWT_SECRET = 'test_secret_key_for_vitest';
    process.env.NODE_ENV = 'test';
}

export async function teardown() {
    // Global cleanup after all tests
}
