import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  FRONTEND_URL: z
    .string()
    .url("FRONTEND_URL must be a valid origin URL")
    .transform((url) => url.replace(/\/+$/, "")),
  AUTH_COOKIE_NAME: z
    .string()
    .trim()
    .min(1)
    .default("LuckyZone247_session"),
  SESSION_SHORT_HOURS: z.coerce.number().positive().default(2),
  SESSION_LONG_HOURS: z.coerce.number().positive().default(8),
  RESET_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(30),
  AUTH_COOKIE_SAMESITE: z.enum(["lax", "strict", "none"]).optional(),
  AUTH_COOKIE_SECURE: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  AUTH_COOKIE_DOMAIN: z.string().trim().min(1).optional(),
  DEMO_MODE: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  TRUST_PROXY: z.string().trim().optional(),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  const details = parsedEnv.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid environment configuration: ${details}`);
}

const raw = parsedEnv.data;

const isProduction = raw.NODE_ENV === "production";
const frontendOrigin = new URL(raw.FRONTEND_URL).origin;
const isCrossOriginHttps =
  isProduction && frontendOrigin.startsWith("https://");

const cookieSameSite: "lax" | "strict" | "none" =
  raw.AUTH_COOKIE_SAMESITE ?? (isCrossOriginHttps ? "none" : "lax");

const cookieSecure: boolean =
  raw.AUTH_COOKIE_SECURE ?? (isProduction || cookieSameSite === "none");

export const env = {
  port: raw.PORT,
  nodeEnv: raw.NODE_ENV,
  isProduction,
  databaseUrl: raw.DATABASE_URL,
  frontendOrigin,
  cookieName: raw.AUTH_COOKIE_NAME,
  cookieSameSite,
  cookieSecure,
  cookieDomain: raw.AUTH_COOKIE_DOMAIN,
  sessionShortMs: raw.SESSION_SHORT_HOURS * 60 * 60 * 1000,
  sessionLongMs: raw.SESSION_LONG_HOURS * 60 * 60 * 1000,
  resetTokenTtlMs: raw.RESET_TOKEN_TTL_MINUTES * 60 * 1000,
  /**
   * Play credits only. The admin may pick winning numbers, players are told so in the app, and
   * withdrawals are switched off. When false, every result is a uniform random draw.
   */
  demoMode: raw.DEMO_MODE,
  trustProxy:
    raw.TRUST_PROXY === "true" || raw.TRUST_PROXY === "1"
      ? 1
      : false,
} as const;
