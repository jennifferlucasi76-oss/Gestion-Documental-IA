import "server-only";
import crypto from "node:crypto";

export const RESET_TOKEN_TTL_MS = 10 * 60 * 1000; // 10 minutos exactos

export interface StoredPasswordReset {
  tokenHash: string;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

export type ResetTokenStatus = "valid" | "used" | "expired" | "invalid";

export function generateRawResetToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function hashResetToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
  } catch {
    return false;
  }
}

export function extractStoredReset(
  appMetadata: Record<string, unknown> | undefined | null
): StoredPasswordReset | null {
  if (!appMetadata || typeof appMetadata !== "object") return null;
  const raw = appMetadata.password_reset;
  if (!raw || typeof raw !== "object") return null;

  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.tokenHash !== "string" ||
    typeof obj.expiresAt !== "string"
  ) {
    return null;
  }

  return {
    tokenHash: obj.tokenHash,
    expiresAt: obj.expiresAt,
    usedAt: typeof obj.usedAt === "string" ? obj.usedAt : null,
    createdAt: typeof obj.createdAt === "string" ? obj.createdAt : "",
  };
}

export function verifyResetTokenState(
  appMetadata: Record<string, unknown> | undefined | null,
  rawToken: string
): { status: ResetTokenStatus; stored: StoredPasswordReset | null } {
  const stored = extractStoredReset(appMetadata);
  if (!stored || !rawToken) {
    return { status: "invalid", stored: null };
  }

  const incomingHash = hashResetToken(rawToken);
  if (!safeEqualHex(stored.tokenHash, incomingHash)) {
    return { status: "invalid", stored: null };
  }

  if (stored.usedAt) {
    return { status: "used", stored };
  }

  const expiresMs = Date.parse(stored.expiresAt);
  if (Number.isNaN(expiresMs) || Date.now() > expiresMs) {
    return { status: "expired", stored };
  }

  return { status: "valid", stored };
}

export function maskEmailAddress(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  if (local.length <= 2) {
    return `${local[0] ?? "*"}***@${domain}`;
  }
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`;
}
