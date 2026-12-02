# EduVision — plataforma acadêmica com reconhecimento facial, IA e ML

Sistema com três visões (**Admin**, **Professor**, **Aluno**):

| Camada | Tecnologia |
|---|---|
| Backend | Python 3.12, Django 5 (sem ORM), pymongo, numpy, pandas, scikit-learn, face_recognition (dlib) |
| Banco | MongoDB 7 (container) |
| LLM | Ollama + **Gemma 4 12B** (`gemma4:12b`, container) |
| Execução de código dos alunos | Serviço `runner` isolado (sem rede, read-only, sem privilégios) |
| Web | React 18 + Vite, servido por nginx (que também faz proxy de `/api`) |
| Mobile | Expo / React Native (aluno e professor) |

Papel	Login	Senha
Admin	admin	Admin@123
Professor (Bruno)	bruno	Prof@1234
Alunos	2026000001 a 2026000030	Aluno@123

## Subindo com Docker

```bash
cp .env.example .env          # troque TODOS os segredos
docker compose up -d --build
```

- Web: http://localhost:8080
- Na primeira execução o container `ollama` baixa o `gemma4:12b` (~8 GB). Acompanhe com `docker compose logs -f ollama`. O restante do sistema funciona enquanto isso; as funções de IA respondem "IA indisponível" até o modelo ficar pronto.
- Para usar GPU NVIDIA, descomente o bloco `deploy` do serviço `ollama` no `docker-compose.yml`.
- O seed roda automaticamente no start do backend (é idempotente). Para recriar: `docker compose exec backend python manage.py seed --reset`.

### Dados de exemplo

| Papel | Login | Senha |
|---|---|---|
| Admin | `admin` | `Admin@123` |
| Professor | `bruno` (Bruno Carvalho) | `Prof@1234` |
| Alunos (30) | `2026000001` … `2026000030` | `Aluno@123` |

Competência de exemplo: **Programação Orientada a Testes** (em andamento, aula hoje e mais um dia na semana, 4h semanais, Bloco B – Sala 204), com 4 atividades, notas, entregas e chamadas passadas já geradas para alimentar os modelos.

> **Fotos dos usuários de exemplo:** o seed não tem fotos reais. Com `FACE_BOOTSTRAP_ENROLL=true`, o **primeiro login web** (depois da senha correta) cadastra o rosto da pessoa diante da câmera. Em produção, use `false` e cadastre as fotos pelo painel do admin (Alunos/Professores → editar → fotos).

## Segurança

- **Login web em 2 etapas:** usuário/matrícula + senha → token MFA de 5 min → reconhecimento facial → tokens de sessão.
- **Login mobile:** aluno e professor entram **somente com o rosto** (matrícula + selfie). Admin não entra pelo app.
- **JWT** HS256: access de 30 min (só em memória no web), refresh de 7 dias com **rotação** e revogação no MongoDB. Se um refresh for reutilizado, todas as sessões do usuário são revogadas. Trocar senha/foto ou desativar o usuário invalida os tokens (`token_version`).
- **Bloqueio por tentativas:** 5 falhas por usuário/IP → 15 min bloqueado (senha, rosto e mobile).
- **Isolamento de turmas:** todas as rotas de turma passam por `academic.get_comp_for`; para um professor que não está alocado, a turma "não existe" (404). Aluno é somente leitura e só vê as turmas em que está matriculado.
- **Código dos alunos** roda no `runner`: rede interna sem internet, FS read-only, `cap_drop: ALL`, `no-new-privileges`, limite de PIDs/memória/CPU, timeouts e `rlimits`, imports perigosos bloqueados em Python e `require` bloqueado em JS.
- Senhas com PBKDF2; validação de `ObjectId` e tipos contra injeção NoSQL; MongoDB e Ollama sem portas publicadas; a API também não é publicada — só o nginx (porta 8080).
- **Câmera no navegador exige HTTPS** (ou `localhost`). Para acessar de outra máquina, coloque um proxy TLS (Caddy/Traefik/nginx) na frente da porta 8080.
- Limitação conhecida: não há prova de vivacidade (liveness); uma foto impressa pode enganar o reconhecimento. Para produção, adicione um detector anti-spoofing.

## Funcionalidades

**Admin** — cadastra alunos (matrícula, nome completo, identidade, fotos pela webcam ou arquivo), professores e admins; cria competências (nome, resumo, datas de início/fim, dias da semana, carga 2h ou 4h semanais, horário, sala); aloca um ou mais professores; marca alunos em lista com checkbox e adiciona/remove; importa alunos por **JSON, DOCX ou PDF** (por nome ou matrícula, com pré-visualização e exemplos para baixar); pode editar e remover tudo; retreina os modelos de ML.

**Professor** — vê só as turmas alocadas a ele, com filtro (em andamento/encerradas); cria atividades (linguagem Python ou JavaScript, tipo *implementar função* ou *escrever testes*, código base, solução de referência, testes, versões com defeito, tópicos, nota máxima, data de entrega e de finalização) com ajuda da IA (elaborar a atividade inteira, melhorar o enunciado, gerar casos de teste) e valida os testes contra a solução; acompanha as entregas; usa a tabela de notas (alunos × atividades, com a nota máxima de cada uma e a regra dos 70% aplicada); publica mensagens na timeline da turma; faz **chamada automática** pela câmera (🟩 identificado agora, 🟧 presença já registrada, 🟥 não identificado), finaliza quando quiser e corrige com checkboxes; a chamada só é aceita em dias de aula. Também vê o risco de reprovação de cada aluno.

**Aluno** — vê atividades a entregar, resolve no editor, roda os testes e entrega (entregas atrasadas valem 70%, e nada é aceito depois da finalização); responde mensagens (as respostas ficam recolhidas atrás de um botão "N respostas"); vê frequência (mais de 25% de faltas = reprovado); vê o status de risco e uma página de dificuldades com dicas (estáticas e geradas pela IA); usa o chat com o assistente acadêmico (RAG).

## Modelos

1. **Risco de reprovação** (`core/ml/risk.py`): `MLPClassifier` (rede neural) com `StandardScaler`. Usa aproveitamento, taxa de entrega, taxa de atraso, faltas, uso do limite de faltas, progresso no tempo da competência e taxa de testes aprovados. Começa treinado com dados sintéticos gerados pelas regras da instituição; `Admin → Retreinar` junta os dados reais das competências encerradas.
2. **Dificuldades** (`core/ml/difficulty.py`): `LogisticRegression` por par (aluno, tópico), com nota média, falhas de testes, não entregas e atrasos. Ordena os tópicos pela chance de serem uma dificuldade e junta os tipos de erro mais frequentes (AssertionError, IndexError, Timeout…) com dicas.
3. **Assistente RAG** (`core/rag.py`): monta documentos com os dados do aluno no MongoDB (salas, horários, notas, prazos, frequência, onde cada professor está agora e seus horários) mais a base institucional (`core/knowledge/*.md`), recupera os trechos com TF-IDF + similaridade do cosseno e envia ao Gemma 4 com instruções restritas. Perguntas fora do escopo recebem exatamente: *"Esta pergunta não faz parte do meu escopo"*.

## App mobile (Expo)

```bash
cd mobile
npm install
npx expo install --fix        # alinha as versões com o SDK do Expo instalado
EXPO_PUBLIC_API_URL=http://IP_DA_MAQUINA:8080 npx expo start
```

Abra no Expo Go. Telas: login facial, início, turmas/disciplinas, atividades (editor e entrega), mensagens, notas, alunos e risco, chamada automática com a câmera do celular, desempenho e chat IA. Builds de produção precisam de HTTPS (o Android bloqueia HTTP em release).

## Desenvolvimento local (sem Docker)

```bash
# MongoDB e Ollama rodando localmente; runner:
python runner/server.py
# backend
cd backend && pip install -r requirements.txt && pip install --no-deps face_recognition
DJANGO_DEBUG=true python manage.py seed && DJANGO_DEBUG=true python manage.py runserver
# frontend (proxy /api -> :8000)
cd frontend && npm install && npm run dev
```

## Estrutura

```
backend/   config/ (settings, urls) · core/ (db, security, face, academic, llm, rag, importers,
           runner_client, ml/, views/, management/commands/seed.py, knowledge/)
runner/    sandbox de execução (Python + Node)
ollama/    imagem que baixa o modelo no start
frontend/  React (pages/professor, pages/aluno, pages/admin, components/)
mobile/    Expo React Native (src/screens)
```
