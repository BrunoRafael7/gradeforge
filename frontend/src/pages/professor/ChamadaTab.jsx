import { CheckSquare, Play, Save, Square, StopCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "../../api";
import Webcam from "../../components/Webcam";
import { Avatar, Empty, ErrorBox, fmtDate, Loading, Modal, useFetch } from "../../components/ui";

const INTERVALO = 1300;

/** Edição manual da chamada (checkbox por aluno). */
function EditarPresencas({ chamada, onClose, onSaved }) {
  const [sel, setSel] = useState(new Set(chamada.alunos.filter((a) => a.presente).map((a) => a.id)));
  const [busy, setBusy] = useState(false);
  const toggle = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const salvar = async () => {
    setBusy(true);
    onSaved(await api(`chamadas/${chamada.id}/presencas`, { method: "PUT", body: { presentes: [...sel] } }));
    setBusy(false);
  };
  return (
    <Modal title={`Presenças de ${fmtDate(chamada.data)}`} onClose={onClose} size="sm">
      <div className="row between" style={{ marginBottom: 8 }}>
        <span className="muted">{sel.size} de {chamada.alunos.length} presentes</span>
        <div className="row">
          <button className="btn outline xs" onClick={() => setSel(new Set(chamada.alunos.map((a) => a.id)))}>Marcar todos</button>
          <button className="btn outline xs" onClick={() => setSel(new Set())}>Desmarcar todos</button>
        </div>
      </div>
      <div style={{ maxHeight: 420, overflowY: "auto" }}>
        {chamada.alunos.map((a) => (
          <label key={a.id} className="row" style={{ padding: "7px 0", borderBottom: "1px solid var(--border)", cursor: "pointer" }}>
            <input type="checkbox" checked={sel.has(a.id)} onChange={() => toggle(a.id)} />
            <Avatar src={a.foto} name={a.nome} size="xs" /> <span style={{ flex: 1 }}>{a.nome}</span>
            {a.metodo && <span className={`badge ${a.metodo === "facial" ? "green" : "gray"}`}>{a.metodo}</span>}
          </label>
        ))}
      </div>
      <div className="row" style={{ justifyContent: "flex-end", marginTop: 14 }}>
        <button className="btn" onClick={salvar} disabled={busy}><Save size={15} /> Salvar presenças</button>
      </div>
    </Modal>
  );
}

function ChamadaAoVivo({ chamada, onFinish }) {
  const cam = useRef(null);
  const [faces, setFaces] = useState([]);
  const [feed, setFeed] = useState([]);
  const [contagem, setContagem] = useState({ total_presentes: chamada.total_presentes, total_alunos: chamada.total_alunos });
  const [erro, setErro] = useState(null);
  const ultimo = useRef({});
  const ativo = useRef(true);

  useEffect(() => {
    ativo.current = true;
    const loop = async () => {
      while (ativo.current) {
        const t0 = Date.now();
        const image = cam.current?.capture(0.7);
        if (image) {
          try {
            const r = await api(`chamadas/${chamada.id}/frame`, { method: "POST", body: { image } });
            if (!ativo.current) break;
            setErro(null);
            setFaces(r.faces);
            setContagem({ total_presentes: r.total_presentes, total_alunos: r.total_alunos });
            const novos = r.faces.filter((f) => {
              const k = f.aluno?.id || "desconhecido";
              const key = `${k}-${f.status}`;
              if (Date.now() - (ultimo.current[key] || 0) < 6000) return false;
              ultimo.current[key] = Date.now();
              return true;
            }).map((f) => ({ ...f, hora: new Date().toLocaleTimeString("pt-BR") }));
            if (novos.length) setFeed((p) => [...novos, ...p].slice(0, 60));
          } catch (e) { setErro(e.message); }
        }
        await new Promise((res) => setTimeout(res, Math.max(200, INTERVALO - (Date.now() - t0))));
      }
    };
    loop();
    return () => { ativo.current = false; };
  }, [chamada.id]);

  const finalizar = async () => {
    ativo.current = false;
    onFinish(await api(`chamadas/${chamada.id}/finalizar`, { method: "POST", body: {} }));
  };

  return (
    <div className="grid grid-2">
      <div className="stack" style={{ gap: 10 }}>
        <Webcam ref={cam} width={960}>
          {faces.map((f, i) => (
            <div key={i} className={`facebox ${f.status}`} style={{ top: `${f.box.top * 100}%`, left: `${f.box.left * 100}%`,
              width: `${(f.box.right - f.box.left) * 100}%`, height: `${(f.box.bottom - f.box.top) * 100}%` }}>
              <span className="tag">{f.aluno?.nome || "Não identificado"}</span>
            </div>
          ))}
        </Webcam>
        <div className="legend">
          <span><span className="dot" style={{ background: "var(--green)" }} />Identificado agora</span>
          <span><span className="dot" style={{ background: "var(--orange)" }} />Presença já registrada</span>
          <span><span className="dot" style={{ background: "var(--red)" }} />Não identificado</span>
        </div>
        <ErrorBox error={erro} />
      </div>
      <div className="stack" style={{ gap: 12 }}>
        <div className="row between">
          <div><div className="muted small">Chamada de {fmtDate(chamada.data)} — em andamento</div>
            <div style={{ fontSize: 34, color: "var(--blue)" }}>{contagem.total_presentes} <span className="muted" style={{ fontSize: 18 }}>/ {contagem.total_alunos} presentes</span></div></div>
          <button className="btn danger lg" onClick={finalizar}><StopCircle size={18} /> Finalizar chamada</button>
        </div>
        <div className="feed">
          {!feed.length && <Empty>Peça para os alunos olharem para a câmera, um de cada vez ou em pequenos grupos.</Empty>}
          {feed.map((f, i) => (
            <div key={i} className={`feed-item ${f.status}`}><span className="small muted">{f.hora}</span><span>{f.mensagem}</span></div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function ChamadaTab({ comp }) {
  const { data, error, loading, reload } = useFetch(`competencias/${comp.id}/chamadas`);
  const [ativa, setAtiva] = useState(null);
  const [editar, setEditar] = useState(null);
  const [err, setErr] = useState(null);
  const [msg, setMsg] = useState(null);

  const iniciar = async (dataAula) => {
    setErr(null);
    try { setAtiva(await api(`competencias/${comp.id}/chamadas`, { method: "POST", body: dataAula ? { data: dataAula } : {} })); }
    catch (e) { setErr(e.message); }
  };
  const abrir = async (id) => setEditar(await api(`chamadas/${id}`));
  const manualPassada = async (d) => {
    try {
      const ch = await api(`competencias/${comp.id}/chamadas`, { method: "POST", body: { data: d } });
      const fin = await api(`chamadas/${ch.id}/finalizar`, { method: "POST", body: {} });
      setEditar(fin); reload();
    } catch (e) { setErr(e.message); }
  };
  useEffect(() => { if (!ativa) reload(); }, [ativa]); // eslint-disable-line

  if (loading && !data) return <Loading />;
  if (ativa?.status === "em_andamento") {
    return <ChamadaAoVivo chamada={ativa} onFinish={(fin) => { setAtiva(null); setEditar(fin); setMsg("Chamada finalizada. Revise as presenças se necessário."); }} />;
  }
  return (
    <div className="stack">
      <ErrorBox error={error || err} />
      {msg && <div className="alert success">{msg}</div>}
      <div className="row between">
        <div>
          <strong>Chamada automática por reconhecimento facial</strong>
          <div className="muted small">{data.pode_iniciar_hoje ? `Hoje (${fmtDate(data.hoje)}) há aula desta competência.` : `Hoje (${fmtDate(data.hoje)}) não há aula desta competência — não é possível fazer chamada.`}</div>
        </div>
        <button className="btn lg" disabled={!data.pode_iniciar_hoje} onClick={() => iniciar()}><Play size={18} /> Iniciar chamada de hoje</button>
      </div>
      {!!data.aulas_sem_chamada.length && (
        <div className="alert warn">
          Aulas passadas sem chamada: {data.aulas_sem_chamada.map((d) => (
            <button key={d} className="btn outline xs" style={{ margin: "2px 4px" }} onClick={() => manualPassada(d)}>{fmtDate(d)} (manual)</button>
          ))}
        </div>
      )}
      <table>
        <thead><tr><th>Data</th><th>Status</th><th>Presentes</th><th /></tr></thead>
        <tbody>{data.chamadas.map((c) => (
          <tr key={c.id}><td>{fmtDate(c.data)}</td>
            <td><span className={`badge ${c.status === "finalizada" ? "green" : "orange"}`}>{c.status === "finalizada" ? "Finalizada" : "Em andamento"}</span></td>
            <td>{c.total_presentes} / {c.total_alunos}</td>
            <td><div className="row">
              <button className="btn outline xs" onClick={() => abrir(c.id)}><CheckSquare size={13} /> Editar presenças</button>
              {c.status !== "finalizada" && <button className="btn xs" onClick={() => iniciar(c.data)}><Square size={13} /> Continuar</button>}
            </div></td></tr>
        ))}</tbody>
      </table>
      {editar && <EditarPresencas chamada={editar} onClose={() => setEditar(null)} onSaved={() => { setEditar(null); setMsg("Presenças salvas."); reload(); }} />}
    </div>
  );
}
