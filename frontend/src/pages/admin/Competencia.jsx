import { ArrowLeft, Download, FileUp, Trash2, UserMinus, UserPlus } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, download } from "../../api";
import { Avatar, ErrorBox, Loading, StatusBadge, Tabs, useFetch } from "../../components/ui";
import CompForm from "./CompForm";

function Importar({ compId, onDone }) {
  const { data: ex } = useFetch("admin/importar/exemplo?visualizar=1");
  const [fmt, setFmt] = useState("json");
  const [file, setFile] = useState(null);
  const [rel, setRel] = useState(null);
  const [err, setErr] = useState(null);
  const enviar = async (confirmar) => {
    setErr(null);
    const form = new FormData();
    form.append("arquivo", file);
    form.append("confirmar", confirmar ? "true" : "false");
    try {
      const r = await api(`admin/competencias/${compId}/importar`, { method: "POST", form });
      setRel(r);
      if (confirmar) onDone();
    } catch (e) { setErr(e.message); }
  };
  return (
    <div className="grid grid-2">
      <div className="stack" style={{ gap: 12 }}>
        <p className="muted" style={{ margin: 0 }}>Importe alunos <b>já matriculados</b> pelo nome completo ou pela matrícula, usando um arquivo <b>.json</b>, <b>.docx</b> ou <b>.pdf</b>.</p>
        <input type="file" accept=".json,.docx,.pdf" onChange={(e) => { setFile(e.target.files[0]); setRel(null); }} />
        <div className="row">
          <button className="btn outline" disabled={!file} onClick={() => enviar(false)}><FileUp size={15} /> Pré-visualizar</button>
          <button className="btn" disabled={!file || !rel} onClick={() => enviar(true)}><UserPlus size={15} /> Confirmar importação</button>
        </div>
        <ErrorBox error={err} />
        {rel && (
          <div className="card" style={{ padding: 16 }}>
            {rel.adicionados != null && <div className="alert success">{rel.adicionados} aluno(s) adicionados à turma.</div>}
            <div>Linhas lidas: <b>{rel.total_linhas}</b> · Encontrados: <b>{rel.encontrados.length}</b> · Já na turma: <b>{rel.ja_na_turma}</b></div>
            {!!rel.encontrados.length && <div className="small" style={{ marginTop: 6 }}>{rel.encontrados.map((a) => `${a.nome} (${a.matricula})`).join(", ")}</div>}
            {!!rel.nao_encontrados.length && <div className="alert warn" style={{ marginTop: 8 }}>Não encontrados (não matriculados): {rel.nao_encontrados.join(" | ")}</div>}
            {!!rel.ambiguos.length && <div className="alert warn">Nomes ambíguos (use a matrícula): {rel.ambiguos.join(" | ")}</div>}
          </div>
        )}
      </div>
      <div className="card" style={{ padding: 16 }}>
        <div className="row between"><strong>Exemplo de documento para importação</strong>
          <button className="btn outline xs" onClick={() => download(`admin/importar/exemplo?formato=${fmt}`, `exemplo_alunos.${fmt}`)}><Download size={13} /> Baixar .{fmt}</button></div>
        <Tabs value={fmt} onChange={setFmt} tabs={[["json", "JSON"], ["docx", "Word (.docx)"], ["pdf", "PDF"]]} />
        {ex && (fmt === "json"
          ? <pre className="small" style={{ background: "#f6f8fc", padding: 12, borderRadius: 6, overflowX: "auto" }}>{JSON.stringify(ex.json, null, 2)}</pre>
          : <div><p className="small muted">Um aluno por linha (matrícula, nome completo, ou ambos separados por " - " ou ";"). Tabelas também são aceitas no Word. Linhas iniciadas por # são ignoradas.</p>
              <pre className="small" style={{ background: "#f6f8fc", padding: 12, borderRadius: 6 }}>{ex.linhas.join("\n")}</pre></div>)}
      </div>
    </div>
  );
}

export default function Competencia() {
  const { id } = useParams();
  const nav = useNavigate();
  const { data: c, error, loading, setData } = useFetch(`admin/competencias/${id}`);
  const { data: profs } = useFetch("admin/usuarios?role=professor");
  const { data: alunos } = useFetch("admin/usuarios?role=aluno");
  const [tab, setTab] = useState("alunos");
  const [sel, setSel] = useState(new Set());
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const [msg, setMsg] = useState(null);
  const [err, setErr] = useState(null);

  const naTurma = useMemo(() => new Set(c?.alunos || []), [c]);
  const lista = (alunos || []).filter((a) => {
    const q = busca.toLowerCase();
    const ok = !q || a.nome.toLowerCase().includes(q) || a.matricula?.includes(q);
    return ok && (filtro === "todos" || (filtro === "turma" ? naTurma.has(a.id) : !naTurma.has(a.id)));
  });
  const toggle = (aid) => setSel((s) => { const n = new Set(s); n.has(aid) ? n.delete(aid) : n.add(aid); return n; });
  const alocar = async (acao) => {
    setErr(null);
    try {
      setData(await api(`admin/competencias/${id}/alunos`, { method: "POST", body: { ids: [...sel], acao } }));
      setMsg(`${sel.size} aluno(s) ${acao === "remover" ? "removidos" : "adicionados"}.`); setSel(new Set());
    } catch (e) { setErr(e.message); }
  };
  const salvar = async (body) => {
    setErr(null);
    try { setData(await api(`admin/competencias/${id}`, { method: "PUT", body })); setMsg("Competência atualizada."); } catch (e) { setErr(e.message); }
  };
  const remover = async () => {
    if (!confirm("Excluir a competência com todas as atividades, notas, chamadas e mensagens?")) return;
    await api(`admin/competencias/${id}`, { method: "DELETE" }); nav("/competencias");
  };
  const reloadComp = async () => setData(await api(`admin/competencias/${id}`));

  if (loading || !profs) return <Loading />;
  if (error) return <ErrorBox error={error} />;
  return (
    <div className="stack">
      <div className="card">
        <button className="btn ghost" style={{ paddingLeft: 0 }} onClick={() => nav("/competencias")}><ArrowLeft size={16} /> Competências</button>
        <div className="row between"><h2 style={{ margin: "6px 0" }}>{c.nome}</h2>
          <div className="row"><StatusBadge status={c.status} /><button className="btn danger xs" onClick={remover}><Trash2 size={13} /> Excluir</button></div></div>
        <div className="muted small">{c.horario_texto} · {c.total_alunos} alunos · Professores: {c.professores_info.map((p) => p.nome).join(", ") || "nenhum"}</div>
      </div>
      {msg && <div className="alert success">{msg}</div>}
      <ErrorBox error={err} />
      <div className="card">
        <Tabs value={tab} onChange={setTab} tabs={[["alunos", "Alocar alunos"], ["importar", "Importar arquivo"], ["dados", "Dados e professores"]]} />
        {tab === "dados" && <CompForm initial={{ ...c, professores: c.professores.map(String) }} professores={profs} onSubmit={salvar} />}
        {tab === "importar" && <Importar compId={id} onDone={reloadComp} />}
        {tab === "alunos" && (
          <div>
            <div className="row between" style={{ marginBottom: 12 }}>
              <div className="row">
                <input placeholder="Buscar por nome ou matrícula" value={busca} onChange={(e) => setBusca(e.target.value)} />
                <div className="chips">{[["todos", "Todos"], ["fora", "Fora da turma"], ["turma", "Na turma"]].map(([k, l]) =>
                  <button key={k} className={`chip ${filtro === k ? "active" : ""}`} onClick={() => setFiltro(k)}>{l}</button>)}</div>
              </div>
              <div className="row">
                <button className="btn" disabled={!sel.size} onClick={() => alocar("adicionar")}><UserPlus size={15} /> Adicionar marcados ({sel.size})</button>
                <button className="btn outline" disabled={!sel.size} onClick={() => alocar("remover")}><UserMinus size={15} /> Remover marcados</button>
              </div>
            </div>
            <div className="table-wrap" style={{ maxHeight: 520, overflowY: "auto" }}>
              <table>
                <thead><tr><th><input type="checkbox" checked={lista.length > 0 && lista.every((a) => sel.has(a.id))}
                  onChange={(e) => setSel(e.target.checked ? new Set(lista.map((a) => a.id)) : new Set())} /></th>
                  <th>Aluno</th><th>Matrícula</th><th>Identidade</th><th>Foto facial</th><th>Situação</th></tr></thead>
                <tbody>{lista.map((a) => (
                  <tr key={a.id} onClick={() => toggle(a.id)} style={{ cursor: "pointer" }}>
                    <td><input type="checkbox" checked={sel.has(a.id)} readOnly /></td>
                    <td><div className="row"><Avatar src={a.foto} name={a.nome} size="xs" />{a.nome}</div></td>
                    <td>{a.matricula}</td><td>{a.identidade}</td>
                    <td>{a.face_cadastrado ? <span className="badge green">cadastrada</span> : <span className="badge orange">pendente</span>}</td>
                    <td>{naTurma.has(a.id) ? <span className="badge blue">Na turma</span> : <span className="badge gray">—</span>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
