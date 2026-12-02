import { MessageCircle, Reply, Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { Avatar, Empty, ErrorBox, fmtDateTime, Loading, useFetch } from "./ui";

/** Timeline de mensagens da turma. Professor publica; alunos respondem (respostas recolhidas). */
export default function Messages({ compId }) {
  const { user } = useAuth();
  const { data, error, loading, setData } = useFetch(`competencias/${compId}/mensagens`);
  const [texto, setTexto] = useState("");
  const [abertos, setAbertos] = useState({});
  const [resp, setResp] = useState({});
  const [replyOpen, setReplyOpen] = useState({});
  const [err, setErr] = useState(null);
  const staff = user.role !== "aluno";

  const post = async (body) => {
    try { setErr(null); setData(await api(`competencias/${compId}/mensagens`, { method: "POST", body })); return true; }
    catch (e) { setErr(e.message); return false; }
  };
  const del = async (id) => {
    if (!confirm("Remover esta mensagem?")) return;
    await api(`mensagens/${id}`, { method: "DELETE" });
    setData(await api(`competencias/${compId}/mensagens`));
  };
  if (loading) return <Loading />;
  return (
    <div className="stack">
      <ErrorBox error={error || err} />
      {staff && (
        <div className="card">
          <h3>Nova mensagem para a turma</h3>
          <textarea rows={3} style={{ width: "100%" }} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escreva um aviso para todos os alunos..." />
          <div className="row" style={{ justifyContent: "flex-end", marginTop: 8 }}>
            <button className="btn" disabled={!texto.trim()} onClick={async () => (await post({ texto })) && setTexto("")}><Send size={14} /> Publicar</button>
          </div>
        </div>
      )}
      <div className="timeline">
        {!data?.length && <Empty>Nenhuma mensagem ainda.</Empty>}
        {data?.map((m) => (
          <div key={m.id} className="post">
            <div className="post-head">
              <Avatar src={m.autor.foto} name={m.autor.nome} size="sm" />
              <strong>{m.autor.nome}</strong>
              <span className="badge blue">{m.autor.role === "aluno" ? "Aluno" : "Professor"}</span>
              <span className="muted small">{fmtDateTime(m.criado_em)}</span>
              <div style={{ flex: 1 }} />
              {staff && <button className="btn ghost xs" onClick={() => del(m.id)}><Trash2 size={14} /></button>}
            </div>
            <div className="post-body">{m.texto}</div>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn outline xs" onClick={() => setAbertos({ ...abertos, [m.id]: !abertos[m.id] })}>
                <MessageCircle size={14} /> {m.respostas.length} {m.respostas.length === 1 ? "resposta" : "respostas"}
              </button>
              <button className="btn outline xs" onClick={() => { setReplyOpen({ ...replyOpen, [m.id]: !replyOpen[m.id] }); setAbertos({ ...abertos, [m.id]: true }); }}>
                <Reply size={14} /> Responder
              </button>
            </div>
            {abertos[m.id] && (
              <div className="replies">
                {m.respostas.map((r) => (
                  <div key={r.id} className="reply">
                    <div className="post-head" style={{ marginBottom: 4 }}>
                      <Avatar src={r.autor.foto} name={r.autor.nome} size="xs" /><strong>{r.autor.nome}</strong>
                      <span className="muted small">{fmtDateTime(r.criado_em)}</span>
                      {(staff || r.autor.id === user.id) && <button className="btn ghost xs" onClick={() => del(r.id)}><Trash2 size={12} /></button>}
                    </div>
                    <div className="post-body">{r.texto}</div>
                  </div>
                ))}
                {replyOpen[m.id] && (
                  <div className="row">
                    <input style={{ flex: 1 }} value={resp[m.id] || ""} placeholder="Escreva sua resposta..."
                      onChange={(e) => setResp({ ...resp, [m.id]: e.target.value })} />
                    <button className="btn" disabled={!resp[m.id]?.trim()}
                      onClick={async () => (await post({ texto: resp[m.id], parent_id: m.id })) && setResp({ ...resp, [m.id]: "" })}>
                      <Send size={14} /> Enviar</button>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
