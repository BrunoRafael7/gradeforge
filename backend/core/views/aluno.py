"""Visão do aluno: status/risco, dificuldades, dicas e chat com IA (RAG)."""
from .. import academic, llm, rag
from ..db import clean, col, now
from ..ml import difficulty, risk
from ..security import ApiError, api, require_str

ALUNO = ["aluno"]


@api(roles=ALUNO)
def status(request):
    """Status em cada competência + probabilidade de reprovação (modelo MLP)."""
    u = request.user_doc
    out = []
    for c in col("competencias").find({"alunos": u["_id"]}).sort("data_inicio", -1):
        p = risk.predict(c, u["_id"])
        sit, _, _ = academic.situacao_final(c, u["_id"])
        out.append({"competencia_id": str(c["_id"]), "nome": c["nome"], "status_competencia": academic.status_competencia(c),
                    "situacao": sit, **{k: p[k] for k in ("probabilidade_reprovacao", "nivel", "rotulo", "fatores", "frequencia")},
                    "aproveitamento": p["desempenho"]["aproveitamento"], "pontos": p["desempenho"]["pontos"],
                    "pontos_possiveis": p["desempenho"]["pontos_possiveis"], "itens": p["desempenho"]["itens"]})
    return out


@api(roles=ALUNO)
def dificuldades(request):
    u = request.user_doc
    cid = request.GET.get("competencia_id")
    comps = [academic.get_comp_for(u, cid)] if cid else list(col("competencias").find({"alunos": u["_id"]}))
    itens = [i for c in comps for i in academic.desempenho(c, u["_id"])["itens"]]
    return difficulty.analyze(itens)


@api(methods=["POST"], roles=ALUNO)
def dicas_ia(request):
    u = request.user_doc
    comps = list(col("competencias").find({"alunos": u["_id"]}))
    itens = [i for c in comps for i in academic.desempenho(c, u["_id"])["itens"]]
    an = difficulty.analyze(itens)
    if not an["dificuldades"] and not an["erros_frequentes"]:
        return {"dicas": ["Continue assim! Mantenha a regularidade nas entregas e revise os conteúdos antes das aulas."]}
    return {"dicas": llm.dicas_personalizadas(u["nome"].split()[0], [d["topico"] for d in an["dificuldades"]],
                                              [e["tipo"] for e in an["erros_frequentes"]])}


@api(methods=["GET", "POST", "DELETE"], roles=ALUNO)
def chat(request):
    u = request.user_doc
    hist = col("chat_historico")
    if request.method == "DELETE":
        hist.delete_many({"aluno_id": u["_id"]})
        return {"ok": True}
    if request.method == "GET":
        return clean(list(hist.find({"aluno_id": u["_id"]}, {"aluno_id": 0}).sort("criado_em", 1).limit(100)))
    pergunta = require_str(request.json, "pergunta", 1000, label="pergunta")
    anteriores = list(hist.find({"aluno_id": u["_id"]}).sort("criado_em", -1).limit(6))[::-1]
    try:
        resposta, fontes = rag.answer(u, pergunta, anteriores)
    except ApiError:
        raise
    hist.insert_many([
        {"aluno_id": u["_id"], "papel": "aluno", "texto": pergunta, "criado_em": now()},
        {"aluno_id": u["_id"], "papel": "ia", "texto": resposta, "criado_em": now(), "fontes": fontes[:5]},
    ])
    return {"resposta": resposta, "fontes": fontes[:5]}
