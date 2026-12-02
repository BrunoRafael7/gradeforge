import { Bot, ClipboardList, Megaphone, PlusCircle, ScanFace, TrendingUp } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import Calendar from "../components/Calendar";
import { Avatar, Empty, ErrorBox, fmtDate, Loading, RiskBadge, useFetch } from "../components/ui";

function saudacao() {
  const h = new Date().getHours();
  return h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
}

/** Painel inicial (professor e aluno) inspirado no layout de referência. */
export default function Dashboard() {
  const { user } = useAuth();
  const nav = useNavigate();
  const { data: d, error, loading } = useFetch("dashboard");
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const prof = user.role !== "aluno";
  const acoes = prof
    ? [["Fazer chamada", ScanFace, "/turmas?acao=chamada"], ["Nova atividade", PlusCircle, "/turmas?acao=atividade"], ["Enviar mensagem", Megaphone, "/turmas?acao=mensagens"]]
    : [["Atividades a entregar", ClipboardList, "/atividades"], ["Perguntar à IA", Bot, "/assistente"], ["Meu desempenho", TrendingUp, "/desempenho"]];

  return (
    <div className="stack">
      <div className="grid grid-dash">
        <div className="card center greeting">
          <h2>{saudacao()}, {d.nome.split(" ")[0]}!</h2>
          <Avatar src={d.foto} name={d.nome} />
          <div className="agenda">
            <strong>Sua agenda de hoje:</strong>
            {!d.agenda_hoje.length && <p className="muted">Nenhuma aula hoje.</p>}
            {d.agenda_hoje.map((a) => (
              <div key={a.competencia_id} className="agenda-row">
                <span>{a.nome}</span>
                <span>{a.inicio} - {a.fim}</span>
                <div className="row">
                  <span className="badge blue">{a.sala}</span>
                  {prof && <button className="btn xs" onClick={() => nav(`/turmas/${a.competencia_id}?tab=chamada`)}>Chamada</button>}
                  <button className="btn outline xs" onClick={() => nav(prof ? `/turmas/${a.competencia_id}` : `/disciplinas/${a.competencia_id}`)}>Abrir</button>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="stack">
          {acoes.map(([label, Icon, to]) => (
            <div key={label} className="card action-card" onClick={() => nav(to)}><Icon size={28} /> {label}</div>
          ))}
        </div>
      </div>
      <div className="grid grid-bottom">
        <Calendar />
        <div className="card">
          {prof ? (<>
            <h3>Mensagens recentes</h3>
            {!d.mensagens_recentes.length && <Empty>Nenhuma mensagem publicada.</Empty>}
            {d.mensagens_recentes.map((m) => (
              <div key={m.id} className="agenda-row" style={{ gridTemplateColumns: "1fr auto" }}>
                <span><strong>{m.competencia}:</strong> {m.texto}</span>
                <button className="btn xs" onClick={() => nav(`/turmas/${m.competencia_id}?tab=mensagens`)}>{m.respostas} respostas</button>
              </div>
            ))}
          </>) : (<>
            <h3>Atividades a entregar</h3>
            {!d.atividades_pendentes.length && <Empty>Tudo em dia! 🎉</Empty>}
            {d.atividades_pendentes.slice(0, 5).map((a) => (
              <div key={a.id} className="agenda-row" style={{ gridTemplateColumns: "1fr auto auto" }}>
                <span><strong>{a.titulo}</strong><br /><span className="muted small">{a.competencia}</span></span>
                <span className={`badge ${a.atrasada ? "orange" : "blue"}`}>{a.atrasada ? `Atrasada · até ${fmtDate(a.data_finalizacao)}` : `até ${fmtDate(a.data_entrega)}`}</span>
                <button className="btn xs" onClick={() => nav(`/atividades/${a.id}`)}>Entregar</button>
              </div>
            ))}
            {!!d.status_competencias.length && <h3 style={{ marginTop: 18 }}>Como estou indo</h3>}
            {d.status_competencias.map((s) => (
              <div key={s.competencia_id} className="row between" style={{ padding: "6px 0" }}>
                <span>{s.nome}</span><RiskBadge nivel={s.nivel} rotulo={s.rotulo} prob={s.probabilidade_reprovacao} />
              </div>
            ))}
          </>)}
        </div>
        <div className="card">
          <h3>Indicadores</h3>
          {prof ? (<>
            <div className="insight"><span>Turmas em<br />andamento</span><strong>{d.competencias_ativas}</strong></div>
            <div className="insight"><span>Entregas<br />sem nota</span><strong>{d.entregas_sem_nota}</strong></div>
            <div className="insight"><span>Chamadas<br />nesta semana</span><strong>{d.chamadas_semana}</strong></div>
          </>) : (<>
            <div className="insight"><span>Disciplinas<br />em andamento</span><strong>{d.competencias_ativas}</strong></div>
            <div className="insight"><span>Atividades<br />pendentes</span><strong>{d.atividades_pendentes.length}</strong></div>
            <div className="insight"><span>Entregas<br />realizadas</span><strong>{d.entregas_total}</strong></div>
          </>)}
        </div>
      </div>
    </div>
  );
}
