import { AlertTriangle, Lightbulb, Sparkles, ThumbsUp } from "lucide-react";
import { useState } from "react";
import { api } from "../../api";
import { Empty, ErrorBox, Loading, pct, RiskBadge, Spinner, Tabs, useFetch } from "../../components/ui";

function Status() {
  const { data, error, loading } = useFetch("aluno/status");
  if (loading) return <Loading />;
  if (!data?.length) return <Empty>Você ainda não está matriculado em disciplinas.</Empty>;
  return (
    <div className="stack">
      <ErrorBox error={error} />
      {data.map((s) => (
        <div key={s.competencia_id} className="card">
          <div className="row between"><h3 style={{ margin: 0 }}>{s.nome}</h3><RiskBadge nivel={s.nivel} rotulo={s.rotulo} prob={s.probabilidade_reprovacao} /></div>
          <div className="grid grid-3" style={{ marginTop: 14 }}>
            <div><div className="muted small">Probabilidade de reprovação</div>
              <div style={{ fontSize: 30, color: s.nivel === "risco" ? "var(--red)" : s.nivel === "atencao" ? "var(--orange)" : "var(--green)" }}>{pct(s.probabilidade_reprovacao)}</div>
              <div className="progress"><div style={{ width: pct(s.probabilidade_reprovacao), background: s.nivel === "risco" ? "var(--red)" : s.nivel === "atencao" ? "var(--orange)" : "var(--green)" }} /></div></div>
            <div><div className="muted small">Aproveitamento nas atividades</div><div style={{ fontSize: 30, color: "var(--blue)" }}>{pct(s.aproveitamento)}</div>
              <div className="small muted">{s.pontos} de {s.pontos_possiveis} pontos avaliados</div></div>
            <div><div className="muted small">Faltas</div><div style={{ fontSize: 30, color: s.frequencia.reprovado_por_falta ? "var(--red)" : "var(--blue)" }}>{s.frequencia.faltas}</div>
              <div className="small muted">limite {s.frequencia.limite_faltas} (25% de {s.frequencia.aulas_previstas} aulas)</div></div>
          </div>
          <h4 style={{ marginTop: 16 }}>Por que essa avaliação?</h4>
          <ul style={{ margin: 0 }}>{s.fatores.map((f, i) => <li key={i}>{f}</li>)}</ul>
        </div>
      ))}
      <p className="muted small">Estimativa calculada por uma rede neural (scikit-learn) com base em notas, entregas, atrasos, faltas e tempo até o fim da competência.</p>
    </div>
  );
}

function Dificuldades() {
  const { data, error, loading } = useFetch("aluno/dificuldades");
  const [dicas, setDicas] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const gerar = async () => {
    setBusy(true); setErr(null);
    try { setDicas((await api("aluno/dicas-ia", { method: "POST", body: {} })).dicas); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  if (loading) return <Loading />;
  return (
    <div className="stack">
      <ErrorBox error={error || err} />
      {data.mensagem && <div className="alert info">{data.mensagem}</div>}
      <div className="grid grid-2">
        <div className="card">
          <h3><AlertTriangle size={18} color="var(--orange)" /> Maiores dificuldades</h3>
          {!data.dificuldades.length && <Empty>Nenhuma dificuldade relevante detectada. 👏</Empty>}
          {data.dificuldades.map((d) => (
            <div key={d.topico} style={{ padding: "10px 0", borderBottom: "1px solid var(--border)" }}>
              <div className="row between"><strong style={{ textTransform: "capitalize" }}>{d.topico}</strong><span className="badge orange">{pct(d.probabilidade)} de chance de dificuldade</span></div>
              <div className="progress" style={{ margin: "8px 0" }}><div style={{ width: pct(d.probabilidade), background: "var(--orange)" }} /></div>
              <div className="small"><Lightbulb size={14} color="var(--blue)" /> {d.dica}</div>
            </div>
          ))}
        </div>
        <div className="stack">
          <div className="card">
            <h3>Erros mais frequentes nos testes</h3>
            {!data.erros_frequentes.length && <Empty>Sem erros registrados.</Empty>}
            {data.erros_frequentes.map((e) => (
              <div key={e.tipo} style={{ padding: "8px 0" }}><span className="badge red">{e.tipo} × {e.ocorrencias}</span><div className="small" style={{ marginTop: 4 }}>{e.dica}</div></div>
            ))}
          </div>
          <div className="card">
            <h3><ThumbsUp size={18} color="var(--green)" /> Pontos fortes</h3>
            {data.pontos_fortes.length ? <div className="chips">{data.pontos_fortes.map((t) => <span key={t} className="badge green">{t}</span>)}</div> : <p className="muted">Continue praticando para revelar seus pontos fortes.</p>}
          </div>
        </div>
      </div>
      <div className="card">
        <div className="row between"><h3 style={{ margin: 0 }}>Dicas personalizadas</h3>
          <button className="btn" onClick={gerar} disabled={busy}>{busy ? <Spinner /> : <Sparkles size={15} />} Gerar dicas com IA</button></div>
        {dicas && <ul>{dicas.map((d, i) => <li key={i} style={{ marginBottom: 6 }}>{d}</li>)}</ul>}
      </div>
    </div>
  );
}

export default function Desempenho() {
  const [tab, setTab] = useState("status");
  return (
    <div className="card">
      <h2>Meu desempenho</h2>
      <Tabs value={tab} onChange={setTab} tabs={[["status", "Como estou indo"], ["dificuldades", "Dificuldades e dicas"]]} />
      {tab === "status" ? <Status /> : <Dificuldades />}
    </div>
  );
}
