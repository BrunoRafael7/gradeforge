import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { api } from "../api";

export function useFetch(path, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try { setData(await api(path)); setError(null); } catch (e) { setError(e.message); }
    setLoading(false);
  }, [path]); // eslint-disable-line
  useEffect(() => { reload(); }, [reload, ...deps]); // eslint-disable-line
  return { data, error, loading, reload, setData };
}

export const Spinner = () => <span className="spinner" />;
export const Loading = () => <div className="empty"><Spinner /></div>;
export const Empty = ({ children }) => <div className="empty">{children}</div>;
export const ErrorBox = ({ error }) => (error ? <div className="alert error">{error}</div> : null);

export function Avatar({ src, name = "?", size = "" }) {
  if (src) return <img className={`avatar ${size}`} src={src} alt="" />;
  const ini = name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  return <span className={`avatar ${size}`}>{ini}</span>;
}

export const fmtDate = (d) => (d ? new Date(d.length === 10 ? d + "T12:00:00" : d).toLocaleDateString("pt-BR") : "-");
export const fmtDateTime = (d) => (d ? new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "-");
export const pct = (v) => (v == null ? "-" : `${Math.round(v * 100)}%`);
export const DIAS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

export function RiskBadge({ nivel, rotulo, prob }) {
  const cls = { bem: "green", atencao: "orange", risco: "red" }[nivel] || "gray";
  return <span className={`badge ${cls}`}>{rotulo}{prob != null && ` · ${pct(prob)}`}</span>;
}

export function StatusBadge({ status }) {
  const map = { em_andamento: ["blue", "Em andamento"], encerrada: ["gray", "Encerrada"], nao_iniciada: ["orange", "Não iniciada"] };
  const [c, t] = map[status] || ["gray", status];
  return <span className={`badge ${c}`}>{t}</span>;
}

export function EntregaBadge({ situacao }) {
  const map = { no_prazo: ["green", "No prazo"], atrasada: ["orange", "Atrasada (70%)"], sem_entrega: ["gray", "Não entregue"], fora_do_prazo: ["red", "Fora do prazo"] };
  const [c, t] = map[situacao] || ["gray", situacao];
  return <span className={`badge ${c}`}>{t}</span>;
}

export function Modal({ title, onClose, children, size = "" }) {
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${size}`}>
        <div className="row between" style={{ marginBottom: 16 }}>
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button className="btn ghost" onClick={onClose} aria-label="Fechar"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs">
      {tabs.map(([key, label, Icon]) => (
        <button key={key} className={value === key ? "active" : ""} onClick={() => onChange(key)}>
          {Icon && <Icon size={16} />} {label}
        </button>
      ))}
    </div>
  );
}

export function CodeEditor({ value, onChange, readOnly, minHeight }) {
  const onKeyDown = (e) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const t = e.target, s = t.selectionStart;
      const v = t.value.slice(0, s) + "    " + t.value.slice(t.selectionEnd);
      onChange(v);
      requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = s + 4; });
    }
  };
  return <textarea className="code" spellCheck={false} value={value} readOnly={readOnly} style={minHeight ? { minHeight } : undefined}
    onChange={(e) => onChange?.(e.target.value)} onKeyDown={onKeyDown} />;
}

export function TestResults({ result }) {
  if (!result) return null;
  const ok = result.passed === result.total;
  return (
    <div>
      <div className={`alert ${ok ? "success" : "warn"}`}>{result.passed} de {result.total} verificações passaram.</div>
      {result.resultados?.map((r, i) => (
        <div key={i} className="test-result">
          <span className={`badge ${r.ok ? "green" : "red"}`}>{r.ok ? "OK" : r.erro || "Falhou"}</span>
          <div><div>{r.nome}</div>{r.mensagem && <div className="muted small"><code>{r.mensagem}</code></div>}</div>
        </div>
      ))}
    </div>
  );
}
