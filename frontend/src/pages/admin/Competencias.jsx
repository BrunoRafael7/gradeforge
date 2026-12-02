import { Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../../api";
import { ErrorBox, fmtDate, Loading, Modal, StatusBadge, useFetch } from "../../components/ui";
import CompForm from "./CompForm";

export default function Competencias() {
  const { data, error, loading } = useFetch("admin/competencias");
  const { data: profs } = useFetch("admin/usuarios?role=professor");
  const [params] = useSearchParams();
  const [nova, setNova] = useState(!!params.get("nova"));
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();
  const criar = async (body) => {
    setBusy(true); setErr(null);
    try { const c = await api("admin/competencias", { method: "POST", body }); nav(`/competencias/${c.id}`); }
    catch (e) { setErr(e.message); }
    setBusy(false);
  };
  if (loading) return <Loading />;
  return (
    <div className="card">
      <div className="row between"><h2 style={{ margin: 0 }}>Competências</h2><button className="btn" onClick={() => setNova(true)}><Plus size={15} /> Nova competência</button></div>
      <ErrorBox error={error} />
      <table style={{ marginTop: 14 }}>
        <thead><tr><th>Nome</th><th>Período</th><th>Horário</th><th>Professores</th><th>Alunos</th><th>Status</th><th /></tr></thead>
        <tbody>{data.map((c) => (
          <tr key={c.id}><td><strong>{c.nome}</strong></td><td>{fmtDate(c.data_inicio)} – {fmtDate(c.data_fim)}</td><td className="small">{c.horario_texto}</td>
            <td>{c.professores_info.map((p) => p.nome).join(", ") || <span className="badge orange">sem professor</span>}</td>
            <td>{c.total_alunos}</td><td><StatusBadge status={c.status} /></td>
            <td><div className="row"><button className="btn xs" onClick={() => nav(`/competencias/${c.id}`)}>Gerenciar</button>
              <button className="btn outline xs" onClick={() => nav(`/turmas/${c.id}`)}>Ver turma</button></div></td></tr>
        ))}</tbody>
      </table>
      {nova && profs && (
        <Modal title="Nova competência" onClose={() => setNova(false)}>
          <ErrorBox error={err} />
          <CompForm professores={profs} onSubmit={criar} submitLabel="Criar e adicionar alunos" busy={busy} />
        </Modal>
      )}
    </div>
  );
}
