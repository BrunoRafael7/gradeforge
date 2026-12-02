import { Edit, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../api";
import PhotoCapture from "../../components/PhotoCapture";
import { Avatar, ErrorBox, fmtDate, Loading, Modal, useFetch } from "../../components/ui";

const TITULO = { aluno: "Alunos matriculados", professor: "Professores", admin: "Administradores" };

function UsuarioForm({ role, user, onClose, onSaved }) {
  const [f, setF] = useState({ nome: user?.nome || "", email: user?.email || "", matricula: user?.matricula || "", identidade: user?.identidade || "",
    username: user?.username || "", senha: "", ativo: user?.ativo ?? true });
  const [fotos, setFotos] = useState([]);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const salvar = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const body = { ...f, role, fotos };
      if (user) { if (!body.senha) delete body.senha; if (!fotos.length) delete body.fotos; delete body.matricula; delete body.username; }
      onSaved(await api(user ? `admin/usuarios/${user.id}` : "admin/usuarios", { method: user ? "PUT" : "POST", body }));
    } catch (e2) { setErr(e2.message); }
    setBusy(false);
  };
  const precisaFoto = role !== "admin" && !user;
  return (
    <Modal title={user ? `Editar ${user.nome}` : role === "aluno" ? "Matrícula de aluno" : role === "professor" ? "Cadastro de professor" : "Novo administrador"} onClose={onClose}>
      <ErrorBox error={err} />
      <form onSubmit={salvar} className="grid grid-2">
        <div className="stack" style={{ gap: 12 }}>
          <label className="field">Nome completo<input value={f.nome} onChange={set("nome")} required /></label>
          {role === "aluno" ? (<>
            <label className="field">Matrícula (6 a 12 dígitos)<input value={f.matricula} onChange={set("matricula")} required disabled={!!user} pattern="\d{6,12}" /></label>
            <label className="field">Identidade (RG)<input value={f.identidade} onChange={set("identidade")} required /></label>
          </>) : <label className="field">Usuário<input value={f.username} onChange={set("username")} required disabled={!!user} /></label>}
          <label className="field">E-mail<input type="email" value={f.email} onChange={set("email")} /></label>
          <label className="field">{user ? "Nova senha (deixe vazio para manter)" : "Senha inicial"}
            <input type="password" value={f.senha} onChange={set("senha")} required={!user} autoComplete="new-password" />
            <span className="small">Mínimo 8 caracteres, com letra maiúscula e número.</span></label>
          {user && <label className="row"><input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} /> Usuário ativo</label>}
        </div>
        <div>
          <strong>Fotos para reconhecimento facial {precisaFoto ? "(obrigatório)" : "(opcional: substitui as atuais)"}</strong>
          <p className="muted small">Rosto bem iluminado, sem óculos escuros, apenas uma pessoa na imagem.</p>
          <PhotoCapture fotos={fotos} setFotos={setFotos} />
        </div>
        <div className="row" style={{ gridColumn: "1 / -1", justifyContent: "flex-end" }}>
          <button className="btn lg" disabled={busy || (precisaFoto && !fotos.length)}>{busy ? "Processando rosto..." : user ? "Salvar" : "Cadastrar"}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function Usuarios({ role }) {
  const [busca, setBusca] = useState("");
  const { data, error, loading, reload } = useFetch(`admin/usuarios?role=${role}&q=${encodeURIComponent(busca)}`, [role, busca]);
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState(params.get("novo") ? {} : null);
  const remover = async (u) => {
    if (!confirm(`Remover ${u.nome}? Esta ação não pode ser desfeita.`)) return;
    try { await api(`admin/usuarios/${u.id}`, { method: "DELETE" }); reload(); } catch (e) { alert(e.message); }
  };
  return (
    <div className="card">
      <div className="row between">
        <h2 style={{ margin: 0 }}>{TITULO[role]}</h2>
        <div className="row"><input placeholder="Buscar..." value={busca} onChange={(e) => setBusca(e.target.value)} />
          <button className="btn" onClick={() => setForm({})}><Plus size={15} /> {role === "aluno" ? "Matricular aluno" : "Cadastrar"}</button></div>
      </div>
      <ErrorBox error={error} />
      {loading && !data ? <Loading /> : (
        <table style={{ marginTop: 14 }}>
          <thead><tr><th>Nome</th>{role === "aluno" ? <><th>Matrícula</th><th>Identidade</th></> : <th>Usuário</th>}<th>Foto facial</th><th>Status</th><th>Cadastro</th><th /></tr></thead>
          <tbody>{data?.map((u) => (
            <tr key={u.id}>
              <td><div className="row"><Avatar src={u.foto} name={u.nome} size="xs" />{u.nome}</div></td>
              {role === "aluno" ? <><td>{u.matricula}</td><td>{u.identidade}</td></> : <td>{u.username}</td>}
              <td>{u.face_cadastrado ? <span className="badge green">cadastrada</span> : <span className="badge orange">pendente</span>}</td>
              <td>{u.ativo ? <span className="badge blue">ativo</span> : <span className="badge gray">inativo</span>}</td>
              <td>{fmtDate(u.criado_em)}</td>
              <td><div className="row"><button className="btn ghost xs" onClick={() => setForm(u)}><Edit size={15} /></button>
                <button className="btn ghost xs" onClick={() => remover(u)}><Trash2 size={15} /></button></div></td>
            </tr>
          ))}</tbody>
        </table>
      )}
      {form && <UsuarioForm role={role} user={form.id ? form : null} onClose={() => { setForm(null); setParams({}); }} onSaved={() => { setForm(null); setParams({}); reload(); }} />}
    </div>
  );
}
