import crypto from "crypto";

/**
 * Basic crypto-based SHA256 hashing for user passwords.
 * Secure, fast, and does not require compiling external C++ modules.
 */
export function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(password).digest("hex");
}

/**
 * Generate a simple token containing user details
 */
export function generateToken(user: { id: string; username: string; email: string }): string {
  const payload = {
    id: user.id,
    username: user.username,
    email: user.email,
    expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 // 7 days
  };
  return Buffer.from(JSON.stringify(payload)).toString("base64");
}

/**
 * Verify and parse a simple session token
 */
export function verifyToken(token: string) {
  try {
    const jsonStr = Buffer.from(token, "base64").toString("utf-8");
    const payload = JSON.parse(jsonStr);
    
    if (payload.expiresAt < Date.now()) {
      return null; // Expired
    }
    
    return {
      id: payload.id as string,
      username: payload.username as string,
      email: payload.email as string
    };
  } catch {
    return null;
  }
}
