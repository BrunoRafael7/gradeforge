"""Regras acadêmicas: calendário de aulas, frequência, notas, situação do aluno e acesso."""
from datetime import date, datetime, time, timedelta

from .db import TZ, col, now, oid, parse_date, today
from .security import ApiError

DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]
ATRASO_FATOR = 0.7
FALTA_LIMITE = 0.25
NOTA_MINIMA = 0.6


# ----------------------------------------------------------------------------- Calendário
def status_competencia(comp, ref=None):
    ref = ref or today()
    if comp.get("encerrada") or ref > parse_date(comp["data_fim"]):
        return "encerrada"
    if ref < parse_date(comp["data_inicio"]):
        return "nao_iniciada"
    return "em_andamento"


def duracao_aula_horas(comp):
    dias = max(1, len(comp.get("dias_semana") or [1]))
    return comp.get("carga_horaria_semanal", 4) / dias


def class_dates(comp, until=None):
    ini, fim = parse_date(comp["data_inicio"]), parse_date(comp["data_fim"])
    if until:
        fim = min(fim, until)
    dias = set(comp.get("dias_semana") or [])
    out, d = [], ini
    while d <= fim:
        if d.weekday() in dias:
            out.append(d)
        d += timedelta(days=1)
    return out


def is_class_day(comp, d):
    ini, fim = parse_date(comp["data_inicio"]), parse_date(comp["data_fim"])
    return ini <= d <= fim and d.weekday() in set(comp.get("dias_semana") or [])


def session_window(comp, d):
    hh, mm = (int(x) for x in comp.get("horario_inicio", "19:00").split(":"))
    start = datetime.combine(d, time(hh, mm), tzinfo=TZ)
    end = start + timedelta(hours=duracao_aula_horas(comp))
    return start, end


def agenda(comps, d):
    items = []
    for c in comps:
        if is_class_day(c, d) and not c.get("encerrada"):
            s, e = session_window(c, d)
            items.append({"competencia_id": str(c["_id"]), "nome": c["nome"], "sala": c.get("sala", ""),
                          "inicio": s.strftime("%H:%M"), "fim": e.strftime("%H:%M")})
    return sorted(items, key=lambda x: x["inicio"])


def professor_location(prof_id, at=None):
    at = at or now()
    comps = list(col("competencias").find({"professores": prof_id, "encerrada": {"$ne": True}}))
    for c in comps:
        if is_class_day(c, at.date()):
            s, e = session_window(c, at.date())
            if s <= at <= e:
                return {"disponivel": True, "sala": c.get("sala", ""), "competencia": c["nome"],
                        "inicio": s.strftime("%H:%M"), "fim": e.strftime("%H:%M")}
    return {"disponivel": False}


def schedule_text(comp):
    dias = ", ".join(DIAS[i] for i in sorted(comp.get("dias_semana") or []))
    s, e = session_window(comp, parse_date(comp["data_inicio"]))
    return f"{dias}, das {s.strftime('%H:%M')} às {e.strftime('%H:%M')}, sala {comp.get('sala', '-')}"


# ----------------------------------------------------------------------------- Acesso
def get_comp_for(user, comp_id, write=False):
    """Busca a competência respeitando o isolamento entre professores/alunos.

    Para quem não tem acesso devolvemos 404 (não revela que a turma existe)."""
    _id = oid(comp_id)
    if not _id:
        raise ApiError("Competência não encontrada.", 404)
    q = {"_id": _id}
    if user["role"] == "professor":
        q["professores"] = user["_id"]
    elif user["role"] == "aluno":
        if write:
            raise ApiError("Acesso negado.", 403)
        q["alunos"] = user["_id"]
    comp = col("competencias").find_one(q)
    if not comp:
        raise ApiError("Competência não encontrada.", 404)
    return comp


def get_atividade_for(user, atv_id):
    atv = col("atividades").find_one({"_id": oid(atv_id)}) if oid(atv_id) else None
    if not atv:
        raise ApiError("Atividade não encontrada.", 404)
    comp = get_comp_for(user, str(atv["competencia_id"]))
    return atv, comp


# ----------------------------------------------------------------------------- Notas
def fator_entrega(atv, entrega):
    if not entrega:
        return 1.0, "sem_entrega"
    enviado = entrega["enviado_em"].astimezone(TZ).date()
    if enviado <= parse_date(atv["data_entrega"]):
        return 1.0, "no_prazo"
    if enviado <= parse_date(atv["data_finalizacao"]):
        return ATRASO_FATOR, "atrasada"
    return 0.0, "fora_do_prazo"


def nota_efetiva(atv, nota_doc, entrega):
    if not nota_doc or nota_doc.get("nota") is None:
        return None
    fator, _ = fator_entrega(atv, entrega)
    bruta = max(0.0, min(float(nota_doc["nota"]), float(atv["nota_maxima"])))
    return round(bruta * fator, 2)


def frequencia(comp, aluno_id):
    total = len(class_dates(comp))
    chamadas = list(col("chamadas").find({"competencia_id": comp["_id"], "status": "finalizada"}))
    realizadas = len(chamadas)
    faltas = sum(1 for c in chamadas if aluno_id not in c.get("presentes", []))
    limite = int(total * FALTA_LIMITE)
    return {
        "aulas_previstas": total, "aulas_realizadas": realizadas, "faltas": faltas,
        "presencas": realizadas - faltas, "limite_faltas": limite,
        "percentual_faltas": round(faltas / total, 4) if total else 0.0,
        "reprovado_por_falta": total > 0 and faltas / total > FALTA_LIMITE,
    }


def desempenho(comp, aluno_id, atividades=None):
    """Resumo das atividades de um aluno numa competência (base para ML e para telas)."""
    atividades = atividades if atividades is not None else list(col("atividades").find({"competencia_id": comp["_id"]}))
    ids = [a["_id"] for a in atividades]
    entregas = {e["atividade_id"]: e for e in col("entregas").find({"atividade_id": {"$in": ids}, "aluno_id": aluno_id})}
    notas = {n["atividade_id"]: n for n in col("notas").find({"atividade_id": {"$in": ids}, "aluno_id": aluno_id})}
    hoje = today()
    itens, soma, soma_max, vencidas, entregues, atrasadas = [], 0.0, 0.0, 0, 0, 0
    for a in atividades:
        e, n = entregas.get(a["_id"]), notas.get(a["_id"])
        fator, situacao = fator_entrega(a, e)
        ef = nota_efetiva(a, n, e)
        auto = (e or {}).get("resultado", {})
        if e:
            entregues += 1
            atrasadas += situacao == "atrasada"
        vencida = hoje > parse_date(a["data_finalizacao"])
        if vencida or ef is not None:
            soma_max += a["nota_maxima"]
            soma += ef if ef is not None else 0.0
            vencidas += 1
        itens.append({
            "atividade_id": str(a["_id"]), "titulo": a["titulo"], "topicos": a.get("topicos", []),
            "nota_maxima": a["nota_maxima"], "nota": ef, "situacao_entrega": situacao,
            "data_entrega": a["data_entrega"], "data_finalizacao": a["data_finalizacao"],
            "testes_ok": auto.get("passed"), "testes_total": auto.get("total"),
            "erros": auto.get("tipos_erro", []), "vencida": vencida, "entregue": bool(e),
        })
    return {
        "itens": itens, "pontos": round(soma, 2), "pontos_possiveis": round(soma_max, 2),
        "aproveitamento": round(soma / soma_max, 4) if soma_max else None,
        "entregues": entregues, "atrasadas": atrasadas, "avaliadas": vencidas, "total_atividades": len(atividades),
    }


def progresso_tempo(comp):
    ini, fim = parse_date(comp["data_inicio"]), parse_date(comp["data_fim"])
    total = max(1, (fim - ini).days)
    return max(0.0, min(1.0, (today() - ini).days / total))


def situacao_final(comp, aluno_id):
    freq = frequencia(comp, aluno_id)
    des = desempenho(comp, aluno_id)
    st = status_competencia(comp)
    if freq["reprovado_por_falta"]:
        return "reprovado_por_falta", freq, des
    if st != "encerrada":
        return "cursando", freq, des
    aprov = des["aproveitamento"] or 0
    return ("aprovado" if aprov >= NOTA_MINIMA else "reprovado_por_nota"), freq, des


def to_date_str(d: date):
    return d.isoformat()
