import { hash, compare } from 'bcryptjs';

/**
 * Hash password using bcryptjs
 * @param password - Plain text password
 * @returns Hashed password string
 */
export async function hashPassword(password: string): Promise<string> {
  // Use 10 rounds as a balanced default
  return hash(password, 10);
}

/**
 * Verify password against hash
 * @param hash - Stored password hash
 * @param password - Plain text password to verify
 * @returns True if password matches, false otherwise
 */
export async function verifyPassword(
  hash: string,
  password: string
): Promise<boolean> {
  try {
    return await compare(password, hash);
  } catch (error) {
    // Verification failed
    return false;
  }
}
