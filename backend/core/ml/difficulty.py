"""Modelo 2: identifica as maiores dificuldades do aluno por tópico (regressão logística).

Cada atividade possui tópicos (ex.: "laços", "recursão", "testes unitários"). Para cada
par (aluno, tópico) extraímos características das entregas e o classificador estima a
probabilidade de o tópico ser uma dificuldade. Os tipos de erro dos testes automáticos
(AssertionError, IndexError, Timeout...) complementam as dicas.
"""
import threading
from collections import Counter, defaultdict

import joblib
import numpy as np
import pandas as pd
from django.conf import settings
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

FEATURES = ["nota_media", "falha_testes", "nao_entregue", "atraso", "n_atividades"]
_PATH = settings.MODEL_DIR / "dificuldades.joblib"
_lock = threading.Lock()
_model = None

DICAS_TOPICO = {
    "laço": "Simule o laço no papel anotando o valor das variáveis a cada iteração; cuidado com o primeiro e o último elemento.",
    "lista": "Revise indexação, fatiamento e métodos de lista; teste listas vazias e com um único elemento.",
    "string": "Pratique métodos de string (split, join, strip, lower) e lembre-se de que strings são imutáveis.",
    "recurs": "Defina primeiro o caso base e garanta que cada chamada recursiva se aproxima dele.",
    "condic": "Escreva a tabela de casos (if/elif/else) antes de codificar e verifique os limites (>, >=).",
    "função": "Confirme a assinatura pedida (nome, parâmetros e retorno) e evite usar print no lugar de return.",
    "funç": "Confirme a assinatura pedida (nome, parâmetros e retorno) e evite usar print no lugar de return.",
    "teste": "Para escrever testes, cubra casos normais, de borda (vazio, zero, negativo) e entradas inválidas.",
    "dicion": "Revise acesso com get(), iteração com items() e tratamento de chaves inexistentes.",
    "objeto": "Revise classes, __init__, atributos de instância e métodos; desenhe o objeto antes de codificar.",
    "classe": "Revise classes, __init__, atributos de instância e métodos; desenhe o objeto antes de codificar.",
    "ordena": "Estude algoritmos de ordenação passo a passo e compare com sorted()/sort() para validar.",
    "matriz": "Use laços aninhados com nomes claros (linha, coluna) e verifique as dimensões.",
    "array": "Revise percursos, map/filter/reduce e índices fora do intervalo.",
    "async": "Revise Promises/async-await e garanta que você retorna (ou aguarda) a Promise.",
}
DICAS_ERRO = {
    "AssertionError": "Sua função roda, mas devolve valores diferentes do esperado: compare saída e esperado caso a caso.",
    "IndexError": "Acesso fora dos limites da lista: verifique índices e listas vazias.",
    "KeyError": "Chave inexistente no dicionário: use get() ou verifique 'in' antes.",
    "TypeError": "Tipos incompatíveis: confira os tipos dos parâmetros e do retorno.",
    "NameError": "Nome não definido: verifique se a função tem exatamente o nome pedido.",
    "ReferenceError": "Nome não definido: verifique se a função tem exatamente o nome pedido.",
    "ZeroDivisionError": "Divisão por zero: trate o caso de entrada vazia ou zero.",
    "Timeout": "Execução demorou demais: procure laços infinitos ou recursão sem caso base.",
    "RecursionError": "Recursão sem fim: revise o caso base.",
    "SyntaxError": "Erro de sintaxe: rode o código localmente antes de enviar.",
}


def synthetic(n=5000, seed=11):
    rng = np.random.default_rng(seed)
    skill = rng.beta(4, 2.5, n)
    k = rng.integers(1, 7, n)
    noise = 0.25 / np.sqrt(k)
    X = pd.DataFrame({
        "nota_media": np.clip(skill + rng.normal(0, noise, n), 0, 1),
        "falha_testes": np.clip(1 - skill + rng.normal(0, noise, n), 0, 1),
        "nao_entregue": np.clip((1 - skill) * 0.4 + rng.normal(0, 0.12, n), 0, 1),
        "atraso": np.clip((1 - skill) * 0.4 + rng.normal(0, 0.15, n), 0, 1),
        "n_atividades": np.log1p(k),
    })
    y = (skill < 0.55).astype(int)
    return X[FEATURES], y


def train():
    global _model
    X, y = synthetic()
    m = Pipeline([("scaler", StandardScaler()), ("lr", LogisticRegression(C=1.0, max_iter=500))]).fit(X, y)
    joblib.dump(m, _PATH)
    _model = m
    return {"amostras": int(len(X)), "acuracia_treino": round(float(m.score(X, y)), 4)}


def model():
    global _model
    with _lock:
        if _model is None:
            _model = joblib.load(_PATH) if _PATH.exists() else None
            if _model is None:
                train()
    return _model


def dica_topico(topico):
    t = topico.lower()
    for chave, dica in DICAS_TOPICO.items():
        if chave in t:
            return dica
    return f"Refaça exercícios de '{topico}' começando pelos mais simples e peça feedback ao professor."


def analyze(itens):
    """itens: lista vinda de academic.desempenho()['itens'] (de uma ou mais competências)."""
    por_topico = defaultdict(list)
    erros = Counter()
    for it in itens:
        if not (it["vencida"] or it["entregue"] or it["nota"] is not None):
            continue
        for t in it.get("topicos") or ["geral"]:
            por_topico[t.strip().lower()].append(it)
        erros.update(it.get("erros") or [])
    if not por_topico:
        return {"dificuldades": [], "pontos_fortes": [], "erros_frequentes": [], "mensagem":
                "Ainda não há atividades suficientes para analisar suas dificuldades."}
    rows, nomes = [], []
    for t, lst in por_topico.items():
        notas = [(i["nota"] or 0) / i["nota_maxima"] for i in lst
                 if i["nota_maxima"] and (i["nota"] is not None or (i["vencida"] and not i["entregue"]))]
        testes = [1 - i["testes_ok"] / i["testes_total"] for i in lst if i.get("testes_total")]
        rows.append({
            "nota_media": float(np.mean(notas)) if notas else 0.6,
            "falha_testes": float(np.mean(testes)) if testes else 0.4,
            "nao_entregue": float(np.mean([0 if i["entregue"] else 1 for i in lst])),
            "atraso": float(np.mean([1 if i["situacao_entrega"] == "atrasada" else 0 for i in lst])),
            "n_atividades": float(np.log1p(len(lst))),
        })
        nomes.append(t)
    X = pd.DataFrame(rows)[FEATURES]
    probs = model().predict_proba(X)[:, 1]
    ranking = sorted(zip(nomes, probs, rows), key=lambda x: -x[1])
    dificuldades = [{"topico": t, "probabilidade": round(float(p), 3), "indicadores": {k: round(v, 2) for k, v in r.items()},
                     "dica": dica_topico(t)} for t, p, r in ranking if p >= 0.45]
    fortes = [t for t, p, _ in ranking if p < 0.25]
    erros_freq = [{"tipo": e, "ocorrencias": c, "dica": DICAS_ERRO.get(e, "Leia a mensagem de erro com atenção.")}
                  for e, c in erros.most_common(5)]
    return {"dificuldades": dificuldades, "pontos_fortes": fortes, "erros_frequentes": erros_freq,
            "topicos_analisados": [{"topico": t, "probabilidade": round(float(p), 3)} for t, p, _ in ranking]}
