import type { ApiErrorBody } from "@careshelf/contracts";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public issues?: ApiErrorBody["issues"]) {
    super(message);
  }
}

/** Calls the CareShelf API through the same-origin /api proxy (cookies included). */
export async function api<T = any>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const res = await fetch(`/api${path}`, {
    credentials: "include",
    ...rest,
    method: init.method ?? (json !== undefined ? "POST" : "GET"),
    headers: { ...(json !== undefined && { "Content-Type": "application/json" }), ...headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    throw new ApiError(res.status, data?.code ?? "ERROR", data?.message ?? "Something went wrong", data?.issues);
  }
  return data as T;
}

export const post = <T = any>(path: string, json: unknown = {}) => api<T>(path, { method: "POST", json });
export const patch = <T = any>(path: string, json: unknown = {}) => api<T>(path, { method: "PATCH", json });
export const del = <T = any>(path: string) => api<T>(path, { method: "DELETE" });

export async function uploadImage(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/uploads/images", { method: "POST", body: form, credentials: "include" });
  const data = await res.json();
  if (!res.ok) throw new ApiError(res.status, data?.code, data?.message ?? "Upload failed");
  return data.url;
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
export const qs = (params: Record<string, unknown>) => {
  const s = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => v !== undefined && v !== null && v !== "" && s.set(k, String(v)));
  const str = s.toString();
  return str ? `?${str}` : "";
};
