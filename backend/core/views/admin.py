"""Visão do administrador: cadastro de usuários (matrícula), competências, alocação e importação."""
import re

from django.contrib.auth.hashers import make_password
from django.http import HttpResponse
from pymongo.errors import DuplicateKeyError

from .. import academic, face, importers
from ..db import clean, col, now, oid, parse_date
from ..ml import difficulty, risk
from ..security import ApiError, api, require_str, validate_password
from .auth import public_user

ADMIN = ["admin"]
HORA_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


# ----------------------------------------------------------------------------- Usuários
def _user_out(u):
    out = public_user(u)
    out.update({"identidade": u.get("identidade"), "ativo": u.get("ativo", True), "criado_em": clean(u.get("criado_em"))})
    return out


@api(methods=["GET", "POST"], roles=ADMIN)
def usuarios(request):
    if request.method == "GET":
        q = {}
        role = request.GET.get("role")
        if role in ("admin", "professor", "aluno"):
            q["role"] = role
        busca = request.GET.get("q", "").strip()
        if busca:
            rx = {"$regex": re.escape(busca[:60]), "$options": "i"}
            q["$or"] = [{"nome": rx}, {"matricula": rx}, {"username": rx}]
        return [_user_out(u) for u in col("users").find(q).sort("nome", 1)]

    d = request.json
    role = d.get("role")
    if role not in ("admin", "professor", "aluno"):
        raise ApiError("Papel inválido.")
    nome = require_str(d, "nome", 150, label="nome completo")
    senha = validate_password(d.get("senha"))
    doc = {"role": role, "nome": nome, "email": require_str(d, "email", 150, required=False),
           "password_hash": make_password(senha), "ativo": True, "criado_em": now(), "token_version": 0}
    if role == "aluno":
        mat = require_str(d, "matricula", 20, label="matrícula")
        if not re.fullmatch(r"\d{6,12}", mat):
            raise ApiError("Matrícula deve conter de 6 a 12 dígitos.")
        doc.update({"matricula": mat, "username": mat, "identidade": require_str(d, "identidade", 30, label="identidade")})
    else:
        doc["username"] = require_str(d, "username", 50, label="usuário").lower()
        if not re.fullmatch(r"[a-z0-9._-]{3,50}", doc["username"]):
            raise ApiError("Usuário deve ter 3+ caracteres (letras minúsculas, números, . _ -).")
    fotos = d.get("fotos") or []
    if role in ("aluno", "professor") and not fotos:
        raise ApiError("É obrigatório tirar ao menos uma foto do rosto para o reconhecimento facial.")
    if fotos:
        doc["face_encodings"] = face.enroll(fotos)
        doc["foto"] = face.thumbnail_b64(fotos[0])
    try:
        r = col("users").insert_one(doc)
    except DuplicateKeyError:
        raise ApiError("Já existe um usuário com esta matrícula/usuário.", 409)
    return _user_out(col("users").find_one({"_id": r.inserted_id}))


@api(methods=["GET", "PUT", "DELETE"], roles=ADMIN)
def usuario(request, uid):
    u = col("users").find_one({"_id": oid(uid)}) if oid(uid) else None
    if not u:
        raise ApiError("Usuário não encontrado.", 404)
    if request.method == "GET":
        return _user_out(u)
    if request.method == "DELETE":
        if u["_id"] == request.user_doc["_id"]:
            raise ApiError("Você não pode remover a si mesmo.")
        col("users").delete_one({"_id": u["_id"]})
        col("competencias").update_many({}, {"$pull": {"alunos": u["_id"], "professores": u["_id"]}})
        col("refresh_tokens").delete_many({"user_id": u["_id"]})
        return {"ok": True}
    d, upd = request.json, {}
    for f, mx in (("nome", 150), ("email", 150), ("identidade", 30)):
        if f in d:
            upd[f] = require_str(d, f, mx, required=f == "nome")
    if "ativo" in d:
        upd["ativo"] = bool(d["ativo"])
    if d.get("senha"):
        upd["password_hash"] = make_password(validate_password(d["senha"]))
    if d.get("fotos"):
        upd["face_encodings"] = face.enroll(d["fotos"])
        upd["foto"] = face.thumbnail_b64(d["fotos"][0])
    inc = {"token_version": 1} if ("password_hash" in upd or upd.get("ativo") is False or "face_encodings" in upd) else {}
    col("users").update_one({"_id": u["_id"]}, {"$set": upd, **({"$inc": inc} if inc else {})})
    return _user_out(col("users").find_one({"_id": u["_id"]}))


# ----------------------------------------------------------------------------- Competências
def _validate_comp(d, partial=False):
    out = {}
    if not partial or "nome" in d:
        out["nome"] = require_str(d, "nome", 150)
    if not partial or "resumo" in d:
        out["resumo"] = require_str(d, "resumo", 3000, label="resumo do que o aluno irá aprender")
    for f in ("data_inicio", "data_fim"):
        if not partial or f in d:
            v = parse_date(d.get(f))
            if not v:
                raise ApiError(f"Data inválida: {f}.")
            out[f] = v.isoformat()
    if "data_inicio" in out and "data_fim" in out and out["data_fim"] < out["data_inicio"]:
        raise ApiError("A data de fim deve ser posterior à data de início.")
    if not partial or "dias_semana" in d:
        dias = d.get("dias_semana")
        if not isinstance(dias, list) or not dias or not all(isinstance(x, int) and 0 <= x <= 6 for x in dias):
            raise ApiError("Selecione os dias da semana das aulas.")
        out["dias_semana"] = sorted(set(dias))
    if not partial or "carga_horaria_semanal" in d:
        if d.get("carga_horaria_semanal") not in (2, 4):
            raise ApiError("A carga horária semanal deve ser 2 ou 4 horas.")
        out["carga_horaria_semanal"] = d["carga_horaria_semanal"]
    if not partial or "horario_inicio" in d:
        h = d.get("horario_inicio", "")
        if not isinstance(h, str) or not HORA_RE.match(h):
            raise ApiError("Horário de início inválido (HH:MM).")
        out["horario_inicio"] = h
    if not partial or "sala" in d:
        out["sala"] = require_str(d, "sala", 50)
    if "professores" in d:
        ids = [oid(x) for x in d.get("professores") or []]
        if None in ids or col("users").count_documents({"_id": {"$in": ids}, "role": "professor"}) != len(ids):
            raise ApiError("Professor inválido.")
        out["professores"] = ids
    if "encerrada" in d:
        out["encerrada"] = bool(d["encerrada"])
    return out


def comp_out(c, detalhado=False):
    out = clean({k: v for k, v in c.items() if k not in ("alunos",)})
    out["status"] = academic.status_competencia(c)
    out["total_alunos"] = len(c.get("alunos", []))
    out["horario_texto"] = academic.schedule_text(c)
    out["duracao_aula_horas"] = academic.duracao_aula_horas(c)
    profs = col("users").find({"_id": {"$in": c.get("professores", [])}}, {"nome": 1, "foto": 1})
    out["professores_info"] = [{"id": str(p["_id"]), "nome": p["nome"], "foto": p.get("foto")} for p in profs]
    if detalhado:
        out["alunos"] = [str(a) for a in c.get("alunos", [])]
    return out


@api(methods=["GET", "POST"], roles=ADMIN)
def competencias(request):
    if request.method == "GET":
        return [comp_out(c) for c in col("competencias").find().sort("data_inicio", -1)]
    doc = _validate_comp(request.json)
    doc.setdefault("professores", [])
    doc.update({"alunos": [], "encerrada": False, "criado_em": now()})
    r = col("competencias").insert_one(doc)
    return comp_out(col("competencias").find_one({"_id": r.inserted_id}), True)


@api(methods=["GET", "PUT", "DELETE"], roles=ADMIN)
def competencia(request, cid):
    c = col("competencias").find_one({"_id": oid(cid)}) if oid(cid) else None
    if not c:
        raise ApiError("Competência não encontrada.", 404)
    if request.method == "GET":
        return comp_out(c, True)
    if request.method == "DELETE":
        atvs = [a["_id"] for a in col("atividades").find({"competencia_id": c["_id"]}, {"_id": 1})]
        col("entregas").delete_many({"atividade_id": {"$in": atvs}})
        col("notas").delete_many({"atividade_id": {"$in": atvs}})
        col("atividades").delete_many({"competencia_id": c["_id"]})
        for name in ("chamadas", "mensagens"):
            col(name).delete_many({"competencia_id": c["_id"]})
        col("competencias").delete_one({"_id": c["_id"]})
        return {"ok": True}
    upd = _validate_comp(request.json, partial=True)
    merged = {**c, **upd}
    if merged["data_fim"] < merged["data_inicio"]:
        raise ApiError("A data de fim deve ser posterior à data de início.")
    col("competencias").update_one({"_id": c["_id"]}, {"$set": upd})
    return comp_out(col("competencias").find_one({"_id": c["_id"]}), True)


@api(methods=["POST"], roles=ADMIN)
def competencia_alunos(request, cid):
    """Adiciona/remove alunos marcados na lista. Só alunos matriculados (role=aluno)."""
    c = col("competencias").find_one({"_id": oid(cid)}) if oid(cid) else None
    if not c:
        raise ApiError("Competência não encontrada.", 404)
    ids = [oid(x) for x in request.json.get("ids") or []]
    if not ids or None in ids:
        raise ApiError("Selecione ao menos um aluno.")
    validos = [u["_id"] for u in col("users").find({"_id": {"$in": ids}, "role": "aluno", "ativo": True}, {"_id": 1})]
    if len(validos) != len(ids):
        raise ApiError("Só é possível adicionar alunos matriculados na universidade.")
    if request.json.get("acao") == "remover":
        col("competencias").update_one({"_id": c["_id"]}, {"$pull": {"alunos": {"$in": validos}}})
    else:
        col("competencias").update_one({"_id": c["_id"]}, {"$addToSet": {"alunos": {"$each": validos}}})
    return comp_out(col("competencias").find_one({"_id": c["_id"]}), True)


@api(methods=["POST"], roles=ADMIN)
def competencia_importar(request, cid):
    c = col("competencias").find_one({"_id": oid(cid)}) if oid(cid) else None
    if not c:
        raise ApiError("Competência não encontrada.", 404)
    f = request.FILES.get("arquivo")
    if not f:
        raise ApiError("Envie um arquivo .json, .docx ou .pdf.")
    entries = importers.parse(f.name, f.read())
    alunos = list(col("users").find({"role": "aluno", "ativo": True}, {"nome": 1, "matricula": 1}))
    ids, rel = importers.match(entries, alunos)
    ja = set(c.get("alunos", []))
    rel["ja_na_turma"] = sum(1 for i in ids if i in ja)
    rel["total_linhas"] = len(entries)
    if request.POST.get("confirmar") == "true" and ids:
        col("competencias").update_one({"_id": c["_id"]}, {"$addToSet": {"alunos": {"$each": ids}}})
        rel["adicionados"] = len([i for i in ids if i not in ja])
    return rel


@api(roles=ADMIN)
def importar_exemplo(request):
    fmt = request.GET.get("formato", "json")
    if request.GET.get("visualizar") == "1":
        return {"json": importers.EXEMPLO_JSON, "linhas": importers.EXEMPLO_LINHAS}
    content, ctype, fname = importers.exemplo(fmt)
    resp = HttpResponse(content, content_type=ctype)
    resp["Content-Disposition"] = f'attachment; filename="{fname}"'
    return resp


# ----------------------------------------------------------------------------- Outros
@api(roles=ADMIN)
def stats(request):
    comps = list(col("competencias").find())
    return {
        "alunos": col("users").count_documents({"role": "aluno"}),
        "professores": col("users").count_documents({"role": "professor"}),
        "admins": col("users").count_documents({"role": "admin"}),
        "competencias": len(comps),
        "em_andamento": sum(1 for c in comps if academic.status_competencia(c) == "em_andamento"),
        "atividades": col("atividades").count_documents({}),
        "sem_rosto": col("users").count_documents({"role": {"$in": ["aluno", "professor"]}, "face_encodings": {"$exists": False}}),
    }


@api(methods=["POST"], roles=ADMIN)
def retreinar(request):
    return {"risco": risk.retrain_with_history(), "dificuldades": difficulty.train()}
