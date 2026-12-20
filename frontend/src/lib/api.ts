const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("tf_token");
}

export function setAuthSession(data: {
  access_token: string;
  user_id: string;
  full_name: string;
  role: string;
  verification_status: string;
  supplier_id?: string | null;
}) {
  localStorage.setItem("tf_token", data.access_token);
  localStorage.setItem("tf_user", JSON.stringify(data));
}

export function clearAuthSession() {
  localStorage.removeItem("tf_token");
  localStorage.removeItem("tf_user");
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };
  if (!(options.body instanceof FormData) && !(options.body instanceof URLSearchParams)) {
    headers["Content-Type"] = headers["Content-Type"] || "application/json";
  }
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "API request failed");
  }
  return res.json();
}

export function getPdfDownloadUrl(relativePath: string): string {
  return `${API_BASE}${relativePath}`;
}
