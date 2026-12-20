export class ApiError extends Error {
  status: number;
  field?: string;
  errors?: Record<string, string>;

  constructor(message: string, status: number, field?: string, errors?: Record<string, string>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.field = field;
    this.errors = errors;
  }
}

type Options = Omit<RequestInit, 'body'> & { body?: unknown };

export async function api<T = unknown>(path: string, options: Options = {}): Promise<T> {
  const { body, headers, ...rest } = options;
  const isForm = body instanceof FormData;
  const response = await fetch(path.startsWith('/api') ? path : `/api${path}`, {
    credentials: 'same-origin',
    ...rest,
    headers: {
      ...(isForm ? {} : body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(headers || {}),
    },
    body: isForm ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let payload: any = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = { error: text };
  }

  if (!response.ok) {
    throw new ApiError(
      payload?.error || 'Something went wrong. Please try again.',
      response.status,
      payload?.field,
      payload?.errors
    );
  }
  return payload as T;
}

export async function uploadFiles(files: File[]): Promise<{ url: string; type: string }[]> {
  const form = new FormData();
  files.forEach((f) => form.append('files', f));
  const res = await api<{ files: { url: string; type: string }[] }>('/uploads', { method: 'POST', body: form });
  return res.files;
}

export const isDemoEmail = (email: string) => email.endsWith('@demo.sukura.rw') || email.includes('@sukura.rw');
