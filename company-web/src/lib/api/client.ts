const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * The server answers `{ error: { message, issues } }`. A validation failure is
 * described by its first issue, which is more exact than the general message.
 */
function errorMessage(body: unknown): string | undefined {
  const { error } = (body ?? {}) as { error?: { message?: string; issues?: { message?: string }[] } };
  return error?.issues?.[0]?.message ?? error?.message;
}

export async function apiFetch<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
    body?: unknown;
    token: string | null;
  },
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    const contentType = res.headers.get("content-type") ?? "";
    let message = res.statusText;
    if (contentType.includes("application/json")) {
      const body = await res.json().catch(() => null);
      message = errorMessage(body) ?? message;
    } else if (!contentType.includes("text/html")) {
      message = (await res.text().catch(() => "")) || res.statusText;
    }
    throw new ApiError(res.status, message);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** For private files, which an <img src> or <a href> can't fetch with a bearer token. */
export async function apiBlob(path: string, token: string | null): Promise<Blob> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new ApiError(res.status, res.statusText);
  return res.blob();
}

/** Multipart upload —no Content-Type set so fetch adds the multipart boundary itself. */
export async function apiUpload<T>(
  path: string,
  options: { file: File | null; fields?: Record<string, string>; token: string | null },
): Promise<T> {
  const form = new FormData();
  for (const [name, value] of Object.entries(options.fields ?? {})) form.set(name, value);
  if (options.file) form.set("file", options.file);
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: form,
  });

  if (!res.ok) {
    const contentType = res.headers.get("content-type") ?? "";
    let message = res.statusText;
    if (contentType.includes("application/json")) {
      const body = await res.json().catch(() => null);
      message = errorMessage(body) ?? message;
    }
    throw new ApiError(res.status, message);
  }

  return res.json() as Promise<T>;
}
