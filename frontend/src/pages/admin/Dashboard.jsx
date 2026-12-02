import { BookOpen, BrainCircuit, GraduationCap, UserPlus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../api";
import { ErrorBox, Loading, Spinner, useFetch } from "../../components/ui";

export default function AdminDashboard() {
  const { data: s, error, loading } = useFetch("admin/stats");
  const { data: ia } = useFetch("ia/status");
  const nav = useNavigate();
  const [ml, setMl] = useState(null);
  const [busy, setBusy] = useState(false);
  const retreinar = async () => { setBusy(true); try { setMl(await api("admin/ml/retreinar", { method: "POST", body: {} })); } finally { setBusy(false); } };
  if (loading) return <Loading />;
  return (
    <div className="stack">
      <ErrorBox error={error} />
      <div className="grid grid-dash">
        <div className="card">
          <h2>Painel do administrador</h2>
          <div className="grid grid-3">
            {[["Alunos matriculados", s.alunos], ["Professores", s.professores], ["Competências", s.competencias],
              ["Em andamento", s.em_andamento], ["Atividades", s.atividades], ["Sem foto facial", s.sem_rosto]].map(([l, v]) => (
              <div key={l} className="insight" style={{ flexDirection: "column", alignItems: "flex-start" }}><span className="muted">{l}</span><strong>{v}</strong></div>
            ))}
          </div>
          {s.sem_rosto > 0 && <div className="alert warn">{s.sem_rosto} usuário(s) ainda sem foto para reconhecimento facial.</div>}
        </div>
        <div className="stack">
          <div className="card action-card" onClick={() => nav("/competencias?nova=1")}><BookOpen size={28} /> Criar competência</div>
          <div className="card action-card" onClick={() => nav("/alunos?novo=1")}><GraduationCap size={28} /> Matricular aluno</div>
          <div className="card action-card" onClick={() => nav("/professores?novo=1")}><UserPlus size={28} /> Cadastrar professor</div>
        </div>
      </div>
      <div className="grid grid-2">
        <div className="card">
          <h3>IA (Ollama)</h3>
          {!ia ? <Spinner /> : <p>Servidor: <span className={`badge ${ia.online ? "green" : "red"}`}>{ia.online ? "online" : "offline"}</span>{" "}
            Modelo <code>{ia.modelo}</code>: <span className={`badge ${ia.modelo_pronto ? "green" : "orange"}`}>{ia.modelo_pronto ? "pronto" : "baixando / indisponível"}</span></p>}
        </div>
        <div className="card">
          <div className="row between"><h3 style={{ margin: 0 }}>Modelos de aprendizagem</h3>
            <button className="btn outline" onClick={retreinar} disabled={busy}>{busy ? <Spinner /> : <BrainCircuit size={15} />} Retreinar</button></div>
          <p className="muted small">Risco de reprovação (rede neural MLP) e dificuldades por tópico (regressão logística). O retreino usa as competências encerradas como dados reais.</p>
          {ml && <pre className="small">{JSON.stringify(ml, null, 2)}</pre>}
        </div>
      </div>
    </div>
  );
}
