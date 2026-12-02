"""Turmas/competências vistas por professor, aluno e admin (com isolamento de acesso).

Regras de acesso (ver academic.get_comp_for):
- professor: apenas competências em que está alocado (demais retornam 404);
- aluno: apenas competências em que está matriculado, somente leitura;
- admin: tudo.
"""
from datetime import timedelta

from django.conf import settings
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from .. import academic, face, runner_client
from ..db import clean, col, now, oid, parse_date, today
from ..ml import risk
from ..security import ApiError, api, require_str
from .admin import comp_out

STAFF = ["professor", "admin"]
ALL = ["professor", "admin", "aluno"]
LINGUAGENS = ("python", "javascript")
TIPOS = ("implementar_funcao", "escrever_testes")


def _my_comps(user):
    q = {}
    if user["role"] == "professor":
        q["professores"] = user["_id"]
    elif user["role"] == "aluno":
        q["alunos"] = user["_id"]
    return list(col("competencias").find(q).sort("data_inicio", -1))


# ----------------------------------------------------------------------------- Dashboard
@api(roles=ALL)
def dashboard(request):
    u = request.user_doc
    comps = _my_comps(u)
    hoje = today()
    ano, mes = int(request.GET.get("ano", hoje.year)), int(request.GET.get("mes", hoje.month))
    dias_aula = sorted({d.isoformat() for c in comps if not c.get("encerrada") for d in academic.class_dates(c)
                        if d.year == ano and d.month == mes})
    ativos = [c for c in comps if academic.status_competencia(c) == "em_andamento"]
    out = {"nome": u["nome"], "foto": u.get("foto"), "role": u["role"], "agora": now().isoformat(),
           "agenda_hoje": academic.agenda(comps, hoje), "dias_aula_mes": dias_aula,
           "competencias_ativas": len(ativos)}
    comp_ids = [c["_id"] for c in comps]
    nomes = {c["_id"]: c["nome"] for c in comps}
    if u["role"] == "aluno":
        atvs = list(col("atividades").find({"competencia_id": {"$in": comp_ids}, "data_finalizacao": {"$gte": hoje.isoformat()}}))
        entregues = {e["atividade_id"] for e in col("entregas").find({"aluno_id": u["_id"], "atividade_id": {"$in": [a["_id"] for a in atvs]}})}
        pend = [{"id": str(a["_id"]), "titulo": a["titulo"], "competencia": nomes[a["competencia_id"]],
                 "competencia_id": str(a["competencia_id"]), "data_entrega": a["data_entrega"],
                 "data_finalizacao": a["data_finalizacao"], "atrasada": hoje.isoformat() > a["data_entrega"],
                 "nota_maxima": a["nota_maxima"]} for a in atvs if a["_id"] not in entregues]
        out["atividades_pendentes"] = sorted(pend, key=lambda x: x["data_entrega"])
        out["entregas_total"] = col("entregas").count_documents({"aluno_id": u["_id"]})
        out["status_competencias"] = []
        for c in ativos:
            p = risk.predict(c, u["_id"])
            out["status_competencias"].append({"competencia_id": str(c["_id"]), "nome": c["nome"], "nivel": p["nivel"],
                                               "rotulo": p["rotulo"], "probabilidade_reprovacao": p["probabilidade_reprovacao"]})
    else:
        atvs = list(col("atividades").find({"competencia_id": {"$in": comp_ids}}, {"_id": 1}))
        aids = [a["_id"] for a in atvs]
        notas_ids = {(n["atividade_id"], n["aluno_id"]) for n in col("notas").find({"atividade_id": {"$in": aids}})}
        sem_nota = sum(1 for e in col("entregas").find({"atividade_id": {"$in": aids}}, {"atividade_id": 1, "aluno_id": 1})
                       if (e["atividade_id"], e["aluno_id"]) not in notas_ids)
        out["entregas_sem_nota"] = sem_nota
        out["atividades_total"] = len(atvs)
        out["alunos_total"] = len({a for c in ativos for a in c.get("alunos", [])})
        semana = hoje - timedelta(days=hoje.weekday())
        out["chamadas_semana"] = col("chamadas").count_documents({"competencia_id": {"$in": comp_ids}, "data": {"$gte": semana.isoformat()}})
        msgs = list(col("mensagens").find({"competencia_id": {"$in": comp_ids}, "parent_id": None}).sort("criado_em", -1).limit(4))
        out["mensagens_recentes"] = [{"id": str(m["_id"]), "texto": m["texto"][:120], "competencia": nomes.get(m["competencia_id"]),
                                      "competencia_id": str(m["competencia_id"]),
                                      "respostas": col("mensagens").count_documents({"parent_id": m["_id"]})} for m in msgs]
    return out


# ----------------------------------------------------------------------------- Competências
@api(roles=ALL)
def minhas_competencias(request):
    status = request.GET.get("status", "todas")
    out = []
    for c in _my_comps(request.user_doc):
        st = academic.status_competencia(c)
        if status != "todas" and st != status:
            continue
        out.append(comp_out(c))
    return out


@api(roles=ALL)
def competencia_detalhe(request, cid):
    c = academic.get_comp_for(request.user_doc, cid)
    out = comp_out(c)
    out["proximas_aulas"] = [d.isoformat() for d in academic.class_dates(c) if d >= today()][:5]
    if request.user_doc["role"] == "aluno":
        sit, freq, _ = academic.situacao_final(c, request.user_doc["_id"])
        out["minha_situacao"] = sit
        out["minha_frequencia"] = freq
    return out


@api(roles=STAFF)
def competencia_alunos(request, cid):
    c = academic.get_comp_for(request.user_doc, cid)
    alunos = list(col("users").find({"_id": {"$in": c.get("alunos", [])}}, {"nome": 1, "matricula": 1, "foto": 1}).sort("nome", 1))
    out = []
    for a in alunos:
        p = risk.predict(c, a["_id"])
        out.append({"id": str(a["_id"]), "nome": a["nome"], "matricula": a.get("matricula"), "foto": a.get("foto"),
                    "probabilidade_reprovacao": p["probabilidade_reprovacao"], "nivel": p["nivel"], "rotulo": p["rotulo"],
                    "fatores": p["fatores"], "frequencia": p["frequencia"],
                    "aproveitamento": p["desempenho"]["aproveitamento"]})
    return out


# ----------------------------------------------------------------------------- Atividades
def _atv_out(a, user, entrega=None):
    staff = user["role"] != "aluno"
    out = clean({k: v for k, v in a.items() if staff or k not in ("solucao_referencia", "mutantes", "testes")})
    if not staff:
        out["testes_info"] = [t["nome"] for t in a.get("testes", [])] if a["tipo"] == "implementar_funcao" else []
        out["quantidade_mutantes"] = len(a.get("mutantes", []))
        if entrega:
            out["minha_entrega"] = clean(entrega)
            nota = col("notas").find_one({"atividade_id": a["_id"], "aluno_id": user["_id"]})
            out["minha_nota"] = academic.nota_efetiva(a, nota, entrega)
        out["fator_hoje"] = 1.0 if today().isoformat() <= a["data_entrega"] else (
            academic.ATRASO_FATOR if today().isoformat() <= a["data_finalizacao"] else 0.0)
    return out


def _validate_atv(d, partial=False):
    out = {}
    if not partial or "titulo" in d:
        out["titulo"] = require_str(d, "titulo", 200, label="título")
    if not partial or "descricao" in d:
        out["descricao"] = require_str(d, "descricao", 20000, label="descrição")
    if not partial or "linguagem" in d:
        if d.get("linguagem") not in LINGUAGENS:
            raise ApiError("Linguagem inválida (python ou javascript).")
        out["linguagem"] = d["linguagem"]
    if not partial or "tipo" in d:
        if d.get("tipo") not in TIPOS:
            raise ApiError("Tipo inválido.")
        out["tipo"] = d["tipo"]
    for f in ("codigo_base", "solucao_referencia"):
        if not partial or f in d:
            out[f] = require_str(d, f, 50000, required=False)
    if not partial or "testes" in d:
        testes = d.get("testes") or []
        if not isinstance(testes, list):
            raise ApiError("Testes inválidos.")
        out["testes"] = [{"nome": str(t.get("nome") or f"Teste {i + 1}")[:200], "codigo": str(t.get("codigo", ""))[:5000]}
                         for i, t in enumerate(testes[:50]) if isinstance(t, dict) and str(t.get("codigo", "")).strip()]
    if not partial or "mutantes" in d:
        out["mutantes"] = [str(m)[:20000] for m in (d.get("mutantes") or [])[:10] if str(m).strip()]
    if not partial or "topicos" in d:
        out["topicos"] = [str(t).strip().lower()[:40] for t in (d.get("topicos") or [])[:8] if str(t).strip()]
    if not partial or "nota_maxima" in d:
        try:
            nm = float(d.get("nota_maxima"))
        except (TypeError, ValueError):
            raise ApiError("Nota máxima inválida.")
        if not 0 < nm <= 100:
            raise ApiError("A nota máxima deve estar entre 0 e 100.")
        out["nota_maxima"] = nm
    for f in ("data_entrega", "data_finalizacao"):
        if not partial or f in d:
            v = parse_date(d.get(f))
            if not v:
                raise ApiError(f"Data inválida: {f.replace('_', ' ')}.")
            out[f] = v.isoformat()
    return out


def _check_atv(a, comp):
    if a["data_finalizacao"] < a["data_entrega"]:
        raise ApiError("A data de finalização deve ser igual ou posterior à data de entrega.")
    if a["tipo"] == "implementar_funcao" and not a.get("testes"):
        raise ApiError("Defina ao menos um teste para a atividade.")
    if a["tipo"] == "escrever_testes" and not a.get("solucao_referencia"):
        raise ApiError("Atividades de escrever testes precisam de uma solução de referência.")


@api(methods=["GET", "POST"], roles=ALL)
def atividades(request, cid):
    user = request.user_doc
    c = academic.get_comp_for(user, cid, write=request.method == "POST")
    if request.method == "GET":
        atvs = list(col("atividades").find({"competencia_id": c["_id"]}).sort("data_entrega", 1))
        entregas = {}
        if user["role"] == "aluno":
            entregas = {e["atividade_id"]: e for e in col("entregas").find({"aluno_id": user["_id"], "atividade_id": {"$in": [a["_id"] for a in atvs]}})}
        else:
            for a in atvs:
                a["entregas_count"] = col("entregas").count_documents({"atividade_id": a["_id"]})
        return [_atv_out(a, user, entregas.get(a["_id"])) for a in atvs]
    if academic.status_competencia(c) == "encerrada":
        raise ApiError("Competência encerrada: não é possível criar atividades.")
    doc = _validate_atv(request.json)
    _check_atv(doc, c)
    doc.update({"competencia_id": c["_id"], "criado_por": user["_id"], "criado_em": now()})
    r = col("atividades").insert_one(doc)
    return _atv_out(col("atividades").find_one({"_id": r.inserted_id}), user)


@api(methods=["GET", "PUT", "DELETE"], roles=ALL)
def atividade(request, aid):
    user = request.user_doc
    a, c = academic.get_atividade_for(user, aid)
    if request.method == "GET":
        ent = col("entregas").find_one({"atividade_id": a["_id"], "aluno_id": user["_id"]}) if user["role"] == "aluno" else None
        out = _atv_out(a, user, ent)
        out["competencia_nome"] = c["nome"]
        return out
    if user["role"] == "aluno":
        raise ApiError("Acesso negado.", 403)
    if request.method == "DELETE":
        col("entregas").delete_many({"atividade_id": a["_id"]})
        col("notas").delete_many({"atividade_id": a["_id"]})
        col("atividades").delete_one({"_id": a["_id"]})
        return {"ok": True}
    upd = _validate_atv(request.json, partial=True)
    _check_atv({**a, **upd}, c)
    col("atividades").update_one({"_id": a["_id"]}, {"$set": upd})
    return _atv_out(col("atividades").find_one({"_id": a["_id"]}), user)


@api(methods=["POST"], roles=["aluno"])
def testar(request, aid):
    a, _ = academic.get_atividade_for(request.user_doc, aid)
    codigo = require_str(request.json, "codigo", 100000, label="código")
    return runner_client.run(a, codigo)


@api(methods=["POST"], roles=["aluno"])
def entregar(request, aid):
    user = request.user_doc
    a, c = academic.get_atividade_for(user, aid)
    hoje = today().isoformat()
    if hoje > a["data_finalizacao"]:
        raise ApiError("O prazo de finalização desta atividade já passou.")
    if academic.status_competencia(c) == "encerrada":
        raise ApiError("Competência encerrada.")
    codigo = require_str(request.json, "codigo", 100000, label="código")
    resultado = runner_client.run(a, codigo)
    sugerida = round(a["nota_maxima"] * (resultado["passed"] / resultado["total"]), 2) if resultado.get("total") else 0.0
    ent = col("entregas").find_one_and_update(
        {"atividade_id": a["_id"], "aluno_id": user["_id"]},
        {"$set": {"codigo": codigo, "enviado_em": now(), "resultado": resultado, "nota_sugerida": sugerida,
                  "competencia_id": c["_id"]},
         "$inc": {"tentativas": 1}},
        upsert=True, return_document=ReturnDocument.AFTER)
    fator, situacao = academic.fator_entrega(a, ent)
    return {"entrega": clean(ent), "situacao": situacao, "fator": fator}


@api(roles=STAFF)
def entregas_atividade(request, aid):
    a, c = academic.get_atividade_for(request.user_doc, aid)
    ents = {e["aluno_id"]: e for e in col("entregas").find({"atividade_id": a["_id"]})}
    alunos = col("users").find({"_id": {"$in": c.get("alunos", [])}}, {"nome": 1, "matricula": 1}).sort("nome", 1)
    out = []
    for al in alunos:
        e = ents.get(al["_id"])
        fator, sit = academic.fator_entrega(a, e)
        out.append({"aluno_id": str(al["_id"]), "nome": al["nome"], "matricula": al.get("matricula"),
                    "entrega": clean(e) if e else None, "situacao": sit, "fator": fator})
    return out


# ----------------------------------------------------------------------------- Notas
@api(methods=["GET", "PUT"], roles=STAFF)
def notas(request, cid):
    c = academic.get_comp_for(request.user_doc, cid)
    atvs = list(col("atividades").find({"competencia_id": c["_id"]}).sort("data_entrega", 1))
    if request.method == "PUT":
        d = request.json
        a = next((x for x in atvs if str(x["_id"]) == d.get("atividade_id")), None)
        aluno_id = oid(d.get("aluno_id"))
        if not a or aluno_id not in c.get("alunos", []):
            raise ApiError("Atividade ou aluno inválido.", 404)
        if d.get("nota") in (None, ""):
            col("notas").delete_one({"atividade_id": a["_id"], "aluno_id": aluno_id})
        else:
            try:
                n = float(d["nota"])
            except (TypeError, ValueError):
                raise ApiError("Nota inválida.")
            if not 0 <= n <= a["nota_maxima"]:
                raise ApiError(f"A nota deve estar entre 0 e {a['nota_maxima']:g}.")
            col("notas").update_one({"atividade_id": a["_id"], "aluno_id": aluno_id},
                                    {"$set": {"nota": n, "atualizado_em": now(), "atualizado_por": request.user_doc["_id"],
                                              "competencia_id": c["_id"]}}, upsert=True)
        ent = col("entregas").find_one({"atividade_id": a["_id"], "aluno_id": aluno_id})
        nota = col("notas").find_one({"atividade_id": a["_id"], "aluno_id": aluno_id})
        return {"nota_efetiva": academic.nota_efetiva(a, nota, ent), "nota": nota["nota"] if nota else None}

    aids = [a["_id"] for a in atvs]
    ents = {(e["atividade_id"], e["aluno_id"]): e for e in col("entregas").find({"atividade_id": {"$in": aids}})}
    nts = {(n["atividade_id"], n["aluno_id"]): n for n in col("notas").find({"atividade_id": {"$in": aids}})}
    alunos = list(col("users").find({"_id": {"$in": c.get("alunos", [])}}, {"nome": 1, "matricula": 1, "foto": 1}).sort("nome", 1))
    linhas = []
    for al in alunos:
        cells, total = {}, 0.0
        for a in atvs:
            e, n = ents.get((a["_id"], al["_id"])), nts.get((a["_id"], al["_id"]))
            fator, sit = academic.fator_entrega(a, e)
            ef = academic.nota_efetiva(a, n, e)
            total += ef or 0
            cells[str(a["_id"])] = {"nota": n["nota"] if n else None, "efetiva": ef, "situacao": sit, "fator": fator,
                                    "sugerida": e.get("nota_sugerida") if e else None,
                                    "testes": f"{e['resultado']['passed']}/{e['resultado']['total']}" if e and e.get("resultado") else None}
        linhas.append({"aluno_id": str(al["_id"]), "nome": al["nome"], "matricula": al.get("matricula"), "foto": al.get("foto"),
                       "notas": cells, "total": round(total, 2)})
    return {"atividades": [{"id": str(a["_id"]), "titulo": a["titulo"], "nota_maxima": a["nota_maxima"],
                            "data_entrega": a["data_entrega"], "data_finalizacao": a["data_finalizacao"]} for a in atvs],
            "total_maximo": sum(a["nota_maxima"] for a in atvs), "linhas": linhas}


@api(methods=["POST"], roles=STAFF)
def aplicar_sugeridas(request, aid):
    a, c = academic.get_atividade_for(request.user_doc, aid)
    n = 0
    for e in col("entregas").find({"atividade_id": a["_id"]}):
        if col("notas").find_one({"atividade_id": a["_id"], "aluno_id": e["aluno_id"]}) and not request.json.get("sobrescrever"):
            continue
        col("notas").update_one({"atividade_id": a["_id"], "aluno_id": e["aluno_id"]},
                                {"$set": {"nota": e.get("nota_sugerida", 0), "atualizado_em": now(),
                                          "atualizado_por": request.user_doc["_id"], "competencia_id": c["_id"]}}, upsert=True)
        n += 1
    return {"atualizadas": n}


# ----------------------------------------------------------------------------- Mensagens
def _msg_out(m, autores):
    a = autores.get(m["autor_id"], {})
    return {"id": str(m["_id"]), "texto": m["texto"], "criado_em": clean(m["criado_em"]),
            "autor": {"id": str(m["autor_id"]), "nome": a.get("nome", "?"), "role": a.get("role"), "foto": a.get("foto")},
            "parent_id": str(m["parent_id"]) if m.get("parent_id") else None}


@api(methods=["GET", "POST"], roles=ALL)
def mensagens(request, cid):
    user = request.user_doc
    c = academic.get_comp_for(user, cid)
    if request.method == "POST":
        texto = require_str(request.json, "texto", 4000, label="mensagem")
        parent = oid(request.json.get("parent_id")) if request.json.get("parent_id") else None
        if parent:
            pm = col("mensagens").find_one({"_id": parent, "competencia_id": c["_id"], "parent_id": None})
            if not pm:
                raise ApiError("Mensagem original não encontrada.", 404)
        elif user["role"] == "aluno":
            raise ApiError("Alunos podem apenas responder às mensagens do professor.", 403)
        col("mensagens").insert_one({"competencia_id": c["_id"], "autor_id": user["_id"], "texto": texto,
                                     "parent_id": parent, "criado_em": now()})
    msgs = list(col("mensagens").find({"competencia_id": c["_id"]}).sort("criado_em", 1))
    autores = {u["_id"]: u for u in col("users").find({"_id": {"$in": list({m["autor_id"] for m in msgs})}},
                                                       {"nome": 1, "role": 1, "foto": 1})}
    tops = [m for m in msgs if not m.get("parent_id")]
    out = []
    for t in reversed(tops):  # timeline: mais recente primeiro
        o = _msg_out(t, autores)
        o["respostas"] = [_msg_out(r, autores) for r in msgs if r.get("parent_id") == t["_id"]]
        out.append(o)
    return out


@api(methods=["DELETE"], roles=ALL)
def mensagem(request, mid):
    m = col("mensagens").find_one({"_id": oid(mid)}) if oid(mid) else None
    if not m:
        raise ApiError("Mensagem não encontrada.", 404)
    academic.get_comp_for(request.user_doc, str(m["competencia_id"]))
    u = request.user_doc
    if not (u["role"] in STAFF or m["autor_id"] == u["_id"]):
        raise ApiError("Acesso negado.", 403)
    col("mensagens").delete_many({"$or": [{"_id": m["_id"]}, {"parent_id": m["_id"]}]})
    return {"ok": True}


# ----------------------------------------------------------------------------- Chamada
def _chamada_out(ch, c):
    alunos = list(col("users").find({"_id": {"$in": c.get("alunos", [])}}, {"nome": 1, "matricula": 1, "foto": 1}).sort("nome", 1))
    pres = set(ch.get("presentes", []))
    return {"id": str(ch["_id"]), "data": ch["data"], "status": ch["status"], "iniciada_em": clean(ch.get("iniciada_em")),
            "finalizada_em": clean(ch.get("finalizada_em")), "total_presentes": len(pres), "total_alunos": len(alunos),
            "alunos": [{"id": str(a["_id"]), "nome": a["nome"], "matricula": a.get("matricula"), "foto": a.get("foto"),
                        "presente": a["_id"] in pres, "metodo": ch.get("metodo", {}).get(str(a["_id"]))} for a in alunos]}


@api(methods=["GET", "POST"], roles=STAFF)
def chamadas(request, cid):
    c = academic.get_comp_for(request.user_doc, cid)
    hoje = today()
    if request.method == "POST":
        d = parse_date(request.json.get("data")) or hoje
        if d > hoje:
            raise ApiError("Não é possível fazer chamada de uma data futura.")
        if not academic.is_class_day(c, d):
            raise ApiError(f"Não há aula de {c['nome']} em {d.strftime('%d/%m/%Y')}. A chamada só pode ser feita em dias de aula.")
        try:
            col("chamadas").insert_one({"competencia_id": c["_id"], "data": d.isoformat(), "status": "em_andamento",
                                        "presentes": [], "metodo": {}, "iniciada_em": now(), "iniciada_por": request.user_doc["_id"]})
        except DuplicateKeyError:
            col("chamadas").update_one({"competencia_id": c["_id"], "data": d.isoformat()}, {"$set": {"status": "em_andamento"}})
        ch = col("chamadas").find_one({"competencia_id": c["_id"], "data": d.isoformat()})
        return _chamada_out(ch, c)
    lista = list(col("chamadas").find({"competencia_id": c["_id"]}).sort("data", -1))
    aulas = academic.class_dates(c, until=hoje - timedelta(days=1))
    feitas = {ch["data"] for ch in lista}
    return {
        "pode_iniciar_hoje": academic.is_class_day(c, hoje) and academic.status_competencia(c) != "encerrada",
        "hoje": hoje.isoformat(),
        "aulas_sem_chamada": [d.isoformat() for d in aulas if d.isoformat() not in feitas][-10:],
        "chamadas": [{"id": str(ch["_id"]), "data": ch["data"], "status": ch["status"],
                      "total_presentes": len(ch.get("presentes", [])), "total_alunos": len(c.get("alunos", []))} for ch in lista],
    }


def _get_chamada(request, chid):
    ch = col("chamadas").find_one({"_id": oid(chid)}) if oid(chid) else None
    if not ch:
        raise ApiError("Chamada não encontrada.", 404)
    c = academic.get_comp_for(request.user_doc, str(ch["competencia_id"]))
    return ch, c


@api(roles=STAFF)
def chamada(request, chid):
    ch, c = _get_chamada(request, chid)
    return _chamada_out(ch, c)


MSG = {
    "verde": "{nome} identificado(a). Presença registrada!",
    "laranja": "{nome} já está com a presença registrada nesta chamada.",
    "vermelho": "Rosto não identificado: pessoa não reconhecida entre os alunos desta turma.",
}


@api(methods=["POST"], roles=STAFF)
def chamada_frame(request, chid):
    """Recebe um quadro da câmera, reconhece os rostos e marca presença automaticamente."""
    ch, c = _get_chamada(request, chid)
    if ch["status"] != "em_andamento":
        raise ApiError("Esta chamada já foi finalizada.")
    arr = face.decode_image(request.json.get("image"))
    faces = face.detect(arr)
    alunos = list(col("users").find({"_id": {"$in": c.get("alunos", [])}, "face_encodings": {"$exists": True}},
                                    {"nome": 1, "face_encodings": 1}))
    cand = [(a["_id"], a["face_encodings"]) for a in alunos]
    nomes = {a["_id"]: a["nome"] for a in alunos}
    out = []
    for box, enc in faces:
        aid, dist = face.best_match(enc, cand, settings.FACE_ATTENDANCE_TOLERANCE)
        if aid is None:
            out.append({"box": box, "status": "vermelho", "aluno": None, "mensagem": MSG["vermelho"]})
            continue
        res = col("chamadas").update_one({"_id": ch["_id"], "presentes": {"$ne": aid}},
                                         {"$push": {"presentes": aid}, "$set": {f"metodo.{aid}": "facial"}})
        status = "verde" if res.modified_count else "laranja"
        out.append({"box": box, "status": status, "aluno": {"id": str(aid), "nome": nomes[aid]},
                    "confianca": round(1 - dist, 3), "mensagem": MSG[status].format(nome=nomes[aid])})
    ch = col("chamadas").find_one({"_id": ch["_id"]})
    return {"faces": out, "total_presentes": len(ch["presentes"]), "total_alunos": len(c.get("alunos", []))}


@api(methods=["POST"], roles=STAFF)
def chamada_finalizar(request, chid):
    ch, c = _get_chamada(request, chid)
    col("chamadas").update_one({"_id": ch["_id"]}, {"$set": {"status": "finalizada", "finalizada_em": now()}})
    return _chamada_out(col("chamadas").find_one({"_id": ch["_id"]}), c)


@api(methods=["PUT"], roles=STAFF)
def chamada_presencas(request, chid):
    """Edição manual (checkbox) das presenças, durante ou depois da chamada."""
    ch, c = _get_chamada(request, chid)
    ids = [oid(x) for x in request.json.get("presentes") or []]
    if None in ids or not set(ids) <= set(c.get("alunos", [])):
        raise ApiError("Lista de presentes inválida.")
    metodo = ch.get("metodo", {})
    for i in ids:
        metodo.setdefault(str(i), "manual")
    metodo = {k: v for k, v in metodo.items() if oid(k) in ids}
    col("chamadas").update_one({"_id": ch["_id"]}, {"$set": {"presentes": ids, "metodo": metodo, "editada_em": now(),
                                                             "editada_por": request.user_doc["_id"]}})
    return _chamada_out(col("chamadas").find_one({"_id": ch["_id"]}), c)

