// Shared E2E credentials loader — reads from process.env / .env.local so no passwords live in git.

let loaded = false;

function ensureEnvLoaded(): void {
  if (loaded) return;
  loaded = true;
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // Allow CI / callers to supply E2E_* env vars without a local .env.local file.
  }
}

export function e2ePassword(role: "admin" | "staff"): string {
  ensureEnvLoaded();
  const key = role === "admin" ? "E2E_ADMIN_PASSWORD" : "E2E_STAFF_PASSWORD";
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing ${key} in environment / .env.local — set explicit E2E test credentials before running Playwright`);
  }
  return value;
}

export function e2eEmail(role: "admin" | "staff"): string {
  ensureEnvLoaded();
  const key = role === "admin" ? "E2E_ADMIN_EMAIL" : "E2E_STAFF_EMAIL";
  return process.env[key] || (role === "admin" ? "admin@ucom.local" : "staff@ucom.local");
}
