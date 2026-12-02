import { ArrowLeft, ClipboardList, MessagesSquare, ScanFace, Table, Users } from "lucide-react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import Messages from "../../components/Messages";
import { ErrorBox, fmtDate, Loading, StatusBadge, Tabs, useFetch } from "../../components/ui";
import AlunosTab from "./AlunosTab";
import ChamadaTab from "./ChamadaTab";
import NotasTab from "./NotasTab";
import TarefasTab from "./TarefasTab";

export default function Turma() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") || "tarefas";
  const nav = useNavigate();
  const { data: c, error, loading } = useFetch(`competencias/${id}`);
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  return (
    <div className="stack">
      <div className="card">
        <button className="btn ghost" onClick={() => nav(-1)} style={{ paddingLeft: 0 }}><ArrowLeft size={16} /> Voltar</button>
        <div className="row between">
          <h2 style={{ margin: "6px 0" }}>{c.nome}</h2><StatusBadge status={c.status} />
        </div>
        <p className="muted" style={{ margin: "4px 0 8px" }}>{c.resumo}</p>
        <div className="row small muted" style={{ gap: 18 }}>
          <span>{c.horario_texto}</span>
          <span>{fmtDate(c.data_inicio)} a {fmtDate(c.data_fim)}</span>
          <span>{c.carga_horaria_semanal}h semanais</span>
          <span>{c.total_alunos} alunos</span>
          <span>Professores: {c.professores_info.map((p) => p.nome).join(", ")}</span>
        </div>
      </div>
      <div className="card">
        <Tabs value={tab} onChange={(t) => setParams({ tab: t })} tabs={[
          ["tarefas", "Tarefas", ClipboardList], ["mensagens", "Mensagens", MessagesSquare], ["notas", "Notas", Table],
          ["chamada", "Chamada", ScanFace], ["alunos", "Alunos e risco", Users]]} />
        {tab === "tarefas" && <TarefasTab comp={c} />}
        {tab === "mensagens" && <Messages compId={id} />}
        {tab === "notas" && <NotasTab compId={id} />}
        {tab === "chamada" && <ChamadaTab comp={c} />}
        {tab === "alunos" && <AlunosTab compId={id} />}
      </div>
    </div>
  );
}
