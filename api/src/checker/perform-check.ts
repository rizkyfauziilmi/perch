import {
  HttpClient,
  HttpNetworkError,
  HttpTimeoutError,
} from '@nestjs/http-client';
import { CHECK_ERROR_MAX_LENGTH, CHECK_TIMEOUT_MS } from './constants.js';

export interface CheckResult {
  ok: boolean;
  statusCode: number | null;
  latencyMs: number | null;
  error: string | null;
}

export interface PerformCheckOptions {
  timeoutMs?: number;
  now?: () => number;
}

function truncateError(message: string): string {
  return message.length > CHECK_ERROR_MAX_LENGTH
    ? message.slice(0, CHECK_ERROR_MAX_LENGTH)
    : message;
}

function errorMessage(error: unknown): string {
  if (!(error instanceof Error)) {
    return String(error);
  }
  const cause = error.cause;
  if (cause instanceof Error && cause.message) {
    return cause.message;
  }
  return error.message || 'Request failed';
}

export async function performCheck(
  http: HttpClient,
  url: string,
  options: PerformCheckOptions = {},
): Promise<CheckResult> {
  const timeoutMs = options.timeoutMs ?? CHECK_TIMEOUT_MS;
  const now = options.now ?? Date.now;
  const startedAt = now();

  try {
    const response = await http.get<Response>(url, {
      responseType: 'response',
      timeout: timeoutMs,
      retry: false,
      throwOnHttpError: false,
      redirect: 'follow',
    });
    const latencyMs = Math.max(0, Math.round(now() - startedAt));
    void response.data.body?.cancel().catch(() => {});

    if (response.ok) {
      return {
        ok: true,
        statusCode: response.status,
        latencyMs,
        error: null,
      };
    }
    return {
      ok: false,
      statusCode: response.status,
      latencyMs,
      error: `HTTP ${response.status}`,
    };
  } catch (error) {
    if (error instanceof HttpTimeoutError) {
      return { ok: false, statusCode: null, latencyMs: null, error: 'Timeout' };
    }
    if (error instanceof HttpNetworkError) {
      const cause = error.cause;
      const message =
        (cause instanceof Error && cause.message) || error.message || 'Network error';
      return {
        ok: false,
        statusCode: null,
        latencyMs: null,
        error: truncateError(message),
      };
    }
    return {
      ok: false,
      statusCode: null,
      latencyMs: null,
      error: truncateError(errorMessage(error)),
    };
  }
}
