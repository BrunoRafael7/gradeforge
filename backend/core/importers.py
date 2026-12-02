"""Importação de alunos em uma competência via JSON, DOCX ou PDF (por nome ou matrícula)."""
import io
import json
import re
import unicodedata

from .security import ApiError

MATRICULA_RE = re.compile(r"^\d{6,12}$")

EXEMPLO_JSON = {
    "competencia": "Programação Orientada a Testes",
    "alunos": [
        {"matricula": "2026000001"},
        {"matricula": "2026000002"},
        {"nome": "Ana Beatriz Souza"},
        {"nome": "Carlos Eduardo Lima", "matricula": "2026000004"},
    ],
}
EXEMPLO_LINHAS = [
    "# Lista de alunos - Programação Orientada a Testes",
    "# Um aluno por linha: matrícula OU nome completo (ou os dois separados por ' - ' ou ';'). Linhas com # são ignoradas.",
    "2026000001",
    "2026000002",
    "Ana Beatriz Souza",
    "2026000004 - Carlos Eduardo Lima",
]


def norm_nome(s):
    s = "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")
    return re.sub(r"\s+", " ", s).strip().lower()


def _entries_from_lines(lines):
    out = []
    for raw in lines:
        line = raw.strip().strip("•-*").strip()
        if not line or line.startswith("#"):  # linhas de comentário/cabeçalho
            continue
        parts = [p.strip() for p in re.split(r"\s+-\s+|;|\t|\|", line) if p.strip()]
        mat = next((p for p in parts if MATRICULA_RE.match(p.replace(".", ""))), None)
        nome = next((p for p in parts if not MATRICULA_RE.match(p.replace(".", "")) and len(p.split()) >= 2), None)
        if mat or nome:
            out.append({"matricula": mat.replace(".", "") if mat else None, "nome": nome, "linha": line[:200]})
    return out


def parse(filename, content: bytes):
    name = (filename or "").lower()
    if len(content) > 5 * 1024 * 1024:
        raise ApiError("Arquivo muito grande (máx. 5 MB).")
    if name.endswith(".json"):
        try:
            data = json.loads(content.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise ApiError("JSON inválido.")
        alunos = data.get("alunos") if isinstance(data, dict) else data
        if not isinstance(alunos, list):
            raise ApiError("O JSON deve ter a chave 'alunos' com uma lista.")
        out = []
        for a in alunos[:2000]:
            if isinstance(a, str):
                out.extend(_entries_from_lines([a]))
            elif isinstance(a, dict):
                mat = str(a.get("matricula") or "").strip() or None
                nome = str(a.get("nome") or "").strip() or None
                if mat or nome:
                    out.append({"matricula": mat, "nome": nome, "linha": json.dumps(a, ensure_ascii=False)[:200]})
        return out
    if name.endswith(".docx"):
        from docx import Document
        try:
            doc = Document(io.BytesIO(content))
        except Exception:  # noqa: BLE001
            raise ApiError("DOCX inválido.")
        lines = [p.text for p in doc.paragraphs]
        for t in doc.tables:
            for row in t.rows:
                lines.append(" ; ".join(c.text for c in row.cells))
        return _entries_from_lines(lines)
    if name.endswith(".pdf"):
        from pypdf import PdfReader
        try:
            reader = PdfReader(io.BytesIO(content))
            text = "\n".join((p.extract_text() or "") for p in reader.pages[:50])
        except Exception:  # noqa: BLE001
            raise ApiError("PDF inválido.")
        return _entries_from_lines(text.splitlines())
    raise ApiError("Formato não suportado. Use .json, .docx ou .pdf.")


def match(entries, alunos):
    """Casa as entradas com alunos matriculados. Retorna (ids, relatório)."""
    por_mat = {a.get("matricula"): a for a in alunos}
    por_nome = {}
    for a in alunos:
        por_nome.setdefault(norm_nome(a["nome"]), []).append(a)
    ids, encontrados, nao_encontrados, ambiguos = [], [], [], []
    for e in entries:
        a = por_mat.get(e["matricula"]) if e.get("matricula") else None
        if not a and e.get("nome"):
            cands = por_nome.get(norm_nome(e["nome"]), [])
            if len(cands) > 1:
                ambiguos.append(e["linha"])
                continue
            a = cands[0] if cands else None
        if a:
            if a["_id"] not in ids:
                ids.append(a["_id"])
                encontrados.append({"id": str(a["_id"]), "nome": a["nome"], "matricula": a.get("matricula")})
        else:
            nao_encontrados.append(e["linha"])
    return ids, {"encontrados": encontrados, "nao_encontrados": nao_encontrados, "ambiguos": ambiguos}


def exemplo(formato):
    if formato == "json":
        return json.dumps(EXEMPLO_JSON, ensure_ascii=False, indent=2).encode(), "application/json", "exemplo_alunos.json"
    if formato == "docx":
        from docx import Document
        d = Document()
        d.add_heading(EXEMPLO_LINHAS[0], 1)
        d.add_paragraph(EXEMPLO_LINHAS[1])
        for line in EXEMPLO_LINHAS[2:]:
            d.add_paragraph(line)
        buf = io.BytesIO()
        d.save(buf)
        return buf.getvalue(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "exemplo_alunos.docx"
    if formato == "pdf":
        from reportlab.lib.pagesizes import A4
        from reportlab.pdfgen import canvas
        buf = io.BytesIO()
        c = canvas.Canvas(buf, pagesize=A4)
        y = 800
        for i, line in enumerate(EXEMPLO_LINHAS):
            c.setFont("Helvetica-Bold" if i == 0 else "Helvetica", 13 if i == 0 else 10)
            c.drawString(50, y, line)
            y -= 22
        c.save()
        return buf.getvalue(), "application/pdf", "exemplo_alunos.pdf"
    raise ApiError("Formato inválido.")
