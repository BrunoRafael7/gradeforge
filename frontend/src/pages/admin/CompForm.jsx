import { useState } from "react";
import { DIAS } from "../../components/ui";

export const COMP_VAZIA = { nome: "", resumo: "", data_inicio: "", data_fim: "", dias_semana: [], horario_inicio: "19:00", carga_horaria_semanal: 4, sala: "", professores: [] };

export default function CompForm({ initial, professores, onSubmit, submitLabel = "Salvar", busy }) {
  const [f, setF] = useState({ ...COMP_VAZIA, ...initial });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggle = (k, v) => setF({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });
  return (
    <form className="form-grid" onSubmit={(e) => { e.preventDefault(); onSubmit({ ...f, carga_horaria_semanal: Number(f.carga_horaria_semanal) }); }}>
      <label className="field">Nome da competência<input value={f.nome} onChange={set("nome")} required /></label>
      <label className="field">Sala<input value={f.sala} onChange={set("sala")} required placeholder="Bloco B - Sala 204" /></label>
      <label className="field full">Resumo do que o aluno irá aprender<textarea rows={3} value={f.resumo} onChange={set("resumo")} required /></label>
      <label className="field">Data de início<input type="date" value={f.data_inicio} onChange={set("data_inicio")} required /></label>
      <label className="field">Data de fim<input type="date" value={f.data_fim} onChange={set("data_fim")} required /></label>
      <div className="field">Dias da semana
        <div className="chips">{DIAS.map((d, i) => <button type="button" key={d} className={`chip ${f.dias_semana.includes(i) ? "active" : ""}`} onClick={() => toggle("dias_semana", i)}>{d}</button>)}</div></div>
      <div className="row">
        <label className="field" style={{ flex: 1 }}>Carga horária semanal
          <select value={f.carga_horaria_semanal} onChange={set("carga_horaria_semanal")}><option value={4}>4 horas</option><option value={2}>2 horas</option></select></label>
        <label className="field" style={{ flex: 1 }}>Horário de início<input type="time" value={f.horario_inicio} onChange={set("horario_inicio")} required /></label>
      </div>
      <div className="field full">Professores alocados (uma turma pode ter mais de um)
        <div className="chips">{professores.map((p) => <button type="button" key={p.id} className={`chip ${f.professores.includes(p.id) ? "active" : ""}`} onClick={() => toggle("professores", p.id)}>{p.nome}</button>)}</div></div>
      {initial?.id && (
        <label className="row full"><input type="checkbox" checked={!!f.encerrada} onChange={(e) => setF({ ...f, encerrada: e.target.checked })} /> Encerrar competência manualmente</label>)}
      <div className="full row" style={{ justifyContent: "flex-end" }}><button className="btn lg" disabled={busy}>{submitLabel}</button></div>
    </form>
  );
}
