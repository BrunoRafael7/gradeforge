"""Cliente Ollama (Gemma 4 12B) e prompts do assistente do professor."""
import json
import logging
import re

import requests
from django.conf import settings

from .security import ApiError

log = logging.getLogger(__name__)
_THOUGHT = re.compile(r"<\|?channel\|?>thought.*?<\|?channel\|?>", re.S)


def chat(messages, json_mode=False, temperature=0.3, max_tokens=2048):
    payload = {
        "model": settings.OLLAMA_MODEL, "messages": messages, "stream": False, "think": False,
        "options": {"temperature": temperature, "num_predict": max_tokens, "num_ctx": 8192},
    }
    if json_mode:
        payload["format"] = "json"
    try:
        r = requests.post(f"{settings.OLLAMA_URL}/api/chat", json=payload, timeout=settings.OLLAMA_TIMEOUT)
        r.raise_for_status()
    except requests.RequestException as e:
        log.warning("Ollama indisponível: %s", e)
        raise ApiError("A IA está indisponível no momento (o modelo pode ainda estar sendo baixado).", 503)
    content = r.json().get("message", {}).get("content", "")
    return _THOUGHT.sub("", content).strip()


def chat_json(messages, **kw):
    raw = chat(messages, json_mode=True, **kw)
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        m = re.search(r"\{.*\}", raw, re.S)
        if m:
            try:
                return json.loads(m.group(0))
            except json.JSONDecodeError:
                pass
    raise ApiError("A IA retornou uma resposta em formato inesperado. Tente novamente.", 502)


def status():
    try:
        r = requests.get(f"{settings.OLLAMA_URL}/api/tags", timeout=5)
        names = [m["name"] for m in r.json().get("models", [])]
        return {"online": True, "modelo": settings.OLLAMA_MODEL, "modelo_pronto": settings.OLLAMA_MODEL in names}
    except Exception:  # noqa: BLE001
        return {"online": False, "modelo": settings.OLLAMA_MODEL, "modelo_pronto": False}


# ----------------------------------------------------------------------------- Professor
FORMATO_TESTES = {
    "python": ("Cada teste é um trecho Python com assert, ex.: \"assert soma(2, 3) == 5\". "
               "Os testes rodam no mesmo namespace do código do aluno."),
    "javascript": ("Cada teste é um trecho JavaScript usando o módulo assert já disponível, ex.: "
                   "\"assert.strictEqual(soma(2, 3), 5)\". Funções do aluno estão no escopo global."),
}

SYSTEM_PROFESSOR = """Você é um assistente pedagógico de programação de uma universidade brasileira.
Ajuda professores a elaborar atividades práticas. As atividades SEMPRE seguem um destes formatos:
- "implementar_funcao": o aluno recebe parte do código pronto e deve implementar UMA função que o complementa.
- "escrever_testes": o aluno recebe uma função pronta e deve escrever testes (asserts) para ela.
Responda sempre em português do Brasil e SOMENTE com JSON válido, sem markdown."""


def gerar_atividade(descricao, linguagem, tipo):
    schema = {
        "titulo": "string curta",
        "enunciado": "texto em markdown explicando o que o aluno deve fazer",
        "codigo_base": "código entregue ao aluno (com a função a implementar como stub ou a função pronta a ser testada)",
        "solucao_referencia": "código completo e correto (oculto do aluno)",
        "mutantes": ["para escrever_testes: 2 a 4 versões com bugs sutis da função; para implementar_funcao: lista vazia"],
        "testes": [{"nome": "descrição curta", "codigo": "trecho de teste"}],
        "topicos": ["2 a 4 tópicos de programação, ex.: laços, listas, recursão, strings, testes unitários"],
    }
    user = (f"Linguagem: {linguagem}\nTipo da atividade: {tipo}\nDescrição do professor:\n{descricao}\n\n"
            f"Formato dos testes: {FORMATO_TESTES[linguagem]}\n"
            "Gere de 5 a 8 testes cobrindo casos normais e de borda. Para 'escrever_testes', os testes que você gerar "
            "servem de gabarito do professor.\nRetorne um JSON com exatamente estas chaves:\n"
            + json.dumps(schema, ensure_ascii=False))
    data = chat_json([{"role": "system", "content": SYSTEM_PROFESSOR}, {"role": "user", "content": user}],
                     temperature=0.4, max_tokens=3000)
    return _normalize_atividade(data)


def gerar_testes(descricao, linguagem, codigo_base, solucao="", quantidade=6):
    user = (f"Linguagem: {linguagem}\nDescrição da atividade:\n{descricao}\n\nCódigo base:\n{codigo_base}\n\n"
            f"Solução de referência (pode estar vazia):\n{solucao}\n\nFormato: {FORMATO_TESTES[linguagem]}\n"
            f"Gere {quantidade} casos de teste (normais e de borda). Retorne JSON: "
            '{"testes": [{"nome": "...", "codigo": "..."}]}')
    data = chat_json([{"role": "system", "content": SYSTEM_PROFESSOR}, {"role": "user", "content": user}],
                     temperature=0.3)
    return _normalize_testes(data.get("testes"))


def melhorar_enunciado(descricao, linguagem, tipo):
    user = (f"Reescreva e melhore o enunciado abaixo para uma atividade do tipo {tipo} em {linguagem}, "
            "deixando claro: objetivo, assinatura da função, exemplos de entrada/saída e critérios de avaliação.\n\n"
            f"{descricao}\n\nRetorne JSON: {{\"enunciado\": \"...\", \"sugestoes\": [\"...\"]}}")
    data = chat_json([{"role": "system", "content": SYSTEM_PROFESSOR}, {"role": "user", "content": user}])
    return {"enunciado": str(data.get("enunciado", "")), "sugestoes": [str(s) for s in data.get("sugestoes", [])][:8]}


def _normalize_testes(testes):
    out = []
    for i, t in enumerate(testes or []):
        if isinstance(t, str):
            t = {"nome": f"Teste {i + 1}", "codigo": t}
        if isinstance(t, dict) and str(t.get("codigo", "")).strip():
            out.append({"nome": str(t.get("nome") or f"Teste {i + 1}")[:200], "codigo": str(t["codigo"])[:4000]})
    return out[:30]


def _normalize_atividade(d):
    return {
        "titulo": str(d.get("titulo", ""))[:200],
        "enunciado": str(d.get("enunciado", "")),
        "codigo_base": str(d.get("codigo_base", "")),
        "solucao_referencia": str(d.get("solucao_referencia", "")),
        "mutantes": [str(m) for m in (d.get("mutantes") or []) if str(m).strip()][:6],
        "testes": _normalize_testes(d.get("testes")),
        "topicos": [str(t).lower()[:40] for t in (d.get("topicos") or [])][:6],
    }


def dicas_personalizadas(nome, dificuldades, erros):
    user = ("Você é um tutor de programação. Escreva dicas práticas, curtas e motivadoras (no máximo 6 itens) para o aluno "
            f"{nome}, considerando as dificuldades por tópico {json.dumps(dificuldades, ensure_ascii=False)} e os erros "
            f"frequentes {json.dumps(erros, ensure_ascii=False)}. Retorne JSON: {{\"dicas\": [\"...\"]}}")
    data = chat_json([{"role": "user", "content": user}], temperature=0.5)
    return [str(x) for x in data.get("dicas", [])][:6]
