import { z } from "zod";

const envSchema = z.object({
  SMTP_HOST: z.string().trim().min(1).optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional(),
  SMTP_SECURE: z.enum(["true", "false"]).transform(value => value === "true").optional(),
  SMTP_USER: z.string().trim().min(1).optional(),
  SMTP_PASSWORD: z.string().min(1).optional(),
  MAIL_FROM: z.string().trim().refine(value => {
    const address = /^[^<>@,\r\n]*<([^<>]+)>$/.exec(value)?.[1] ?? value;
    return z.email().safeParse(address).success;
  }, "Expected one sender address with an optional display name").optional(),
  CLOUDINARY_CLOUD_NAME: z.string().regex(/^[a-zA-Z0-9_-]+$/).optional(),
  CLOUDINARY_API_KEY: z.string().min(1).optional(),
  CLOUDINARY_API_SECRET: z.string().min(1).optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().min(1).default("0.0.0.0"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  AUTH_RATE_LIMIT_SECRET: z.string().min(32).optional(),
  CORS_ORIGINS: z.string().default("http://localhost:8081,http://localhost:19006"),
  DATABASE_URL: z.string().refine((value) => {
    try {
      const url = new URL(value);
      return ["postgresql:", "postgres:"].includes(url.protocol)
        && Boolean(url.hostname)
        && url.pathname.length > 1;
    } catch {
      return false;
    }
  }, "DATABASE_URL must be a PostgreSQL URL with a host and database name").optional(),
}).refine(env => Boolean(env.SMTP_USER) === Boolean(env.SMTP_PASSWORD), {
  message: "Configure both SMTP_USER and SMTP_PASSWORD or neither",
});

export type AppConfig = z.infer<typeof envSchema>;

export function loadConfig(environment: NodeJS.ProcessEnv = process.env): AppConfig {
  return envSchema.parse(environment);
}
