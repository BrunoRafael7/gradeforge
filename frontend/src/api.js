// Cliente HTTP: access token só em memória; refresh token em sessionStorage (some ao fechar a aba).
let accessToken = null;
let onLogout = () => {};
const REFRESH_KEY = "ev_refresh";

export function setSession(s) {
  accessToken = s?.access || null;
  if (s?.refresh) sessionStorage.setItem(REFRESH_KEY, s.refresh);
}
export function clearSession() {
  accessToken = null;
  sessionStorage.removeItem(REFRESH_KEY);
}
export function setLogoutHandler(fn) { onLogout = fn; }
export function hasRefresh() { return !!sessionStorage.getItem(REFRESH_KEY); }

let refreshing = null;
export async function refresh() {
  const token = sessionStorage.getItem(REFRESH_KEY);
  if (!token) throw new Error("sem sessão");
  refreshing ??= fetch("/api/auth/refresh", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh: token }),
  }).then(async (r) => {
    if (!r.ok) throw new Error("sessão expirada");
    const s = await r.json();
    setSession(s);
    return s;
  }).finally(() => { refreshing = null; });
  return refreshing;
}

export async function api(path, { method = "GET", body, form, raw } = {}, retry = true) {
  const headers = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
  // Limite de tempo: IA pode demorar; demais rotas falham rápido em vez de travar a tela.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), /^(ia\/|aluno\/(chat|dicas))/.test(path) ? 300000 : 45000);
  let r;
  try { r = await fetch(`/api/${path}`, { method, headers, body: payload, signal: ctrl.signal }); }
  catch (e) {
    throw new Error(e.name === "AbortError" ? "O servidor não respondeu a tempo. Tente novamente." : "Não foi possível conectar ao servidor.");
  } finally { clearTimeout(timer); }
  if (r.status === 401 && retry && hasRefresh() && !path.startsWith("auth/")) {
    try { await refresh(); return api(path, { method, body, form, raw }, false); }
    catch { clearSession(); onLogout(); throw new Error("Sessão expirada. Entre novamente."); }
  }
  if (raw) {
    if (!r.ok) throw new Error("Falha no download");
    return r;
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(data.erro || `Erro ${r.status}`);
    err.status = r.status;
    throw err;
  }
  return data;
}

export async function download(path, filename) {
  const r = await api(path, { raw: true });
  const blob = await r.blob();
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}
