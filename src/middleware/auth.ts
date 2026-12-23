import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env['SESSION_SECRET']?.trim() || EPHEMERAL_SECRET;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `${salt}:${derivedKey.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuffer = Buffer.from(keyHex, 'hex');
  const derivedBuffer = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

interface SessionPayload {
  userId: number;
  uid: string;
  email: string;
  role: string;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>): string {
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 12; // 12 hours
  const fullPayload: SessionPayload = { ...payload, exp };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `cn.${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token.startsWith('cn.')) return null;
  const segments = token.split('.');
  if (segments.length !== 3) return null;
  const encoded = segments[1];
  const providedSig = segments[2];
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export interface AuthUserContext {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  role: string;
  isActive: boolean;
  authSource: 'firebase' | 'carenexus';
}

export interface AuthRequest extends Request {
  authUser?: AuthUserContext;
  firebaseDecoded?: {
    uid: string;
    email?: string;
    name?: string;
  };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is empty.' });
    return;
  }

  try {
    if (token.startsWith('cn.')) {
      const verified = verifySessionToken(token);
      if (!verified) {
        res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
        return;
      }
      const rows = await db
        .select({
          id: users.id,
          uid: users.uid,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          isActive: users.isActive,
        })
        .from(users)
        .where(eq(users.id, verified.userId))
        .limit(1);

      const userRow = rows[0];
      if (!userRow || !userRow.isActive) {
        res.status(401).json({ error: 'Account is inactive or unavailable.' });
        return;
      }

      req.authUser = { ...userRow, authSource: 'carenexus' };
      next();
      return;
    }

    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseDecoded = {
      uid: decoded.uid,
      email: decoded.email,
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
    };

    const email = (decoded.email ?? '').toLowerCase().trim();
    const existing = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        isActive: users.isActive,
      })
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    let userRow = existing[0];
    if (!userRow && email) {
      const displayName =
        typeof decoded.name === 'string' && decoded.name.trim()
          ? decoded.name.trim()
          : email.split('@')[0] || 'CareNexus User';
      const inserted = await db
        .insert(users)
        .values({
          uid: decoded.uid,
          email,
          fullName: displayName,
          role: 'patient',
        })
        .onConflictDoUpdate({
          target: users.email,
          set: { uid: decoded.uid, updatedAt: new Date() },
        })
        .returning({
          id: users.id,
          uid: users.uid,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          isActive: users.isActive,
        });
      userRow = inserted[0];
    }

    if (!userRow || !userRow.isActive) {
      res.status(401).json({ error: 'Account is inactive or unavailable.' });
      return;
    }

    req.authUser = { ...userRow, authSource: 'firebase' };
    next();
  } catch (error) {
    console.error('Authentication verification failed:', error);
    res.status(401).json({ error: 'Unable to verify credentials. Please sign in again.' });
  }
};

export const requireRole = (...allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'You do not have permission to access this resource.' });
      return;
    }
    next();
  };
};
