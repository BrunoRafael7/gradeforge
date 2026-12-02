import { BookOpen } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Empty, fmtDate, Loading, StatusBadge, useFetch } from "../../components/ui";

export default function Disciplinas() {
  const [status, setStatus] = useState("em_andamento");
  const { data, loading } = useFetch(`competencias?status=${status}`, [status]);
  const nav = useNavigate();
  return (
    <div className="stack">
      <div className="card row between">
        <h2 style={{ margin: 0 }}>Minhas disciplinas</h2>
        <div className="chips">{[["em_andamento", "Em andamento"], ["encerrada", "Encerradas"], ["todas", "Todas"]].map(([k, l]) =>
          <button key={k} className={`chip ${status === k ? "active" : ""}`} onClick={() => setStatus(k)}>{l}</button>)}</div>
      </div>
      {loading ? <Loading /> : !data.length ? <Empty>Nenhuma disciplina.</Empty> : (
        <div className="grid grid-3">{data.map((c) => (
          <div key={c.id} className="card" style={{ cursor: "pointer" }} onClick={() => nav(`/disciplinas/${c.id}`)}>
            <div className="row between"><BookOpen color="var(--blue)" /><StatusBadge status={c.status} /></div>
            <h3 style={{ marginTop: 12 }}>{c.nome}</h3>
            <p className="muted small">{c.resumo}</p>
            <div className="small">{c.horario_texto}</div>
            <div className="small muted" style={{ marginTop: 6 }}>{fmtDate(c.data_inicio)} – {fmtDate(c.data_fim)} · {c.professores_info.map((p) => p.nome).join(", ")}</div>
          </div>
        ))}</div>
      )}
    </div>
  );
}
