"""Assistente de IA do professor (Ollama / Gemma 4 12B)."""
from .. import llm, runner_client
from ..security import ApiError, api, require_str

STAFF = ["professor", "admin"]


def _lang(d):
    if d.get("linguagem") not in ("python", "javascript"):
        raise ApiError("Linguagem inválida.")
    return d["linguagem"]


def _tipo(d):
    t = d.get("tipo", "implementar_funcao")
    if t not in ("implementar_funcao", "escrever_testes"):
        raise ApiError("Tipo inválido.")
    return t


@api(roles=STAFF + ["aluno"])
def status(request):
    return llm.status()


@api(methods=["POST"], roles=STAFF)
def gerar_atividade(request):
    d = request.json
    return llm.gerar_atividade(require_str(d, "descricao", 8000, label="descrição"), _lang(d), _tipo(d))


@api(methods=["POST"], roles=STAFF)
def gerar_testes(request):
    d = request.json
    testes = llm.gerar_testes(require_str(d, "descricao", 8000, label="descrição"), _lang(d),
                              require_str(d, "codigo_base", 50000, required=False),
                              require_str(d, "solucao_referencia", 50000, required=False),
                              min(15, max(3, int(d.get("quantidade") or 6))))
    return {"testes": testes}


@api(methods=["POST"], roles=STAFF)
def melhorar_enunciado(request):
    d = request.json
    return llm.melhorar_enunciado(require_str(d, "descricao", 8000, label="descrição"), _lang(d), _tipo(d))


@api(methods=["POST"], roles=STAFF)
def validar(request):
    """Roda a solução de referência contra os testes (implementar_funcao) ou valida os mutantes."""
    d = request.json
    atv = {"linguagem": _lang(d), "tipo": _tipo(d), "testes": d.get("testes") or [],
           "solucao_referencia": d.get("solucao_referencia") or "", "mutantes": d.get("mutantes") or []}
    if atv["tipo"] == "implementar_funcao":
        return runner_client.run(atv, atv["solucao_referencia"])
    # Para escrever_testes: os testes do gabarito devem passar na referência e detectar os mutantes
    gabarito = "\n".join(t.get("codigo", "") for t in atv["testes"])
    return runner_client.run(atv, gabarito)
