"""Acesso ao MongoDB e utilitários de serialização."""
from datetime import date, datetime
from functools import lru_cache
from zoneinfo import ZoneInfo

from bson import ObjectId
from bson.errors import InvalidId
from django.conf import settings
from pymongo import ASCENDING, MongoClient

TZ = ZoneInfo(settings.TIME_ZONE)


@lru_cache(maxsize=1)
def client():
    return MongoClient(settings.MONGO_URI, tz_aware=True, tzinfo=TZ, serverSelectionTimeoutMS=8000)


def db():
    return client()[settings.MONGO_DB]


def col(name):
    return db()[name]


def now():
    return datetime.now(TZ)


def today():
    return now().date()


def oid(value):
    """Converte para ObjectId de forma segura (evita injeção de operadores do Mongo)."""
    if isinstance(value, ObjectId):
        return value
    if not isinstance(value, str):
        return None
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        return None


def clean(doc):
    """Serializa documentos Mongo para JSON (ObjectId -> str, datetime -> ISO)."""
    if isinstance(doc, list):
        return [clean(d) for d in doc]
    if isinstance(doc, dict):
        out = {}
        for k, v in doc.items():
            if k in ("password_hash", "face_encodings"):
                continue
            key = "id" if k == "_id" else k
            out[key] = clean(v)
        return out
    if isinstance(doc, ObjectId):
        return str(doc)
    if isinstance(doc, datetime):
        return doc.astimezone(TZ).isoformat()
    if isinstance(doc, date):
        return doc.isoformat()
    return doc


def parse_date(value):
    if isinstance(value, date):
        return value
    if not isinstance(value, str) or not value:
        return None
    try:
        return date.fromisoformat(value[:10])
    except ValueError:
        return None


def parse_datetime(value):
    if not isinstance(value, str) or not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=TZ)
    return dt.astimezone(TZ)


def ensure_indexes():
    d = db()
    d.users.create_index([("username", ASCENDING)], unique=True)
    d.users.create_index([("matricula", ASCENDING)], unique=True, sparse=True)
    d.users.create_index([("role", ASCENDING)])
    d.competencias.create_index([("professores", ASCENDING)])
    d.competencias.create_index([("alunos", ASCENDING)])
    d.atividades.create_index([("competencia_id", ASCENDING)])
    d.entregas.create_index([("atividade_id", ASCENDING), ("aluno_id", ASCENDING)], unique=True)
    d.notas.create_index([("atividade_id", ASCENDING), ("aluno_id", ASCENDING)], unique=True)
    d.chamadas.create_index([("competencia_id", ASCENDING), ("data", ASCENDING)], unique=True)
    d.mensagens.create_index([("competencia_id", ASCENDING), ("criado_em", ASCENDING)])
    d.refresh_tokens.create_index("exp", expireAfterSeconds=0)
    d.login_attempts.create_index("expira_em", expireAfterSeconds=0)
