/**
 * CRITICAL: Make HTTP requests with automatic timeout protection.
 * Prevents cascading failures due to hung requests from unreachable services.
 * Uses AbortController to cleanly abort timed-out requests.
 */

export interface FetchWithTimeoutOptions extends RequestInit {
  /**
   * Timeout in milliseconds. Default: 90_000ms (90s) — Render free-tier cold-start safe (~60s wake + buffer).
   * Override only for external APIs that must fail fast (Expo Push, Supabase, etc.).
   */
  timeoutMs?: number;
  /** Service name for logging (e.g. 'trading-api', 'expo-push'). Default: 'unknown' */
  serviceName?: string;
}

/**
 * Fetch with mandatory timeout protection.
 * @param url - Target URL
 * @param options - Fetch options + timeoutMs + serviceName
 * @returns Response or throws on timeout/error
 * @throws {Error} If timeout expires or network error occurs
 *
 * @example
 * const response = await fetchWithTimeout('https://api.example.com/data', {
 *   method: 'POST',
 *   timeoutMs: 3000,
 *   serviceName: 'example-api'
 * });
 */
export async function fetchWithTimeout(
  url: string,
  options: FetchWithTimeoutOptions = {},
): Promise<Response> {
  const timeoutMs = options.timeoutMs ?? 90_000;
  const serviceName = options.serviceName ?? 'unknown';

  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error(`[fetchWithTimeout] Invalid timeout: ${timeoutMs}ms`);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    // Check for HTTP error after timeout interval completes
    if (!response.ok) {
      console.warn(
        `[fetchWithTimeout] HTTP ${response.status} from ${serviceName} (${url}): ${response.statusText}`,
      );
    }

    return response;
  } catch (error) {
    clearTimeout(timeoutId);

    const isAbortError = error instanceof Error && error.name === 'AbortError';
    if (isAbortError) {
      throw new Error(
        `[fetchWithTimeout] Timeout after ${timeoutMs}ms from ${serviceName} (${url}). ` +
        `Service may be unreachable or overloaded.`,
      );
    }

    // Re-throw network errors, DNS failures, etc.
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `[fetchWithTimeout] Failed to fetch from ${serviceName} (${url}): ${message}`,
    );
  }
}

/**
 * JSON-specific convenience wrapper with automatic timeouts.
 * @param url - Target URL
 * @param options - Fetch options for JSON endpoints
 * @returns Parsed JSON response
 * @throws {Error} If timeout, network error, or JSON parsing fails
 */
export async function fetchJsonWithTimeout<T = unknown>(
  url: string,
  options: FetchWithTimeoutOptions = {},
): Promise<T> {
  const response = await fetchWithTimeout(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    throw new Error(
      `[fetchJsonWithTimeout] HTTP ${response.status} from ${options.serviceName} (${url})`,
    );
  }

  try {
    return (await response.json()) as T;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `[fetchJsonWithTimeout] JSON parse error from ${options.serviceName} (${url}): ${message}`,
    );
  }
}
