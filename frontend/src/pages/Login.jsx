import { Lock, ScanFace, ShieldCheck, Smartphone } from "lucide-react";
import { useRef, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import Webcam from "../components/Webcam";

/** Login web em 2 etapas: usuário/matrícula + senha -> reconhecimento facial. */
export default function Login() {
  const { finishLogin } = useAuth();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({ username: "", password: "" });
  const [mfa, setMfa] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const cam = useRef(null);

  const submitPassword = async (e) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try { setMfa(await api("auth/login", { method: "POST", body: form })); setStep(2); }
    catch (err) { setError(err.message); }
    setBusy(false);
  };
  const submitFace = async () => {
    const image = cam.current?.capture();
    if (!image) return setError("Câmera ainda não está pronta.");
    setBusy(true); setError(null);
    try { finishLogin(await api("auth/face", { method: "POST", body: { mfa_token: mfa.mfa_token, image } })); }
    catch (err) {
      setError(err.message);
      if (err.status === 401 && /Sessão|Token/.test(err.message)) { setStep(1); setMfa(null); }
    }
    setBusy(false);
  };

  return (
    <div className="login-page">
      <div className="login-hero">
        <div className="row" style={{ gap: 14 }}><ScanFace size={46} /><h1 style={{ margin: 0 }}>EduVision</h1></div>
        <p>Plataforma acadêmica com chamada por reconhecimento facial, atividades práticas de programação e assistente com IA.</p>
        <div className="row" style={{ gap: 18, opacity: 0.9 }}>
          <span className="row"><Lock size={18} /> Senha</span>
          <span className="row"><ScanFace size={18} /> Reconhecimento facial</span>
          <span className="row"><Smartphone size={18} /> No celular: só o rosto</span>
        </div>
      </div>
      <div className="login-box">
        <div className="card">
          <div className="steps"><span className="on" /><span className={step === 2 ? "on" : ""} /></div>
          {error && <div className="alert error">{error}</div>}
          {step === 1 ? (
            <form onSubmit={submitPassword} className="stack" style={{ gap: 14 }}>
              <h2>Entrar</h2>
              <label className="field">Usuário ou matrícula
                <input autoFocus autoComplete="username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required /></label>
              <label className="field">Senha
                <input type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></label>
              <button className="btn lg" disabled={busy}>{busy ? "Verificando..." : "Continuar"}</button>
              <p className="muted small" style={{ margin: 0 }}>Exemplos: admin / Admin@123 · bruno / Prof@1234 · 2026000001 / Aluno@123</p>
            </form>
          ) : (
            <div className="stack" style={{ gap: 14 }}>
              <h2>Olá, {mfa?.nome?.split(" ")[0]}!</h2>
              <p className="muted" style={{ margin: 0 }}>
                {mfa?.face_cadastrado ? "Posicione seu rosto dentro da marcação e confirme sua identidade."
                  : "Primeiro acesso: seu rosto será cadastrado agora para os próximos logins."}
              </p>
              <Webcam ref={cam} guide />
              <button className="btn lg" onClick={submitFace} disabled={busy}><ShieldCheck size={18} /> {busy ? "Reconhecendo..." : "Verificar rosto"}</button>
              <button className="btn ghost" onClick={() => { setStep(1); setMfa(null); }}>Voltar</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
