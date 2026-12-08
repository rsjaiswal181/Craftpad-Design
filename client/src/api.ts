let csrfTokenMemory = '';

export function setCsrfToken(token: string): void {
  csrfTokenMemory = token;
}

export function clearCsrfToken(): void {
  csrfTokenMemory = '';
}

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  if (csrfTokenMemory && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    headers.set('X-CSRF-Token', csrfTokenMemory);
  }
  return fetch(input, {
    ...init,
    credentials: 'include',
    headers,
  });
}
