import { Edit, Eye, Plus, Trash2, Wand2 } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../api";
import { CodeEditor, Empty, EntregaBadge, ErrorBox, fmtDate, fmtDateTime, Loading, Modal, useFetch } from "../../components/ui";
import AtividadeForm from "./AtividadeForm";

function Entregas({ atv, onClose }) {
  const { data, loading, reload } = useFetch(`atividades/${atv.id}/entregas`);
  const [ver, setVer] = useState(null);
  const [msg, setMsg] = useState(null);
  const aplicar = async () => {
    const r = await api(`atividades/${atv.id}/aplicar-sugeridas`, { method: "POST", body: {} });
    setMsg(`${r.atualizadas} notas preenchidas com o resultado dos testes.`); reload();
  };
  return (
    <Modal title={`Entregas — ${atv.titulo}`} onClose={onClose}>
      {msg && <div className="alert success">{msg}</div>}
      <div className="row between" style={{ marginBottom: 10 }}>
        <span className="muted small">Nota sugerida = proporção de testes aprovados × nota máxima. Atrasos aplicam 70% automaticamente.</span>
        <button className="btn outline" onClick={aplicar}><Wand2 size={14} /> Preencher notas vazias com a sugerida</button>
      </div>
      {loading ? <Loading /> : (
        <table>
          <thead><tr><th>Aluno</th><th>Situação</th><th>Enviado em</th><th>Testes</th><th>Sugerida</th><th /></tr></thead>
          <tbody>{data.map((e) => (
            <tr key={e.aluno_id}><td>{e.nome}</td><td><EntregaBadge situacao={e.situacao} /></td>
              <td>{e.entrega ? fmtDateTime(e.entrega.enviado_em) : "-"}</td>
              <td>{e.entrega?.resultado ? `${e.entrega.resultado.passed}/${e.entrega.resultado.total}` : "-"}</td>
              <td>{e.entrega?.nota_sugerida ?? "-"}</td>
              <td>{e.entrega && <button className="btn outline xs" onClick={() => setVer(e)}><Eye size={13} /> Código</button>}</td></tr>
          ))}</tbody>
        </table>
      )}
      {ver && <div style={{ marginTop: 14 }}><h4>Código de {ver.nome}</h4><CodeEditor value={ver.entrega.codigo} readOnly /></div>}
    </Modal>
  );
}

export default function TarefasTab({ comp }) {
  const { data, error, loading, reload } = useFetch(`competencias/${comp.id}/atividades`);
  const [params] = useSearchParams();
  const [form, setForm] = useState(params.get("tab") === "tarefas" && params.get("nova") ? {} : null);
  const [entregas, setEntregas] = useState(null);
  const encerrada = comp.status === "encerrada";
  const del = async (a) => {
    if (!confirm(`Remover a atividade "${a.titulo}" e todas as entregas/notas?`)) return;
    await api(`atividades/${a.id}`, { method: "DELETE" }); reload();
  };
  return (
    <div>
      <ErrorBox error={error} />
      <div className="row between" style={{ marginBottom: 14 }}>
        <span className="muted">{data?.length || 0} atividades</span>
        <button className="btn" disabled={encerrada} onClick={() => setForm({})}><Plus size={15} /> Nova atividade</button>
      </div>
      {loading ? <Loading /> : !data.length ? <Empty>Nenhuma atividade criada.</Empty> : (
        <table>
          <thead><tr><th>Atividade</th><th>Tipo</th><th>Entrega</th><th>Finalização</th><th>Vale</th><th>Entregas</th><th /></tr></thead>
          <tbody>{data.map((a) => (
            <tr key={a.id}>
              <td><strong>{a.titulo}</strong><div className="chips" style={{ marginTop: 4 }}>{a.topicos.map((t) => <span key={t} className="badge gray">{t}</span>)}</div></td>
              <td><span className="badge blue">{a.linguagem}</span> {a.tipo === "implementar_funcao" ? "Implementar função" : "Escrever testes"}</td>
              <td>{fmtDate(a.data_entrega)}</td><td>{fmtDate(a.data_finalizacao)}</td><td>{a.nota_maxima}</td>
              <td><button className="btn outline xs" onClick={() => setEntregas(a)}>{a.entregas_count} / {comp.total_alunos}</button></td>
              <td><div className="row">
                <button className="btn ghost xs" onClick={() => setForm(a)} title="Editar"><Edit size={15} /></button>
                <button className="btn ghost xs" onClick={() => del(a)} title="Remover"><Trash2 size={15} /></button></div></td>
            </tr>
          ))}</tbody>
        </table>
      )}
      {form && <AtividadeForm compId={comp.id} atividade={form.id ? form : null} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
      {entregas && <Entregas atv={entregas} onClose={() => { setEntregas(null); reload(); }} />}
    </div>
  );
}
