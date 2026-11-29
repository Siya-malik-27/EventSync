import 'dotenv/config';
import { z } from 'zod';

const booleanFromString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(14).default(12),
  CLIENT_ORIGIN: z.string().min(1),
  COOKIE_SECURE: booleanFromString,
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  HOLD_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  HOLD_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  SEAT_HOLD_TTL_SECONDS: z.coerce.number().int().min(30).max(3_600).default(300),
  CHECKOUT_HOLD_TTL_SECONDS: z.coerce.number().int().min(300).max(1_800).default(600),
  RECONCILIATION_INTERVAL_MS: z.coerce.number().int().min(5_000).default(30_000),
  QR_SIGNING_SECRET: z.string().min(32, 'QR_SIGNING_SECRET must be at least 32 characters'),
  MOCK_PAYMENT_SECRET: z.string().min(32, 'MOCK_PAYMENT_SECRET must be at least 32 characters'),
  RAZORPAY_MODE: z.enum(['auto', 'mock', 'test']).default('auto'),
  RAZORPAY_KEY_ID: z.string().trim().optional(),
  RAZORPAY_KEY_SECRET: z.string().trim().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().trim().optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration');
  console.error(z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;

function isPlaceholderSecret(value: string): boolean {
  return /replace|change[-_ ]?me|example/i.test(value);
}

if (env.NODE_ENV === 'production') {
  const productionSecrets = [
    env.JWT_ACCESS_SECRET,
    env.JWT_REFRESH_SECRET,
    env.QR_SIGNING_SECRET,
    env.MOCK_PAYMENT_SECRET,
    env.RAZORPAY_KEY_ID,
    env.RAZORPAY_KEY_SECRET,
    env.RAZORPAY_WEBHOOK_SECRET,
  ].filter((value): value is string => Boolean(value));

  if (productionSecrets.some(isPlaceholderSecret)) {
    throw new Error('Production secrets must not use example or placeholder values');
  }
}

if (env.NODE_ENV === 'production' && !env.COOKIE_SECURE) {
  throw new Error('COOKIE_SECURE must be true in production');
}

const hasRazorpayKeyId = Boolean(env.RAZORPAY_KEY_ID);
const hasRazorpayKeySecret = Boolean(env.RAZORPAY_KEY_SECRET);

if (hasRazorpayKeyId !== hasRazorpayKeySecret) {
  throw new Error('RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be configured together');
}

export type PaymentProviderMode = 'razorpay' | 'mock';

function resolvePaymentProviderMode(): PaymentProviderMode {
  if (env.RAZORPAY_MODE === 'mock') {
    if (env.NODE_ENV === 'production') {
      throw new Error('The mock payment gateway is not allowed in production');
    }
    return 'mock';
  }

  if (env.RAZORPAY_MODE === 'test' || hasRazorpayKeyId) {
    if (!hasRazorpayKeyId || !hasRazorpayKeySecret) {
      throw new Error('Razorpay test mode requires RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET');
    }

    // Test mode is intentionally the only real gateway mode. Rejecting live
    // keys prevents an accidental real charge even if the wrong credentials are
    // pasted in.
    if (!env.RAZORPAY_KEY_ID!.startsWith('rzp_test_')) {
      throw new Error('Only Razorpay test keys (rzp_test_...) are allowed');
    }

    if (!env.RAZORPAY_WEBHOOK_SECRET) {
      throw new Error('Razorpay test mode requires RAZORPAY_WEBHOOK_SECRET');
    }

    return 'razorpay';
  }

  if (env.NODE_ENV === 'production') {
    throw new Error('Razorpay test credentials are required in production');
  }

  return 'mock';
}

export const paymentProviderMode = resolvePaymentProviderMode();

export const clientOrigins = env.CLIENT_ORIGIN.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (env.NODE_ENV === 'production') {
  if (clientOrigins.length === 0) {
    throw new Error('CLIENT_ORIGIN must list at least one explicit HTTPS origin in production');
  }

  for (const origin of clientOrigins) {
    let parsedOrigin: URL;

    try {
      parsedOrigin = new URL(origin);
    } catch {
      throw new Error('CLIENT_ORIGIN must list valid HTTPS origins in production');
    }

    if (parsedOrigin.protocol !== 'https:' || parsedOrigin.origin !== origin) {
      throw new Error('CLIENT_ORIGIN must list explicit HTTPS origins in production');
    }
  }
}

export const isProduction = env.NODE_ENV === 'production';
