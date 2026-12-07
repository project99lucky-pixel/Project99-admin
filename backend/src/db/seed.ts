import "dotenv/config";
import { z } from "zod";
import { db, pool } from "./index.js";
import { admins } from "./schema/index.js";
import { hashPassword } from "../utils/crypto.js";

const seedEnvSchema = z.object({
  SEED_ADMIN_USER_ID: z
    .string()
    .trim()
    .min(2, "SEED_ADMIN_USER_ID is required.")
    .max(64),
  SEED_ADMIN_NAME: z
    .string()
    .trim()
    .min(2, "SEED_ADMIN_NAME is required.")
    .max(120),
  SEED_ADMIN_PASSWORD: z
    .string()
    .min(12, "SEED_ADMIN_PASSWORD must be at least 12 characters."),
  SEED_ADMIN_ROLE: z.enum(["super", "regional"]).default("super"),
  SEED_ADMIN_REGION_CODE: z.string().trim().min(1).max(16).default("GLOBAL"),
  SEED_ADMIN_REGION_LABEL: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .default("Global Operations"),
  SEED_ADMIN_ENV_TAG: z.string().trim().min(1).max(64).default("PROD-IN-01"),
  SEED_ADMIN_EMAIL: z.string().trim().email().optional(),
});

async function runSeed() {
  const parsed = seedEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("\n  - ");
    throw new Error(
      `Missing or invalid seed environment variables:\n  - ${issues}`,
    );
  }

  const data = parsed.data;
  const normalizedUserId = data.SEED_ADMIN_USER_ID.toUpperCase();
  const passwordHash = await hashPassword(data.SEED_ADMIN_PASSWORD);

  const inserted = await db
    .insert(admins)
    .values({
      userId: normalizedUserId,
      name: data.SEED_ADMIN_NAME,
      passwordHash,
      role: data.SEED_ADMIN_ROLE,
      regionCode: data.SEED_ADMIN_REGION_CODE.toUpperCase(),
      regionLabel: data.SEED_ADMIN_REGION_LABEL,
      environmentTag: data.SEED_ADMIN_ENV_TAG,
      email: data.SEED_ADMIN_EMAIL ?? null,
      isActive: true,
    })
    .onConflictDoNothing({ target: admins.userId })
    .returning({ userId: admins.userId, role: admins.role });

  if (inserted.length === 0) {
    console.log(`Admin '${normalizedUserId}' already exists. No changes made.`);
  } else {
    console.log(
      `Seeded admin '${inserted[0]?.userId}' (${inserted[0]?.role}).`,
    );
  }
}

runSeed()
  .catch((error) => {
    console.error("Seed failed:");

    console.dir(error, {
      depth: null,
      colors: true,
    });

    if (error instanceof Error && error.cause) {
      console.error("Underlying database error:");
      console.dir(error.cause, {
        depth: null,
        colors: true,
      });
    }

    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
