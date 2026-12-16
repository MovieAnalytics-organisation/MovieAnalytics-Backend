export const DEFAULT_CLIENT_URL = 'http://localhost:5173';

export const CORS_METHODS = ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'];
export const CORS_ALLOWED_HEADERS = ['Authorization', 'Content-Type'];
export const CORS_EXPOSED_HEADERS = ['Location', 'Retry-After'];

export const THROTTLE_ERROR_MESSAGE = 'Trop de requêtes. Réessayez plus tard.';

export const GLOBAL_THROTTLE = { 
  ttl: 60_000, 
  limit: Number(process.env.THROTTLE_LIMIT ?? 100), 
};
export const LOGIN_THROTTLE = { default: { ttl: 60_000, limit: 5 } };
export const REGISTRATION_THROTTLE = {
  default: { ttl: 60_000, limit: 5 },
};

export function parseClientOrigins(value: string): string[] {
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

export function isValidClientOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.origin === origin
    );
  } catch {
    return false;
  }
}
