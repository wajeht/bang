import { hc } from 'hono/client';
import type { createApi } from '../http/routes/index.ts';

export const api = hc<ReturnType<typeof createApi>>('/api');

interface ApiResponse<T> {
    ok: boolean;
    status: number;
    json: () => Promise<T>;
}

/** An answer from the server that isn't the one we asked for. */
export type ApiError = Error & { status?: number };

export function apiError(message: string, status?: number): ApiError {
    return Object.assign(new Error(message), { status });
}

/** Errors carry a message people can read. */
export async function readResponse<T>(request: Promise<ApiResponse<T>>): Promise<T> {
    let response;
    try {
        response = await request;
    } catch {
        throw apiError('Bang can’t be reached. Check your connection and try again.');
    }
    if (response.ok) return response.json();
    const body: unknown = await response.json().catch(() => null);
    const message =
        body && typeof body === 'object' && 'error' in body
            ? String(body.error)
            : 'Something went wrong. Try again.';
    throw apiError(message, response.status);
}
