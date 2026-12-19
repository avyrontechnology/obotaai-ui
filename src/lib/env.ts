import { z } from "zod";

const FALLBACKS = {
  NEXT_PUBLIC_API_BASE_URL: "http://localhost:5001/api/v1",
  NEXT_PUBLIC_WS_BASE_URL: "ws://localhost:5001",
  NEXT_PUBLIC_CONSOLE_API_BASE_URL: "http://localhost:8001/console-service/v1",
} as const;

// Production discipline: in prod builds a missing/invalid var fails loudly so
// a misconfigured deploy never ships (e.g. silently pointing at localhost).
// Local dev keeps localhost fallbacks so `next dev` works with zero setup.
// NOTE: NEXT_PUBLIC_* values are inlined into the client JS bundle — they are
// public config, never secrets. Real secrets must be server-only env vars
// (no NEXT_PUBLIC_ prefix) and never ship to the browser.
const isProd = process.env.NODE_ENV === "production";

const trimmed = (v: unknown) => (typeof v === "string" ? (v.trim() === "" ? undefined : v.trim()) : v);

const urlSchema = (fallback: string) =>
  z.preprocess(trimmed, isProd ? z.string().url() : z.string().url().default(fallback));

// The API base may also be a same-origin path ("/api/v1"): next.config
// inlines that when it proxies an absolute NEXT_PUBLIC_API_BASE_URL to the
// engine, so the session cookie stays first-party.
const sameOriginPath = z
  .string()
  .regex(/^\/(?!\/)/, "must be an absolute URL or a same-origin path like /api/v1");
const apiBase = z.union([z.string().url(), sameOriginPath]);
const apiBaseSchema = (fallback: string) =>
  z.preprocess(trimmed, isProd ? apiBase : apiBase.default(fallback));

const envSchema = z.object({
  NEXT_PUBLIC_API_BASE_URL: apiBaseSchema(FALLBACKS.NEXT_PUBLIC_API_BASE_URL),
  NEXT_PUBLIC_WS_BASE_URL: urlSchema(FALLBACKS.NEXT_PUBLIC_WS_BASE_URL),
  // Optional in production until console-core onboarding is deployed everywhere:
  // falls back to same-origin `/console-service/v1` in prod and localhost:8001 in dev.
  NEXT_PUBLIC_CONSOLE_API_BASE_URL: z.preprocess(
    trimmed,
    apiBase.default(isProd ? "/console-service/v1" : FALLBACKS.NEXT_PUBLIC_CONSOLE_API_BASE_URL)
  ),
});

const parsedEnv = envSchema.safeParse({
  NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
  NEXT_PUBLIC_WS_BASE_URL: process.env.NEXT_PUBLIC_WS_BASE_URL,
  NEXT_PUBLIC_CONSOLE_API_BASE_URL: process.env.NEXT_PUBLIC_CONSOLE_API_BASE_URL,
});

if (!parsedEnv.success) {
  console.error(
    "Invalid environment variables:",
    parsedEnv.error.flatten().fieldErrors,
    "\nFix: set NEXT_PUBLIC_API_BASE_URL (e.g. https://<api-host>/api/v1) and NEXT_PUBLIC_WS_BASE_URL (e.g. wss://<api-host>) in your deployment environment (Vercel → Project → Settings → Environment Variables), then redeploy."
  );
  throw new Error(
    "Invalid environment variables: NEXT_PUBLIC_API_BASE_URL / NEXT_PUBLIC_WS_BASE_URL must be valid URLs"
  );
}

if (!isProd) {
  // Dev fallbacks must be visible, never silent.
  // NOTE: Must use literal keys — Next.js only inlines NEXT_PUBLIC_* vars
  // when accessed as process.env.NEXT_PUBLIC_FOO (not bracket notation).
  if (!process.env.NEXT_PUBLIC_API_BASE_URL?.trim()) {
    console.warn(
      `[env] NEXT_PUBLIC_API_BASE_URL is unset — using dev fallback ${FALLBACKS.NEXT_PUBLIC_API_BASE_URL}`
    );
  }
  if (!process.env.NEXT_PUBLIC_WS_BASE_URL?.trim()) {
    console.warn(
      `[env] NEXT_PUBLIC_WS_BASE_URL is unset — using dev fallback ${FALLBACKS.NEXT_PUBLIC_WS_BASE_URL}`
    );
  }
}

export const env = parsedEnv.data;
