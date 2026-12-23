import { auth } from './firebase.ts';

// Session token is kept strictly in JS memory (never localStorage or sessionStorage).
let memoryToken: string | null = null;

export function setMemorySessionToken(token: string | null): void {
  memoryToken = token;
}

export function getMemorySessionToken(): string | null {
  return memoryToken;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  requireToken = false,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let bearer = memoryToken;
  if (!bearer && auth.currentUser) {
    bearer = await auth.currentUser.getIdToken();
  }

  if (bearer) {
    headers.set('Authorization', `Bearer ${bearer}`);
  } else if (requireToken) {
    throw new Error('Please sign in to perform this action.');
  }

  const res = await fetch(path, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}
