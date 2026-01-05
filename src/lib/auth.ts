/**
 * ClubHub Authentication Utilities
 * Handles JWT generation, password hashing, and token verification
 */

import { hash, verify } from '@node-rs/argon2';
import { SignJWT, jwtVerify } from 'jose';
import { nanoid } from 'nanoid';

// ============================================
// Configuration & Constants
// ============================================

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || 'your-secret-key-change-in-production'
);

const REFRESH_SECRET = new TextEncoder().encode(
  process.env.REFRESH_SECRET || 'your-refresh-secret-change-in-production'
);

// JWT expiry times
const ACCESS_TOKEN_EXPIRY = '15m'; // 15 minutes
const REFRESH_TOKEN_EXPIRY = '7d'; // 7 days

// Argon2 configuration (production-safe defaults)
const ARGON2_OPTIONS = {
  memoryCost: 19456, // 19 MB
  timeCost: 2,
  outputLen: 32,
  parallelism: 1,
};

// ============================================
// Types
// ============================================

export interface JWTPayload {
  userId: string;
  email: string;
  isOwner: boolean;
  iat?: number;
  exp?: number;
}

export interface RefreshTokenPayload {
  userId: string;
  tokenId: string; // Unique ID for token rotation
  iat?: number;
  exp?: number;
}

// ============================================
// Password Hashing (Argon2)
// ============================================

/**
 * Hash password using Argon2
 * @param password - Plain text password
 * @returns Hashed password string
 */
export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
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
    return await verify(hash, password, ARGON2_OPTIONS);
  } catch (error) {
    // Invalid hash format or verification failed
    return false;
  }
}

// ============================================
// JWT Generation & Verification
// ============================================

/**
 * Generate access token (JWT)
 * Contains user identity and owner status
 * Expires in 15 minutes
 */
export async function generateAccessToken(
  payload: Omit<JWTPayload, 'iat' | 'exp'>
): Promise<string> {
  return new SignJWT(payload as any)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(ACCESS_TOKEN_EXPIRY)
    .sign(JWT_SECRET);
}

/**
 * Generate refresh token
 * Used to obtain new access tokens
 * Expires in 7 days
 * Includes unique tokenId for rotation
 */
export async function generateRefreshToken(
  userId: string
): Promise<{ token: string; tokenId: string }> {
  const tokenId = nanoid(); // Unique ID for this refresh token

  const token = await new SignJWT({ userId, tokenId } as any)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(REFRESH_TOKEN_EXPIRY)
    .sign(REFRESH_SECRET);

  return { token, tokenId };
}

/**
 * Verify and decode access token
 * @param token - JWT access token
 * @returns Decoded payload or null if invalid
 */
export async function verifyAccessToken(
  token: string
): Promise<JWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return payload as JWTPayload;
  } catch (error) {
    // Token expired, invalid signature, or malformed
    return null;
  }
}

/**
 * Verify and decode refresh token
 * @param token - Refresh token
 * @returns Decoded payload or null if invalid
 */
export async function verifyRefreshToken(
  token: string
): Promise<RefreshTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, REFRESH_SECRET);
    return payload as RefreshTokenPayload;
  } catch (error) {
    return null;
  }
}

// ============================================
// OTP Generation
// ============================================

/**
 * Generate 6-digit numeric OTP
 * @returns String of 6 random digits
 */
export function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Calculate OTP expiry time (15 minutes from now)
 */
export function getOTPExpiry(): Date {
  const expiry = new Date();
  expiry.setMinutes(expiry.getMinutes() + 15);
  return expiry;
}

// ============================================
// Token Extraction from Headers
// ============================================

/**
 * Extract bearer token from Authorization header
 * @param authHeader - Authorization header value
 * @returns Token string or null
 */
export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') return null;
  
  return parts[1];
}

// ============================================
// Username Validation
// ============================================

/**
 * Validate username format
 * Rules: No spaces, no special characters, only alphanumeric and underscore
 * @param username - Username to validate
 * @returns True if valid, false otherwise
 */
export function isValidUsername(username: string): boolean {
  const usernameRegex = /^[a-zA-Z0-9_]+$/;
  return usernameRegex.test(username) && username.length >= 3 && username.length <= 50;
}

/**
 * Validate email format
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

/**
 * Validate password strength
 * Minimum 8 characters
 */
export function isValidPassword(password: string): boolean {
  return password.length >= 8;
}
