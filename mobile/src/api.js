import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";

// URL do backend: EXPO_PUBLIC_API_URL ou "extra.apiUrl" do app.json (use o IP da máquina na rede local).
export const API_URL = process.env.EXPO_PUBLIC_API_URL || Constants.expoConfig?.extra?.apiUrl || "http://localhost:8080";
const KEY = "ev_refresh";
let access = null;
let onLogout = () => {};

export const setLogoutHandler = (fn) => { onLogout = fn; };
export async function saveSession(s) {
  access = s.access;
  if (s.refresh) await SecureStore.setItemAsync(KEY, s.refresh); // armazenamento criptografado do sistema
}
export async function clearSession() { access = null; await SecureStore.deleteItemAsync(KEY); }

export async function restore() {
  const refresh = await SecureStore.getItemAsync(KEY);
  if (!refresh) return false;
  const r = await fetch(`${API_URL}/api/auth/refresh`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh }) });
  if (!r.ok) { await clearSession(); return false; }
  await saveSession(await r.json());
  return true;
}

export async function api(path, { method = "GET", body } = {}, retry = true) {
  const headers = { "Content-Type": "application/json" };
  if (access) headers.Authorization = `Bearer ${access}`;
  const r = await fetch(`${API_URL}/api/${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  if (r.status === 401 && retry && !path.startsWith("auth/")) {
    if (await restore()) return api(path, { method, body }, false);
    onLogout();
    throw new Error("Sessão expirada. Entre novamente.");
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.erro || `Erro ${r.status}`);
  return data;
}

export async function logout() {
  const refresh = await SecureStore.getItemAsync(KEY);
  try { await api("auth/logout", { method: "POST", body: { refresh } }); } catch { /* ignora */ }
  await clearSession();
}
