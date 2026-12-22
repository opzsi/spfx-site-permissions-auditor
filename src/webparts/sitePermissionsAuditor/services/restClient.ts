import { getNextLink, getValue } from '../logic/permissionParser';

/**
 * Minimal response shape shared by SPHttpClientResponse and test fakes.
 * Keeping the service on this interface keeps it free of SPFx imports, so it runs under Node tests.
 */
export interface IHttpResponseLike {
  ok: boolean;
  status: number;
  statusText?: string;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
}

export type HttpGet = (url: string) => Promise<IHttpResponseLike>;
export type Sleep = (ms: number) => Promise<void>;

export class HttpError extends Error {
  public readonly status: number;
  public readonly url: string;
  public constructor(status: number, url: string, message?: string) {
    super(message || 'Request failed (' + status + '): ' + url);
    this.status = status;
    this.url = url;
    // Keep instanceof working when compiled to ES5.
    Object.setPrototypeOf(this, HttpError.prototype);
  }
}

export interface RetryOptions {
  /** Retries after the first attempt for 429 and 503 responses. Default 4. */
  maxRetries?: number;
  /** First backoff when no Retry-After header is sent. Doubles each retry. Default 1000 ms. */
  baseDelayMs?: number;
  /** Upper bound for any single wait. Default 30000 ms. */
  maxDelayMs?: number;
  sleep?: Sleep;
  /** Called before each wait, so the UI can show "throttled, retrying". */
  onRetry?: (info: { url: string; status: number; attempt: number; delayMs: number }) => void;
}

export const defaultSleep: Sleep = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

/** Parses Retry-After (seconds or HTTP date) into milliseconds, or null. */
export function parseRetryAfter(value: string | null, now: number = Date.now()): number | null {
  if (!value) { return null; }
  const secs = Number(value);
  if (!isNaN(secs) && isFinite(secs) && secs >= 0) { return Math.round(secs * 1000); }
  const t = Date.parse(value);
  if (!isNaN(t)) { return Math.max(0, t - now); }
  return null;
}

function isRetryable(status: number): boolean { return status === 429 || status === 503; }

/**
 * GET with throttling handling as recommended for SharePoint Online:
 * on 429 or 503, wait for Retry-After (or exponential backoff) and retry.
 */
export async function getJsonWithRetry(get: HttpGet, url: string, opts: RetryOptions = {}): Promise<unknown> {
  const maxRetries = opts.maxRetries !== undefined ? opts.maxRetries : 4;
  const base = opts.baseDelayMs !== undefined ? opts.baseDelayMs : 1000;
  const cap = opts.maxDelayMs !== undefined ? opts.maxDelayMs : 30000;
  const sleep = opts.sleep || defaultSleep;
  for (let attempt = 0; ; attempt++) {
    let res: IHttpResponseLike;
    try {
      res = await get(url);
    } catch (e) {
      if (attempt >= maxRetries) { throw e; }
      // Network error: back off and retry like a 503.
      const delay = Math.min(cap, base * Math.pow(2, attempt));
      if (opts.onRetry) { opts.onRetry({ url, status: 0, attempt: attempt + 1, delayMs: delay }); }
      await sleep(delay);
      continue;
    }
    if (res.ok) { return res.json(); }
    if (isRetryable(res.status) && attempt < maxRetries) {
      const ra = parseRetryAfter(res.headers.get('Retry-After'));
      const delay = Math.min(cap, ra !== null ? ra : base * Math.pow(2, attempt));
      if (opts.onRetry) { opts.onRetry({ url, status: res.status, attempt: attempt + 1, delayMs: delay }); }
      await sleep(delay);
      continue;
    }
    throw new HttpError(res.status, url);
  }
}

/** Follows odata.nextLink until done or maxItems is reached. Returns the items and whether the cap cut the list short. */
export async function getAllPages<T>(get: HttpGet, url: string, maxItems: number, opts: RetryOptions = {}): Promise<{ items: T[]; truncated: boolean }> {
  const items: T[] = [];
  let next: string | null = url;
  while (next) {
    const body = await getJsonWithRetry(get, next, opts);
    const page = getValue<T>(body);
    for (let i = 0; i < page.length; i++) {
      if (items.length >= maxItems) { return { items, truncated: true }; }
      items.push(page[i]);
    }
    next = getNextLink(body);
    if (next && items.length >= maxItems) { return { items, truncated: true }; }
  }
  return { items, truncated: false };
}

/** Runs tasks with at most `limit` in flight, keeping SharePoint request rates modest. Results keep input order. */
export async function mapLimit<T, R>(inputs: T[], limit: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(inputs.length);
  let nextIndex = 0;
  const worker = async (): Promise<void> => {
    while (nextIndex < inputs.length) {
      const i = nextIndex++;
      out[i] = await fn(inputs[i], i);
    }
  };
  const workers: Promise<void>[] = [];
  for (let w = 0; w < Math.max(1, Math.min(limit, inputs.length)); w++) { workers.push(worker()); }
  await Promise.all(workers);
  return out;
}
