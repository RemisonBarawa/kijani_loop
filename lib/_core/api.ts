import { getApiBaseUrl } from "@/constants/oauth";
import * as Auth from "./auth";

export async function apiCall<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...((options.headers as Record<string, string>) ?? {}) };
  const sessionToken = await Auth.getSessionToken();
  if (sessionToken) headers.Authorization = `Bearer ${sessionToken}`;
  const baseUrl = getApiBaseUrl();
  const url = baseUrl ? `${baseUrl.replace(/\/$/, "")}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}` : endpoint;
  const response = await fetch(url, { ...options, headers, credentials: "include" });
  if (!response.ok) { const text = await response.text(); throw new Error(text || `API call failed (${response.status})`); }
  return response.json() as Promise<T>;
}

export async function exchangeOAuthCode(code: string, state: string) { const result = await apiCall<{ app_session_id: string; user: any }>(`/api/oauth/mobile?${new URLSearchParams({ code, state })}`); return { sessionToken: result.app_session_id, user: result.user }; }
export async function logout() { await apiCall<void>("/api/auth/logout", { method: "POST" }); }
export async function getMe(): Promise<any | null> { try { return (await apiCall<{ user: any }>("/api/auth/me")).user ?? null; } catch { return null; } }
export async function establishSession(token: string) { try { await apiCall("/api/auth/session", { method: "POST", headers: { Authorization: `Bearer ${token}` } }); return true; } catch { return false; } }
