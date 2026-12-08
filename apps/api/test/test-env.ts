/**
 * Points the API at a separate database (`careshelf_test`) so tests never touch demo data,
 * and turns every outside service off (email, Cloudinary, SSLCommerz) so tests run offline.
 * Loaded by Jest before any test file, and by the global setup.
 */
import { config } from 'dotenv';
import { resolve } from 'node:path';

export function useTestEnvironment() {
  config({ path: resolve(__dirname, '../../../.env'), quiet: true });
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error('DATABASE_URL is missing. Copy .env.example to .env and run `pnpm db:start`.');
  const url = new URL(base);
  if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Tests only run against a local database.');
  url.pathname = '/careshelf_test';
  Object.assign(process.env, {
    NODE_ENV: 'test',
    DOTENV_CONFIG_QUIET: 'true',
    DATABASE_URL: url.toString(),
    SESSION_SECRET: process.env.SESSION_SECRET || 'test-session-secret-that-is-long-enough-123',
    WEB_URL: 'http://localhost:3000',
    PUBLIC_API_URL: 'http://localhost:3000/api',
    BREVO_API_KEY: '',
    RESEND_API_KEY: '',
    CLOUDINARY_CLOUD_NAME: '',
    CLOUDINARY_API_KEY: '',
    CLOUDINARY_API_SECRET: '',
    // Google is switched on with fake keys; the tests replace the call to Google itself.
    GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com',
    GOOGLE_CLIENT_SECRET: 'test-google-secret',
    SSLCOMMERZ_STORE_ID: '',
    SSLCOMMERZ_STORE_PASSWORD: '',
  });
}

useTestEnvironment();
