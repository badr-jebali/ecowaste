import type { ApiEnvelope, ApiErrorItem, Paginated } from './types';

// In production the dashboard and API share one origin, and /api/* is routed
// to the backend service by vercel.json. Locally, NEXT_PUBLIC_API_URL can point
// at the separate backend dev server (see web/.env.example).
const rawUrl = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

/** Base URL of the API, e.g. /api/v1 on Vercel or http://localhost:5000/api/v1 locally (no trailing slash). */
export const API_URL = rawUrl.replace(/\/+$/, '');

function deriveOrigin(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    // Relative API URL: protected files are served from the same origin.
    return '';
  }
}

/** Origin that serves protected files, e.g. http://localhost:5000 locally, or '' on Vercel (same origin). */
export const API_ORIGIN = deriveOrigin(API_URL);

/** localStorage key holding the JWT. */
export const TOKEN_KEY = 'waste_token';

export class ApiError extends Error {
  status: number;
  errors?: ApiErrorItem[];

  constructor(status: number, message: string, errors?: ApiErrorItem[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errors = errors;
  }
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* storage unavailable */
  }
}

export function clearToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
}

type QueryValue = string | number | boolean | null | undefined;

/** Builds a query string from params, skipping empty values. Returns '' or '?a=1&b=2'. */
export function buildQuery(params?: Record<string, QueryValue>): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.append(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;
let redirecting = false;

/** AuthProvider registers a handler so a 401 on an authenticated call logs the user out. */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

function handleUnauthorized(): void {
  clearToken();
  if (unauthorizedHandler) {
    unauthorizedHandler();
    return;
  }
  if (typeof window !== 'undefined' && !redirecting) {
    redirecting = true;
    window.location.assign('/login');
  }
}

export interface ApiFetchOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  /** Whether to send the Authorization header. Defaults to true. */
  auth?: boolean;
}

/**
 * Core fetch wrapper: resolves the API envelope `{ success, message, data, meta }`,
 * throws ApiError on failures and triggers logout on 401 for authenticated calls.
 */
export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<ApiEnvelope<T>> {
  const { method = 'GET', body, auth = true } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };

  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let payload: BodyInit | undefined;
  if (body instanceof FormData) {
    payload = body; // browser sets the multipart boundary; never set Content-Type here
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const url = `${API_URL}${path.startsWith('/') ? path : `/${path}`}`;

  let response: Response;
  try {
    response = await fetch(url, { method, headers, body: payload, cache: 'no-store' });
  } catch {
    throw new ApiError(0, 'Unable to reach the server. Please check your connection and try again.');
  }

  let json: unknown = null;
  const text = await response.text();
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!response.ok) {
    const errBody = (json ?? {}) as { message?: string; errors?: ApiErrorItem[] };
    const message =
      errBody.message ||
      (response.status === 403
        ? 'You do not have permission to perform this action.'
        : response.status === 404
          ? 'The requested resource was not found.'
          : response.status === 429
            ? 'Too many requests. Please slow down and try again.'
            : response.status >= 500
              ? 'The server encountered an error. Please try again later.'
              : `Request failed (${response.status}).`);

    if (response.status === 401 && auth) {
      handleUnauthorized();
    }
    throw new ApiError(response.status, message, Array.isArray(errBody.errors) ? errBody.errors : undefined);
  }

  if (!json || typeof json !== 'object') {
    throw new ApiError(response.status, 'Unexpected response from the server.');
  }

  const envelope = json as ApiEnvelope<T>;
  return envelope;
}

/** Convenience helper for paginated list endpoints. */
export async function apiList<T>(
  path: string,
  params?: Record<string, QueryValue>,
  options: Omit<ApiFetchOptions, 'method' | 'body'> = {},
): Promise<Paginated<T>> {
  const res = await apiFetch<T[]>(`${path}${buildQuery(params)}`, { ...options, method: 'GET' });
  const items = Array.isArray(res.data) ? res.data : [];
  const meta = res.meta ?? { page: 1, limit: items.length || 20, total: items.length, totalPages: 1 };
  return { items, meta };
}

/** Extracts a human-friendly message from any thrown value. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Something went wrong. Please try again.';
}

/** Formats ApiError.errors as "field: message" lines for inline display. */
export function errorDetails(err: unknown): string[] {
  if (err instanceof ApiError && err.errors?.length) {
    return err.errors.map((e) => (e.field ? `${e.field}: ${e.message}` : e.message));
  }
  return [];
}
