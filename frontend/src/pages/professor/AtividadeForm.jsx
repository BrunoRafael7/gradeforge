import { CheckCircle2, Plus, Sparkles, Trash2, Wand2 } from "lucide-react";
import { useState } from "react";
import { api } from "../../api";
import { CodeEditor, Modal, Spinner, TestResults } from "../../components/ui";

const hoje = (d = 0) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
const VAZIA = {
  titulo: "", descricao: "", linguagem: "python", tipo: "implementar_funcao", codigo_base: "", solucao_referencia: "",
  testes: [], mutantes: [], topicos: [], nota_maxima: 10, data_entrega: hoje(7), data_finalizacao: hoje(10),
};

/** Criação/edição de atividade com assistente de IA (Ollama / Gemma 4 12B). */
export default function AtividadeForm({ compId, atividade, onClose, onSaved }) {
  const [f, setF] = useState(atividade ? { ...VAZIA, ...atividade } : VAZIA);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [validacao, setValidacao] = useState(null);
  const [sugestoes, setSugestoes] = useState([]);
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v?.target ? v.target.value : v }));

  const run = async (label, fn) => {
    setBusy(label); setError(null);
    try { await fn(); } catch (e) { setError(e.message); }
    setBusy(null);
  };
  const gerarAtividade = () => run("atividade", async () => {
    const r = await api("ia/gerar-atividade", { method: "POST", body: { descricao: f.descricao, linguagem: f.linguagem, tipo: f.tipo } });
    setF((p) => ({ ...p, titulo: r.titulo || p.titulo, descricao: r.enunciado || p.descricao, codigo_base: r.codigo_base,
      solucao_referencia: r.solucao_referencia, testes: r.testes, mutantes: r.mutantes, topicos: r.topicos }));
  });
  const gerarTestes = () => run("testes", async () => {
    const r = await api("ia/gerar-testes", { method: "POST", body: f });
    setF((p) => ({ ...p, testes: [...p.testes, ...r.testes] }));
  });
  const melhorar = () => run("enunciado", async () => {
    const r = await api("ia/melhorar-enunciado", { method: "POST", body: f });
    setF((p) => ({ ...p, descricao: r.enunciado || p.descricao })); setSugestoes(r.sugestoes);
  });
  const validar = () => run("validar", async () => setValidacao(await api("ia/validar", { method: "POST", body: f })));
  const salvar = () => run("salvar", async () => {
    const body = { ...f, nota_maxima: Number(f.nota_maxima) };
    const saved = atividade
      ? await api(`atividades/${atividade.id}`, { method: "PUT", body })
      : await api(`competencias/${compId}/atividades`, { method: "POST", body });
    onSaved(saved);
  });
  const setTeste = (i, k, v) => setF((p) => ({ ...p, testes: p.testes.map((t, j) => (j === i ? { ...t, [k]: v } : t)) }));
  const IA = ({ label, onClick, icon: Icon, id }) => (
    <button type="button" className="btn outline" onClick={onClick} disabled={!!busy || !f.descricao.trim()}>
      {busy === id ? <Spinner /> : <Icon size={15} />} {label}</button>
  );

  return (
    <Modal title={atividade ? "Editar atividade" : "Nova atividade"} onClose={onClose}>
      {error && <div className="alert error">{error}</div>}
      <div className="alert info">
        As atividades são sempre práticas: o aluno recebe parte do código e <b>implementa uma função</b> que o completa, ou recebe uma função pronta e <b>escreve testes</b> para ela.
      </div>
      <div className="form-grid">
        <label className="field">Título<input value={f.titulo} onChange={set("titulo")} /></label>
        <div className="row" style={{ alignItems: "flex-end" }}>
          <label className="field" style={{ flex: 1 }}>Linguagem
            <select value={f.linguagem} onChange={set("linguagem")}><option value="python">Python</option><option value="javascript">JavaScript</option></select></label>
          <label className="field" style={{ flex: 1.4 }}>Tipo
            <select value={f.tipo} onChange={set("tipo")}><option value="implementar_funcao">Implementar função</option><option value="escrever_testes">Escrever testes</option></select></label>
        </div>
        <label className="field full">Descrição do que deve ser feito
          <textarea rows={6} value={f.descricao} onChange={set("descricao")} placeholder="Ex.: O aluno deve implementar a função media(lista) que devolve a média; lista vazia retorna 0..." /></label>
        <div className="full row">
          <IA id="atividade" label="Elaborar atividade completa com IA" icon={Sparkles} onClick={gerarAtividade} />
          <IA id="enunciado" label="Melhorar enunciado" icon={Wand2} onClick={melhorar} />
          <IA id="testes" label="Gerar casos de teste" icon={Plus} onClick={gerarTestes} />
          {busy && ["atividade", "enunciado", "testes"].includes(busy) && <span className="muted small">A IA está trabalhando (pode levar alguns instantes)...</span>}
        </div>
        {!!sugestoes.length && <div className="full alert info"><b>Sugestões da IA:</b><ul>{sugestoes.map((s, i) => <li key={i}>{s}</li>)}</ul></div>}
        <div className="field full">Código entregue ao aluno (parte pronta)
          <CodeEditor value={f.codigo_base} onChange={set("codigo_base")} minHeight={180} /></div>
        <div className="field full">Solução de referência (oculta para o aluno){f.tipo === "escrever_testes" && " — obrigatória"}
          <CodeEditor value={f.solucao_referencia} onChange={set("solucao_referencia")} minHeight={140} /></div>
        <div className="full">
          <div className="row between"><strong>{f.tipo === "implementar_funcao" ? "Testes da atividade" : "Testes de gabarito (do professor)"}</strong>
            <button type="button" className="btn outline xs" onClick={() => set("testes")([...f.testes, { nome: `Teste ${f.testes.length + 1}`, codigo: "" }])}><Plus size={13} /> Adicionar teste</button></div>
          <p className="muted small">{f.linguagem === "python" ? "Use assert, ex.: assert soma(2, 3) == 5" : "Use o módulo assert, ex.: assert.strictEqual(soma(2, 3), 5)"}</p>
          {f.testes.map((t, i) => (
            <div key={i} className="row" style={{ alignItems: "flex-start", marginBottom: 8 }}>
              <input style={{ width: 200 }} value={t.nome} onChange={(e) => setTeste(i, "nome", e.target.value)} />
              <textarea className="code" style={{ flex: 1, minHeight: 44 }} rows={2} value={t.codigo} onChange={(e) => setTeste(i, "codigo", e.target.value)} />
              <button type="button" className="btn ghost" onClick={() => set("testes")(f.testes.filter((_, j) => j !== i))}><Trash2 size={15} /></button>
            </div>
          ))}
        </div>
        {f.tipo === "escrever_testes" && (
          <div className="full">
            <div className="row between"><strong>Versões com defeito (mutantes) que os testes do aluno devem detectar</strong>
              <button type="button" className="btn outline xs" onClick={() => set("mutantes")([...f.mutantes, f.solucao_referencia])}><Plus size={13} /> Adicionar</button></div>
            {f.mutantes.map((m, i) => (
              <div key={i} className="row" style={{ alignItems: "flex-start", marginTop: 8 }}>
                <textarea className="code" style={{ flex: 1, minHeight: 90 }} value={m} onChange={(e) => set("mutantes")(f.mutantes.map((x, j) => (j === i ? e.target.value : x)))} />
                <button type="button" className="btn ghost" onClick={() => set("mutantes")(f.mutantes.filter((_, j) => j !== i))}><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
        )}
        <label className="field">Tópicos (separados por vírgula)
          <input value={f.topicos.join(", ")} onChange={(e) => set("topicos")(e.target.value.split(",").map((s) => s.trim()).filter(Boolean))} placeholder="laços, listas" /></label>
        <label className="field">Nota máxima (quanto vale)<input type="number" min="0.5" max="100" step="0.5" value={f.nota_maxima} onChange={set("nota_maxima")} /></label>
        <label className="field">Data de entrega (nota integral)<input type="date" value={f.data_entrega} onChange={set("data_entrega")} /></label>
        <label className="field">Data de finalização (entregas valem 70%)<input type="date" value={f.data_finalizacao} onChange={set("data_finalizacao")} /></label>
      </div>
      {validacao && <div style={{ marginTop: 14 }}><TestResults result={validacao} /></div>}
      <div className="row" style={{ justifyContent: "flex-end", marginTop: 18 }}>
        <button className="btn outline" onClick={validar} disabled={!!busy || !f.solucao_referencia}>
          {busy === "validar" ? <Spinner /> : <CheckCircle2 size={15} />} Validar testes com a solução</button>
        <button className="btn" onClick={salvar} disabled={!!busy}>{busy === "salvar" ? "Salvando..." : "Salvar atividade"}</button>
      </div>
    </Modal>
  );
}
