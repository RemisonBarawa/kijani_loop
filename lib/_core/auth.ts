import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { SESSION_TOKEN_KEY, USER_INFO_KEY } from "@/constants/oauth";

export type AppRole = "user" | "admin" | "citizen" | "collector" | "recycler" | "county_officer";
export type User = { id: number; openId: string; name: string | null; email: string | null; phone: string | null; loginMethod: string | null; role: AppRole; onboardingComplete: boolean; lastSignedIn: Date | string };

async function read(key: string) { return Platform.OS === "web" ? window.localStorage.getItem(key) : SecureStore.getItemAsync(key); }
async function write(key: string, value: string) { if (Platform.OS === "web") { window.localStorage.setItem(key, value); return; } await SecureStore.setItemAsync(key, value); }
async function remove(key: string) { if (Platform.OS === "web") { window.localStorage.removeItem(key); return; } await SecureStore.deleteItemAsync(key); }

export async function getSessionToken() { try { return await read(SESSION_TOKEN_KEY); } catch { return null; } }
export async function setSessionToken(token: string) { await write(SESSION_TOKEN_KEY, token); }
export async function removeSessionToken() { await remove(SESSION_TOKEN_KEY); }
export async function getUserInfo(): Promise<User | null> { try { const info = await read(USER_INFO_KEY); return info ? JSON.parse(info) as User : null; } catch { return null; } }
export async function setUserInfo(user: User) { await write(USER_INFO_KEY, JSON.stringify(user)); }
export async function clearUserInfo() { await remove(USER_INFO_KEY); }
