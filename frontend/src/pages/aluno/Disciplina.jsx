import { ArrowLeft, ClipboardList, MessagesSquare, UserCheck } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Messages from "../../components/Messages";
import { Empty, EntregaBadge, ErrorBox, fmtDate, Loading, pct, StatusBadge, Tabs, useFetch } from "../../components/ui";

const SIT = { cursando: ["blue", "Cursando"], aprovado: ["green", "Aprovado"], reprovado_por_nota: ["red", "Reprovado por nota"], reprovado_por_falta: ["red", "Reprovado por falta"] };

export default function Disciplina() {
  const { id } = useParams();
  const nav = useNavigate();
  const [tab, setTab] = useState("atividades");
  const { data: c, error, loading } = useFetch(`competencias/${id}`);
  const { data: atvs } = useFetch(`competencias/${id}/atividades`);
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const f = c.minha_frequencia;
  const [cor, txt] = SIT[c.minha_situacao] || ["gray", c.minha_situacao];
  return (
    <div className="stack">
      <div className="card">
        <button className="btn ghost" style={{ paddingLeft: 0 }} onClick={() => nav(-1)}><ArrowLeft size={16} /> Voltar</button>
        <div className="row between"><h2 style={{ margin: "6px 0" }}>{c.nome}</h2><div className="row"><StatusBadge status={c.status} /><span className={`badge ${cor}`}>{txt}</span></div></div>
        <p className="muted">{c.resumo}</p>
        <div className="row small muted" style={{ gap: 18 }}>
          <span>{c.horario_texto}</span><span>{fmtDate(c.data_inicio)} a {fmtDate(c.data_fim)}</span>
          <span>Professores: {c.professores_info.map((p) => p.nome).join(", ")}</span>
        </div>
      </div>
      <div className="card">
        <Tabs value={tab} onChange={setTab} tabs={[["atividades", "Atividades", ClipboardList], ["mensagens", "Mensagens", MessagesSquare], ["frequencia", "Frequência", UserCheck]]} />
        {tab === "atividades" && (!atvs ? <Loading /> : !atvs.length ? <Empty>Nenhuma atividade.</Empty> : (
          <table>
            <thead><tr><th>Atividade</th><th>Entrega</th><th>Finalização</th><th>Vale</th><th>Situação</th><th>Nota</th><th /></tr></thead>
            <tbody>{atvs.map((a) => (
              <tr key={a.id}><td>{a.titulo}</td><td>{fmtDate(a.data_entrega)}</td><td>{fmtDate(a.data_finalizacao)}</td><td>{a.nota_maxima}</td>
                <td>{a.minha_entrega ? <EntregaBadge situacao={a.minha_entrega.enviado_em.slice(0, 10) <= a.data_entrega ? "no_prazo" : "atrasada"} /> : <span className="badge gray">Pendente</span>}</td>
                <td>{a.minha_nota ?? "-"}</td>
                <td><button className="btn xs" onClick={() => nav(`/atividades/${a.id}`)}>Abrir</button></td></tr>
            ))}</tbody>
          </table>
        ))}
        {tab === "mensagens" && <Messages compId={id} />}
        {tab === "frequencia" && (
          <div className="grid grid-3">
            <div className="card center"><div className="muted">Presenças</div><div style={{ fontSize: 36, color: "var(--blue)" }}>{f.presencas}</div></div>
            <div className="card center"><div className="muted">Faltas</div><div style={{ fontSize: 36, color: f.reprovado_por_falta ? "var(--red)" : "var(--blue)" }}>{f.faltas}</div>
              <div className="small muted">limite: {f.limite_faltas} faltas (25% de {f.aulas_previstas} aulas)</div></div>
            <div className="card center"><div className="muted">Faltas sobre o total previsto</div><div style={{ fontSize: 36, color: "var(--blue)" }}>{pct(f.percentual_faltas)}</div>
              <div className="progress" style={{ marginTop: 8 }}><div style={{ width: `${Math.min(100, (f.percentual_faltas / 0.25) * 100)}%`, background: f.reprovado_por_falta ? "var(--red)" : "var(--blue)" }} /></div></div>
          </div>
        )}
      </div>
    </div>
  );
}
