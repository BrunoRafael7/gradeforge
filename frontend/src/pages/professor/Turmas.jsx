import { BookOpen, Users } from "lucide-react";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Empty, ErrorBox, fmtDate, Loading, StatusBadge, useFetch } from "../../components/ui";

const FILTROS = [["em_andamento", "Em andamento"], ["encerrada", "Encerradas"], ["nao_iniciada", "Não iniciadas"], ["todas", "Todas"]];

export default function Turmas() {
  const [status, setStatus] = useState("em_andamento");
  const [params] = useSearchParams();
  const acao = params.get("acao");
  const nav = useNavigate();
  const { data, error, loading } = useFetch(`competencias?status=${status}`, [status]);
  const tab = { chamada: "chamada", atividade: "tarefas", mensagens: "mensagens" }[acao];
  return (
    <div className="stack">
      <div className="card">
        <div className="row between">
          <h2 style={{ margin: 0 }}>Minhas turmas</h2>
          <div className="chips">{FILTROS.map(([k, l]) => <button key={k} className={`chip ${status === k ? "active" : ""}`} onClick={() => setStatus(k)}>{l}</button>)}</div>
        </div>
        {acao && <div className="alert info" style={{ marginTop: 14, marginBottom: 0 }}>Escolha a turma para continuar.</div>}
      </div>
      <ErrorBox error={error} />
      {loading ? <Loading /> : !data.length ? <Empty>Nenhuma turma nesta situação.</Empty> : (
        <div className="grid grid-3">
          {data.map((c) => (
            <div key={c.id} className="card" style={{ cursor: "pointer" }} onClick={() => nav(`/turmas/${c.id}${tab ? `?tab=${tab}${acao === "atividade" ? "&nova=1" : ""}` : ""}`)}>
              <div className="row between"><BookOpen color="var(--blue)" /><StatusBadge status={c.status} /></div>
              <h3 style={{ marginTop: 12 }}>{c.nome}</h3>
              <p className="muted small">{c.resumo.slice(0, 140)}{c.resumo.length > 140 && "…"}</p>
              <div className="small">{c.horario_texto}</div>
              <div className="row between small muted" style={{ marginTop: 10 }}>
                <span>{fmtDate(c.data_inicio)} – {fmtDate(c.data_fim)}</span>
                <span className="row"><Users size={14} /> {c.total_alunos}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
