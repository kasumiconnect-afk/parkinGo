import { isAxiosError } from 'axios';

export function authErrorMessage(error: unknown, fallback: string): string {
  if (isAxiosError<{ message?: unknown }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message) && message.every(item => typeof item === 'string')) return message.join(' ');
    return fallback;
  }
  return error instanceof Error ? error.message : fallback;
}
