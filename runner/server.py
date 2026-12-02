"""Executor de código isolado (sandbox) para as entregas dos alunos.

Roda em um container sem acesso à rede, com usuário sem privilégios, sistema de arquivos
somente leitura (exceto /tmp), limites de CPU, memória, processos e tempo.
Linguagens: python e javascript (node).
Tipos:
  - implementar_funcao: executa os testes do professor contra o código do aluno.
  - escrever_testes: executa os testes do aluno contra a solução de referência (devem passar)
    e contra versões com bugs (mutantes), que devem ser detectadas.
"""
import json
import os
import resource
import subprocess
import sys
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TIMEOUT = 10
MAX_BODY = 512 * 1024
MAX_OUT = 200_000

PY_HARNESS = r'''
import json, signal, sys, builtins
def _alarm(*a): raise TimeoutError("Timeout")
signal.signal(signal.SIGALRM, _alarm)
_cfg = json.loads(sys.stdin.read())
_blocked = {"os", "subprocess", "socket", "shutil", "ctypes", "multiprocessing", "pathlib", "importlib"}
_real_import = builtins.__import__
def _safe_import(name, *a, **k):
    if name.split(".")[0] in _blocked: raise ImportError("Módulo bloqueado: " + name)
    return _real_import(name, *a, **k)
def _load(code):
    ns = {"__name__": "solucao"}
    builtins.__import__ = _safe_import
    try:
        signal.alarm(3); exec(compile(code, "solucao.py", "exec"), ns)
    finally:
        signal.alarm(0); builtins.__import__ = _real_import
    return ns
def _run(ns, code):
    builtins.__import__ = _safe_import
    try:
        signal.alarm(3)
        local = dict(ns)
        exec(compile(code, "teste.py", "exec"), local)
        for k, v in list(local.items()):
            if k.startswith("test_") and callable(v) and k not in ns: v()
        return None
    except BaseException as e:
        return (type(e).__name__ if not isinstance(e, TimeoutError) else "Timeout", str(e)[:300])
    finally:
        signal.alarm(0); builtins.__import__ = _real_import
def _try_load(code):
    try: return _load(code), None
    except BaseException as e: return None, (type(e).__name__ if not isinstance(e, TimeoutError) else "Timeout", str(e)[:300])
out = {"resultados": []}
if _cfg["tipo"] == "implementar_funcao":
    ns, err = _try_load(_cfg["codigo_aluno"])
    for t in _cfg["testes"]:
        e = err or _run(ns, t["codigo"])
        out["resultados"].append({"nome": t["nome"], "ok": e is None, "erro": e[0] if e else None, "mensagem": e[1] if e else ""})
else:
    ns, err = _try_load(_cfg["solucao_referencia"])
    e = err or _run(ns, _cfg["codigo_aluno"])
    out["resultados"].append({"nome": "Seus testes passam na solução correta", "ok": e is None, "erro": e[0] if e else None, "mensagem": e[1] if e else ""})
    for i, m in enumerate(_cfg["mutantes"]):
        ns, err = _try_load(m)
        e = err or _run(ns, _cfg["codigo_aluno"])
        out["resultados"].append({"nome": f"Detecta a versão com defeito #{i+1}", "ok": e is not None, "erro": None if e else "AssertionError", "mensagem": "" if e else "Seus testes não detectaram este defeito."})
print("__RESULT__" + json.dumps(out))
'''

JS_HARNESS = r'''
const vm = require("vm"); const assert = require("assert");
let input = ""; process.stdin.on("data", d => input += d); process.stdin.on("end", () => {
  const cfg = JSON.parse(input);
  const mk = () => { const ctx = { assert, console: { log(){}, error(){} }, module: { exports: {} }, exports: {},
      require: (m) => { if (m === "assert") return assert; throw new Error("require bloqueado: " + m); } };
    vm.createContext(ctx); return ctx; };
  const errOf = (e) => [e && e.code === "ERR_SCRIPT_EXECUTION_TIMEOUT" ? "Timeout" : (e && e.name) || "Error", String(e && e.message || e).slice(0, 300)];
  const load = (code) => { const ctx = mk(); try { vm.runInContext(code, ctx, { timeout: 3000, filename: "solucao.js" }); return [ctx, null]; } catch (e) { return [null, errOf(e)]; } };
  const run = (ctx, code) => { try { vm.runInContext(code, ctx, { timeout: 3000, filename: "teste.js" }); return null; } catch (e) { return errOf(e); } };
  const out = { resultados: [] };
  if (cfg.tipo === "implementar_funcao") {
    for (const t of cfg.testes) {
      const [ctx, err] = load(cfg.codigo_aluno);  // contexto novo por teste
      const e = err || run(ctx, t.codigo);
      out.resultados.push({ nome: t.nome, ok: !e, erro: e ? e[0] : null, mensagem: e ? e[1] : "" });
    }
  } else {
    let [ctx, err] = load(cfg.solucao_referencia); let e = err || run(ctx, cfg.codigo_aluno);
    out.resultados.push({ nome: "Seus testes passam na solução correta", ok: !e, erro: e ? e[0] : null, mensagem: e ? e[1] : "" });
    cfg.mutantes.forEach((m, i) => { const [c2, err2] = load(m); const e2 = err2 || run(c2, cfg.codigo_aluno);
      out.resultados.push({ nome: "Detecta a versão com defeito #" + (i + 1), ok: !!e2, erro: e2 ? null : "AssertionError", mensagem: e2 ? "" : "Seus testes não detectaram este defeito." }); });
  }
  process.stdout.write("__RESULT__" + JSON.stringify(out));
});
'''


def _limits(lang):
    def apply():
        os.setsid()
        resource.setrlimit(resource.RLIMIT_CPU, (8, 8))
        resource.setrlimit(resource.RLIMIT_FSIZE, (1_000_000, 1_000_000))
        resource.setrlimit(resource.RLIMIT_NOFILE, (64, 64))
        if lang == "python":
            resource.setrlimit(resource.RLIMIT_AS, (512 * 1024 * 1024,) * 2)
    return apply


def execute(cfg):
    lang, tipo = cfg.get("linguagem"), cfg.get("tipo")
    if lang not in ("python", "javascript") or tipo not in ("implementar_funcao", "escrever_testes"):
        return {"erro": "Linguagem ou tipo inválido."}
    data = {
        "tipo": tipo, "codigo_aluno": str(cfg.get("codigo_aluno", ""))[:100_000],
        "testes": [{"nome": str(t.get("nome", ""))[:200], "codigo": str(t.get("codigo", ""))[:5000]}
                   for t in (cfg.get("testes") or [])[:50] if isinstance(t, dict)],
        "solucao_referencia": str(cfg.get("solucao_referencia", "")), "mutantes": [str(m) for m in (cfg.get("mutantes") or [])[:10]],
    }
    if tipo == "escrever_testes" and not data["solucao_referencia"].strip():
        return {"erro": "Atividade sem solução de referência."}
    with tempfile.TemporaryDirectory(dir="/tmp") as tmp:
        if lang == "python":
            path = os.path.join(tmp, "h.py")
            cmd = [sys.executable, "-I", "-S", path]
            harness = PY_HARNESS
        else:
            path = os.path.join(tmp, "h.js")
            cmd = ["node", "--max-old-space-size=128", "--disallow-code-generation-from-strings", path]
            harness = JS_HARNESS
        with open(path, "w") as f:
            f.write(harness)
        try:
            p = subprocess.run(cmd, input=json.dumps(data), capture_output=True, text=True, timeout=TIMEOUT,
                               cwd=tmp, preexec_fn=_limits(lang), env={"PATH": "/usr/local/bin:/usr/bin:/bin", "HOME": tmp})
            stdout = p.stdout[-MAX_OUT:]
        except subprocess.TimeoutExpired:
            return _summ([{"nome": "Execução", "ok": False, "erro": "Timeout", "mensagem": "Tempo limite excedido."}])
    if "__RESULT__" not in stdout:
        return _summ([{"nome": "Execução", "ok": False, "erro": "Erro", "mensagem": (p.stderr or "Falha na execução")[-500:]}])
    res = json.loads(stdout.split("__RESULT__", 1)[1])
    return _summ(res["resultados"])


def _summ(resultados):
    passed = sum(1 for r in resultados if r["ok"])
    tipos = sorted({r["erro"] for r in resultados if r.get("erro")})
    return {"passed": passed, "total": len(resultados), "resultados": resultados, "tipos_erro": tipos}


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self._send(200, {"ok": True}) if self.path == "/health" else self._send(404, {})

    def do_POST(self):
        if self.path != "/run":
            return self._send(404, {})
        n = int(self.headers.get("Content-Length", 0))
        if n > MAX_BODY:
            return self._send(413, {"erro": "Payload muito grande"})
        try:
            cfg = json.loads(self.rfile.read(n))
            self._send(200, execute(cfg))
        except Exception as e:  # noqa: BLE001
            self._send(400, {"erro": str(e)[:200]})

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", int(os.environ.get("PORT", "8090"))), Handler).serve_forever()
