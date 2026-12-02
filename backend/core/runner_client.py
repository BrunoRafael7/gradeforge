"""Cliente do serviço 'runner' (sandbox isolada, sem rede) que executa o código dos alunos."""
import requests
from django.conf import settings

from .security import ApiError


def run(atividade, codigo_aluno):
    payload = {
        "linguagem": atividade["linguagem"], "tipo": atividade["tipo"], "codigo_aluno": codigo_aluno,
        "testes": atividade.get("testes", []), "solucao_referencia": atividade.get("solucao_referencia", ""),
        "mutantes": atividade.get("mutantes", []),
    }
    try:
        r = requests.post(f"{settings.RUNNER_URL}/run", json=payload, timeout=60)
        r.raise_for_status()
        return r.json()
    except requests.RequestException:
        raise ApiError("O executor de testes está indisponível. Tente novamente.", 503)
