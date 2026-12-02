import { ArrowLeft, FlaskConical, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../../api";
import { CodeEditor, ErrorBox, fmtDate, fmtDateTime, Loading, Spinner, TestResults, useFetch } from "../../components/ui";

export default function Atividade() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data: a, error, loading, reload } = useFetch(`atividades/${id}`);
  const [codigo, setCodigo] = useState("");
  const [resultado, setResultado] = useState(null);
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);
  const [msg, setMsg] = useState(null);
  useEffect(() => { if (a) setCodigo(a.minha_entrega?.codigo ?? a.codigo_base ?? ""); }, [a]);
  if (loading) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  const encerrada = a.fator_hoje === 0;

  const executar = async (acao) => {
    setBusy(acao); setErr(null); setMsg(null);
    try {
      if (acao === "testar") setResultado(await api(`atividades/${id}/testar`, { method: "POST", body: { codigo } }));
      else {
        if (a.fator_hoje < 1 && !confirm("O prazo de entrega passou: esta entrega valerá 70% da nota. Continuar?")) { setBusy(null); return; }
        const r = await api(`atividades/${id}/entregar`, { method: "POST", body: { codigo } });
        setResultado(r.entrega.resultado);
        setMsg(r.situacao === "atrasada" ? "Entrega registrada com atraso (vale 70%)." : "Entrega registrada no prazo!");
        reload();
      }
    } catch (e) { setErr(e.message); }
    setBusy(null);
  };

  return (
    <div className="stack">
      <div className="card">
        <button className="btn ghost" style={{ paddingLeft: 0 }} onClick={() => nav(-1)}><ArrowLeft size={16} /> Voltar</button>
        <div className="row between"><h2 style={{ margin: "6px 0" }}>{a.titulo}</h2>
          <div className="row"><span className="badge blue">{a.linguagem}</span>
            <span className="badge gray">{a.tipo === "implementar_funcao" ? "Implementar função" : "Escrever testes"}</span></div></div>
        <div className="muted small">{a.competencia_nome} · vale {a.nota_maxima} pontos · entrega até {fmtDate(a.data_entrega)} (100%) · finalização {fmtDate(a.data_finalizacao)} (70%)</div>
        <div className="md" style={{ marginTop: 14 }}>{a.descricao}</div>
        {a.tipo === "implementar_funcao" && !!a.testes_info.length && (
          <div className="small muted" style={{ marginTop: 10 }}>Sua solução será verificada por {a.testes_info.length} testes: {a.testes_info.join(" · ")}</div>)}
        {a.tipo === "escrever_testes" && (
          <div className="alert info" style={{ marginTop: 12 }}>Escreva seus testes ({a.linguagem === "python" ? "assert ..." : "assert.strictEqual(...)"}) no editor.
            Eles devem passar na função correta e detectar {a.quantidade_mutantes} versão(ões) com defeito.</div>)}
      </div>
      <div className="grid grid-2">
        <div className="card">
          <div className="card-title"><h3>Seu código</h3>
            {a.minha_entrega && <span className="small muted">Última entrega: {fmtDateTime(a.minha_entrega.enviado_em)} ({a.minha_entrega.tentativas}ª tentativa)</span>}</div>
          <CodeEditor value={codigo} onChange={setCodigo} readOnly={encerrada} minHeight={380} />
          <div className="row" style={{ marginTop: 12, justifyContent: "flex-end" }}>
            <button className="btn outline" onClick={() => executar("testar")} disabled={!!busy || encerrada}>{busy === "testar" ? <Spinner /> : <FlaskConical size={15} />} Rodar testes</button>
            <button className="btn" onClick={() => executar("entregar")} disabled={!!busy || encerrada}>{busy === "entregar" ? <Spinner /> : <Send size={15} />} Entregar</button>
          </div>
        </div>
        <div className="card">
          <h3>Resultado</h3>
          <ErrorBox error={err} />
          {msg && <div className="alert success">{msg}</div>}
          {encerrada && <div className="alert warn">Prazo de finalização encerrado. Não é mais possível entregar.</div>}
          {a.minha_nota != null && <div className="alert info">Sua nota: <b>{a.minha_nota}</b> de {a.nota_maxima}</div>}
          {resultado ? <TestResults result={resultado} /> : a.minha_entrega ? <TestResults result={a.minha_entrega.resultado} /> :
            <p className="muted">Rode os testes para ver o resultado antes de entregar. Você pode entregar mais de uma vez até a data de finalização (a última entrega vale).</p>}
        </div>
      </div>
    </div>
  );
}
