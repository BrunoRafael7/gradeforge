import { Bot, Send, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "../../api";
import { ErrorBox, Spinner, useFetch } from "../../components/ui";

const SUGESTOES = ["Qual a sala da minha disciplina de hoje?", "Qual a minha nota na última avaliação de Programação Orientada a Testes?",
  "Onde está o professor Bruno neste momento?", "Quantas faltas eu tenho?", "Quais atividades tenho para entregar?"];

export default function Chat() {
  const { data, setData } = useFetch("aluno/chat");
  const [texto, setTexto] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [data, busy]);

  const enviar = async (pergunta) => {
    if (!pergunta.trim() || busy) return;
    setTexto(""); setErr(null); setBusy(true);
    setData((d) => [...(d || []), { papel: "aluno", texto: pergunta }]);
    try {
      const r = await api("aluno/chat", { method: "POST", body: { pergunta } });
      setData((d) => [...d, { papel: "ia", texto: r.resposta }]);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const limpar = async () => { await api("aluno/chat", { method: "DELETE" }); setData([]); };

  return (
    <div className="card">
      <div className="row between">
        <h2 className="row" style={{ margin: 0 }}><Bot color="var(--blue)" /> Assistente acadêmico</h2>
        <button className="btn ghost" onClick={limpar}><Trash2 size={15} /> Limpar conversa</button>
      </div>
      <p className="muted small">Pergunte sobre suas disciplinas, salas, notas, faltas, prazos e professores. Perguntas fora do contexto da universidade não são respondidas.</p>
      <div className="chat">
        <div className="chat-msgs">
          {!data?.length && (
            <div className="chips" style={{ margin: "auto", justifyContent: "center", maxWidth: 640 }}>
              {SUGESTOES.map((s) => <button key={s} className="chip" onClick={() => enviar(s)}>{s}</button>)}
            </div>
          )}
          {data?.map((m, i) => <div key={i} className={`bubble ${m.papel === "aluno" ? "me" : "ia"}`}>{m.texto}</div>)}
          {busy && <div className="bubble ia"><Spinner /> pensando...</div>}
          <div ref={end} />
        </div>
        <ErrorBox error={err} />
        <form className="chat-input" onSubmit={(e) => { e.preventDefault(); enviar(texto); }}>
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Digite sua pergunta..." maxLength={1000} />
          <button className="btn lg" disabled={busy || !texto.trim()}><Send size={16} /> Enviar</button>
        </form>
      </div>
    </div>
  );
}
