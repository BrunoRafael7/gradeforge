"""Cria dados de exemplo: 1 admin, 1 professor, 1 competência e 30 alunos matriculados.

Idempotente: não duplica nada se já existir. Use --reset para recriar do zero.
Os usuários de exemplo não têm foto; no primeiro login web (após a senha) o rosto é
cadastrado se FACE_BOOTSTRAP_ENROLL=true. Em produção cadastre as fotos pelo admin.
"""
import random
from datetime import timedelta

from django.contrib.auth.hashers import make_password
from django.core.management.base import BaseCommand

from core import academic
from core.db import col, db, ensure_indexes, now, today
from core.ml import difficulty, risk

NOMES = ["Ana Beatriz Souza", "Bruno Henrique Alves", "Carlos Eduardo Lima", "Daniela Ferreira Rocha", "Eduardo Martins Costa",
         "Fernanda Oliveira Santos", "Gabriel Pereira Nunes", "Helena Ribeiro Dias", "Igor Carvalho Mendes", "Juliana Araújo Pinto",
         "Kaique Barbosa Teixeira", "Larissa Gomes Moreira", "Mateus Cardoso Freitas", "Natália Correia Lopes", "Otávio Ramos Vieira",
         "Paula Cristina Monteiro", "Rafael Duarte Batista", "Sabrina Castro Fernandes", "Thiago Azevedo Campos", "Úrsula Nogueira Reis",
         "Vinícius Moura Cunha", "Wesley Pires Farias", "Xênia Rezende Prado", "Yasmin Lacerda Brito", "Zeca Antunes Barros",
         "Amanda Vasconcelos Melo", "Bianca Siqueira Tavares", "Caio Fonseca Peixoto", "Diego Rangel Macedo", "Elisa Quintela Sampaio"]

ATIVIDADES = [
    {"titulo": "Média de uma lista", "tipo": "implementar_funcao", "linguagem": "python", "topicos": ["listas", "laços"],
     "descricao": "Implemente a função `media(numeros)` que recebe uma lista de números e devolve a média aritmética. "
                  "Para lista vazia, devolva 0.",
     "codigo_base": "def media(numeros):\n    \"\"\"Retorna a média aritmética da lista (0 se vazia).\"\"\"\n    # TODO: implemente aqui\n    pass\n\n\ndef relatorio(notas):\n    return f\"Média da turma: {media(notas):.2f}\"\n",
     "solucao_referencia": "def media(numeros):\n    return sum(numeros) / len(numeros) if numeros else 0\n",
     "testes": [{"nome": "Lista simples", "codigo": "assert media([2, 4, 6]) == 4"},
                {"nome": "Lista vazia", "codigo": "assert media([]) == 0"},
                {"nome": "Um elemento", "codigo": "assert media([7]) == 7"},
                {"nome": "Decimais", "codigo": "assert abs(media([1, 2]) - 1.5) < 1e-9"}]},
    {"titulo": "Palíndromo", "tipo": "implementar_funcao", "linguagem": "python", "topicos": ["strings", "condicionais"],
     "descricao": "Implemente `eh_palindromo(texto)` ignorando espaços e maiúsculas/minúsculas.",
     "codigo_base": "def eh_palindromo(texto):\n    # TODO\n    pass\n",
     "solucao_referencia": "def eh_palindromo(texto):\n    t = texto.replace(' ', '').lower()\n    return t == t[::-1]\n",
     "testes": [{"nome": "arara", "codigo": "assert eh_palindromo('arara')"},
                {"nome": "Frase", "codigo": "assert eh_palindromo('Socorram me subi no onibus em Marrocos')"},
                {"nome": "Não palíndromo", "codigo": "assert not eh_palindromo('python')"}]},
    {"titulo": "Testes para fatorial", "tipo": "escrever_testes", "linguagem": "python", "topicos": ["testes unitários", "recursão"],
     "descricao": "A função `fatorial(n)` já está implementada. Escreva asserts que verifiquem casos normais e de borda (0 e 1).",
     "codigo_base": "def fatorial(n):\n    if n <= 1:\n        return 1\n    return n * fatorial(n - 1)\n\n# Escreva seus testes abaixo, ex.: assert fatorial(3) == 6\n",
     "solucao_referencia": "def fatorial(n):\n    if n <= 1:\n        return 1\n    return n * fatorial(n - 1)\n",
     "mutantes": ["def fatorial(n):\n    if n <= 1:\n        return 0\n    return n * fatorial(n - 1)\n",
                  "def fatorial(n):\n    r = 1\n    for i in range(1, n):\n        r *= i\n    return r\n"],
     "testes": [{"nome": "Gabarito", "codigo": "assert fatorial(0) == 1\nassert fatorial(1) == 1\nassert fatorial(5) == 120"}]},
    {"titulo": "Contagem de vogais", "tipo": "implementar_funcao", "linguagem": "javascript", "topicos": ["strings", "laços"],
     "descricao": "Implemente `contarVogais(texto)` que devolve a quantidade de vogais (a, e, i, o, u), sem diferenciar maiúsculas.",
     "codigo_base": "function contarVogais(texto) {\n  // TODO\n}\n",
     "solucao_referencia": "function contarVogais(texto) {\n  return (texto.toLowerCase().match(/[aeiou]/g) || []).length;\n}\n",
     "testes": [{"nome": "Simples", "codigo": "assert.strictEqual(contarVogais('casa'), 2)"},
                {"nome": "Maiúsculas", "codigo": "assert.strictEqual(contarVogais('AEIOU'), 5)"},
                {"nome": "Vazia", "codigo": "assert.strictEqual(contarVogais(''), 0)"}]},
]


class Command(BaseCommand):
    help = "Popula o banco com dados de exemplo."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true")

    def handle(self, *args, reset=False, **kw):
        if reset:
            for name in db().list_collection_names():
                db()[name].drop()
        ensure_indexes()
        if col("users").find_one({"username": "admin"}):
            self.stdout.write("Seed já aplicado.")
            self._train()
            return
        rnd = random.Random(2026)
        base = {"ativo": True, "criado_em": now(), "token_version": 0}
        col("users").insert_one({**base, "username": "admin", "nome": "Administrador do Sistema", "role": "admin",
                                 "email": "admin@eduvision.edu.br", "password_hash": make_password("Admin@123")})
        prof = col("users").insert_one({**base, "username": "bruno", "nome": "Bruno Carvalho", "role": "professor",
                                        "email": "bruno@eduvision.edu.br", "password_hash": make_password("Prof@1234")}).inserted_id
        aluno_hash = make_password("Aluno@123")
        alunos = []
        for i, nome in enumerate(NOMES, start=1):
            mat = f"2026{i:06d}"
            alunos.append(col("users").insert_one({**base, "username": mat, "matricula": mat, "nome": nome, "role": "aluno",
                                                   "identidade": f"{rnd.randint(10, 99)}.{rnd.randint(100, 999)}.{rnd.randint(100, 999)}-{rnd.randint(0, 9)}",
                                                   "email": f"aluno{i}@eduvision.edu.br", "password_hash": aluno_hash}).inserted_id)
        hoje = today()
        comp = {"nome": "Programação Orientada a Testes",
                "resumo": "O aluno aprenderá a implementar funções a partir de especificações, escrever testes unitários, "
                          "interpretar falhas de testes e aplicar boas práticas de código em Python e JavaScript.",
                "data_inicio": (hoje - timedelta(days=42)).isoformat(), "data_fim": (hoje + timedelta(days=48)).isoformat(),
                "dias_semana": sorted({0, 2, hoje.weekday()}), "horario_inicio": "19:00", "carga_horaria_semanal": 4,
                "sala": "Bloco B - Sala 204", "professores": [prof], "alunos": alunos, "encerrada": False, "criado_em": now()}
        if len(comp["dias_semana"]) > 2:
            comp["dias_semana"] = sorted({hoje.weekday(), (hoje.weekday() + 2) % 7})
        cid = col("competencias").insert_one(comp).inserted_id
        comp["_id"] = cid

        # Atividades: 3 já vencidas (com entregas/notas) e 1 em aberto
        offsets = [(-30, -26), (-20, -16), (-9, -5), (5, 9)]
        ability = {a: rnd.betavariate(5, 2) for a in alunos}
        for spec, (de, df) in zip(ATIVIDADES, offsets):
            atv = {**spec, "mutantes": spec.get("mutantes", []), "nota_maxima": 10.0, "competencia_id": cid, "criado_por": prof,
                   "criado_em": now(), "data_entrega": (hoje + timedelta(days=de)).isoformat(),
                   "data_finalizacao": (hoje + timedelta(days=df)).isoformat()}
            aid = col("atividades").insert_one(atv).inserted_id
            if de > 0:
                continue
            for a in alunos:
                sk = ability[a]
                if rnd.random() > 0.35 + 0.65 * sk:
                    continue  # não entregou
                atraso = rnd.random() > 0.3 + 0.7 * sk
                enviado = now().replace(hour=20) + timedelta(days=(de + 2) if atraso else (de - 1))
                total = len(atv["testes"]) if atv["tipo"] == "implementar_funcao" else 1 + len(atv["mutantes"])
                passed = max(0, min(total, round(total * min(1, sk + rnd.uniform(-0.2, 0.15)))))
                erros = [] if passed == total else rnd.sample(["AssertionError", "TypeError", "IndexError", "NameError"], k=1)
                res = {"passed": passed, "total": total, "tipos_erro": erros, "resultados": []}
                col("entregas").insert_one({"atividade_id": aid, "aluno_id": a, "competencia_id": cid, "codigo": atv["codigo_base"],
                                            "enviado_em": enviado, "resultado": res, "tentativas": 1,
                                            "nota_sugerida": round(10 * passed / total, 2)})
                col("notas").insert_one({"atividade_id": aid, "aluno_id": a, "competencia_id": cid,
                                         "nota": round(10 * passed / total, 1), "atualizado_em": now(), "atualizado_por": prof})

        # Chamadas das aulas passadas
        for d in academic.class_dates(comp, until=hoje - timedelta(days=1)):
            presentes = [a for a in alunos if rnd.random() < 0.6 + 0.4 * ability[a]]
            col("chamadas").insert_one({"competencia_id": cid, "data": d.isoformat(), "status": "finalizada",
                                        "presentes": presentes, "metodo": {str(p): "facial" for p in presentes},
                                        "iniciada_em": now(), "finalizada_em": now(), "iniciada_por": prof})
        col("mensagens").insert_one({"competencia_id": cid, "autor_id": prof, "parent_id": None, "criado_em": now(),
                                     "texto": "Bem-vindos à competência! Lembrem-se: entregas após a data de entrega valem 70%."})
        self.stdout.write(self.style.SUCCESS("Seed criado: admin/Admin@123, bruno/Prof@1234, alunos 2026000001..030/Aluno@123"))
        self._train()

    def _train(self):
        if not (risk._PATH.exists() and difficulty._PATH.exists()):
            self.stdout.write(f"Treinando modelos: risco={risk.train()} dificuldades={difficulty.train()}")
