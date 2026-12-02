"""Modelo 1: probabilidade de reprovação na competência (rede neural MLP do scikit-learn).

Sem histórico real no início, o modelo é treinado com dados sintéticos gerados a partir
das regras da instituição (aprovação >= 60% e faltas <= 25%). Quando houver competências
encerradas, o admin pode retreinar combinando dados reais + sintéticos.
"""
import threading

import joblib
import numpy as np
import pandas as pd
from django.conf import settings
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from .. import academic
from ..db import col, parse_date, today

FEATURES = ["aproveitamento", "taxa_entrega", "taxa_atraso", "taxa_faltas", "uso_limite_faltas",
            "progresso_tempo", "testes_frac", "tem_notas"]
_PATH = settings.MODEL_DIR / "risco_reprovacao.joblib"
_lock = threading.Lock()
_model = None


def synthetic(n=6000, seed=42):
    rng = np.random.default_rng(seed)
    ability = rng.beta(5, 2.5, n)
    engagement = rng.beta(5, 2, n)
    attendance = rng.beta(9, 1.6, n)
    p = rng.uniform(0.05, 1.0, n)
    final_aprov = np.clip(0.75 * ability + 0.25 * engagement + rng.normal(0, 0.07, n), 0, 1)
    final_falta = np.clip(1 - attendance + rng.normal(0, 0.04, n), 0, 1)
    y = ((final_aprov < academic.NOTA_MINIMA) | (final_falta > academic.FALTA_LIMITE)).astype(int)
    noise = 1 - p
    X = pd.DataFrame({
        "aproveitamento": np.clip(final_aprov + rng.normal(0, 0.22 * noise + 0.02, n), 0, 1),
        "taxa_entrega": np.clip(engagement + rng.normal(0, 0.1, n), 0, 1),
        "taxa_atraso": np.clip((1 - engagement) * 0.6 + rng.normal(0, 0.1, n), 0, 1),
        "taxa_faltas": np.clip(final_falta + rng.normal(0, 0.12 * noise, n), 0, 1),
        "progresso_tempo": p,
        "testes_frac": np.clip(ability + rng.normal(0, 0.12, n), 0, 1),
        "tem_notas": (rng.uniform(0, 1, n) < np.clip(p * 1.5, 0, 1)).astype(float),
    })
    X["uso_limite_faltas"] = np.clip(X["taxa_faltas"] * p / academic.FALTA_LIMITE, 0, 2)
    X.loc[X["tem_notas"] == 0, "aproveitamento"] = 0.7
    return X[FEATURES], y


def build():
    return Pipeline([
        ("scaler", StandardScaler()),
        ("mlp", MLPClassifier(hidden_layer_sizes=(32, 16), activation="relu", alpha=1e-3,
                              early_stopping=True, max_iter=800, random_state=7)),
    ])


def train(extra_X=None, extra_y=None):
    global _model
    X, y = synthetic()
    if extra_X is not None and len(extra_X):
        X = pd.concat([X, extra_X[FEATURES]], ignore_index=True)
        y = np.concatenate([y, extra_y])
    m = build().fit(X, y)
    joblib.dump(m, _PATH)
    _model = m
    return {"amostras": int(len(X)), "acuracia_treino": round(float(m.score(X, y)), 4)}


def model():
    global _model
    with _lock:
        if _model is None:
            if _PATH.exists():
                _model = joblib.load(_PATH)
            else:
                train()
    return _model


def features_for(comp, aluno_id):
    des = academic.desempenho(comp, aluno_id)
    freq = academic.frequencia(comp, aluno_id)
    hoje = today()
    devidas = [i for i in des["itens"] if hoje > parse_date(i["data_entrega"])]
    entregues_devidas = sum(1 for i in devidas if i["entregue"])
    testes = [i["testes_ok"] / i["testes_total"] for i in des["itens"] if i.get("testes_total")]
    prog = academic.progresso_tempo(comp)
    tem_notas = des["aproveitamento"] is not None
    taxa_faltas = freq["faltas"] / freq["aulas_realizadas"] if freq["aulas_realizadas"] else 0.0
    f = {
        "aproveitamento": des["aproveitamento"] if tem_notas else 0.7,
        "taxa_entrega": entregues_devidas / len(devidas) if devidas else 1.0,
        "taxa_atraso": des["atrasadas"] / des["entregues"] if des["entregues"] else 0.0,
        "taxa_faltas": taxa_faltas,
        "uso_limite_faltas": min(2.0, freq["faltas"] / max(1, freq["aulas_previstas"] * academic.FALTA_LIMITE)),
        "progresso_tempo": prog,
        "testes_frac": float(np.mean(testes)) if testes else 0.7,
        "tem_notas": float(tem_notas),
    }
    return f, des, freq


def explain(f, freq):
    motivos = []
    if freq["reprovado_por_falta"]:
        motivos.append("Limite de 25% de faltas ultrapassado.")
    elif f["uso_limite_faltas"] >= 0.7:
        motivos.append("Você já usou boa parte do limite de faltas permitido.")
    if f["tem_notas"] and f["aproveitamento"] < 0.6:
        motivos.append("Aproveitamento nas atividades abaixo de 60%.")
    if f["taxa_entrega"] < 0.8:
        motivos.append("Há atividades que não foram entregues.")
    if f["taxa_atraso"] > 0.3:
        motivos.append("Muitas entregas com atraso (valem só 70%).")
    if f["testes_frac"] < 0.6:
        motivos.append("Muitos testes automáticos falhando nas entregas.")
    if not motivos:
        motivos.append("Bom ritmo de entregas, notas e frequência.")
    return motivos


def predict(comp, aluno_id):
    f, des, freq = features_for(comp, aluno_id)
    if freq["reprovado_por_falta"]:
        prob = 1.0
    else:
        prob = float(model().predict_proba(pd.DataFrame([f])[FEATURES])[0, 1])
    if prob < 0.3:
        nivel, rotulo = "bem", "Indo bem"
    elif prob < 0.6:
        nivel, rotulo = "atencao", "Atenção"
    else:
        nivel, rotulo = "risco", "Risco alto de reprovação"
    return {"probabilidade_reprovacao": round(prob, 4), "nivel": nivel, "rotulo": rotulo,
            "fatores": explain(f, freq), "features": {k: round(v, 3) for k, v in f.items()},
            "frequencia": freq, "desempenho": des}


def retrain_with_history():
    """Usa competências encerradas como dados reais rotulados."""
    rows, labels = [], []
    for comp in col("competencias").find({}):
        if academic.status_competencia(comp) != "encerrada":
            continue
        for aid in comp.get("alunos", []):
            f, _, _ = features_for(comp, aid)
            sit, _, _ = academic.situacao_final(comp, aid)
            rows.append(f)
            labels.append(0 if sit == "aprovado" else 1)
    extra = pd.DataFrame(rows) if rows else None
    info = train(extra, np.array(labels) if rows else None)
    info["amostras_reais"] = len(rows)
    return info
