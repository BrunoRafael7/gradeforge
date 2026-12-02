"""Autenticação JWT, autorização por papel, limitação de tentativas e helper de views."""
import json
import logging
import secrets
import traceback
from datetime import timedelta
from functools import wraps

import jwt
from django.conf import settings
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt

from .db import col, now, oid

log = logging.getLogger(__name__)
ROLES = ("admin", "professor", "aluno")


class ApiError(Exception):
    def __init__(self, message, status=400, extra=None):
        super().__init__(message)
        self.message = message
        self.status = status
        self.extra = extra or {}


# ----------------------------------------------------------------------------- JWT
def _encode(payload, minutes=None, days=None):
    iat = now()
    exp = iat + (timedelta(minutes=minutes) if minutes else timedelta(days=days))
    payload = {**payload, "iat": int(iat.timestamp()), "exp": int(exp.timestamp()),
               "jti": secrets.token_urlsafe(16)}
    return jwt.encode(payload, settings.JWT_SECRET, algorithm="HS256"), payload


def decode_token(token, expected_type):
    try:
        data = jwt.decode(token, settings.JWT_SECRET, algorithms=["HS256"],
                          options={"require": ["exp", "iat", "sub", "typ"]})
    except jwt.ExpiredSignatureError:
        raise ApiError("Sessão expirada. Faça login novamente.", 401)
    except jwt.InvalidTokenError:
        raise ApiError("Token inválido.", 401)
    if data.get("typ") != expected_type:
        raise ApiError("Tipo de token inválido.", 401)
    return data


def issue_mfa_token(user, channel):
    token, _ = _encode({"sub": str(user["_id"]), "typ": "mfa", "ch": channel}, minutes=settings.JWT_MFA_MINUTES)
    return token


def issue_session(user, channel):
    """Emite access + refresh. O refresh fica registrado no Mongo (revogável)."""
    base = {"sub": str(user["_id"]), "role": user["role"], "ch": channel, "tv": user.get("token_version", 0)}
    access, _ = _encode({**base, "typ": "access"}, minutes=settings.JWT_ACCESS_MINUTES)
    refresh, rp = _encode({**base, "typ": "refresh"}, days=settings.JWT_REFRESH_DAYS)
    col("refresh_tokens").insert_one({
        "jti": rp["jti"], "user_id": user["_id"], "exp": now() + timedelta(days=settings.JWT_REFRESH_DAYS),
        "channel": channel, "criado_em": now(),
    })
    return {"access": access, "refresh": refresh, "expires_in": settings.JWT_ACCESS_MINUTES * 60}


def rotate_refresh(token):
    data = decode_token(token, "refresh")
    stored = col("refresh_tokens").find_one_and_delete({"jti": data["jti"]})
    if not stored:
        # Reuso de refresh token: revoga todas as sessões do usuário por precaução.
        col("refresh_tokens").delete_many({"user_id": oid(data["sub"])})
        raise ApiError("Sessão inválida.", 401)
    user = col("users").find_one({"_id": oid(data["sub"]), "ativo": True})
    if not user or user.get("token_version", 0) != data.get("tv", 0):
        raise ApiError("Sessão inválida.", 401)
    return issue_session(user, data.get("ch", "web"))


def revoke_refresh(token):
    try:
        data = decode_token(token, "refresh")
        col("refresh_tokens").delete_one({"jti": data["jti"]})
    except ApiError:
        pass


# ----------------------------------------------------------------------------- Rate limit
def _attempt_key(kind, ident):
    return f"{kind}:{ident}".lower()


def check_locked(kind, ident):
    rec = col("login_attempts").find_one({"_id": _attempt_key(kind, ident)})
    if rec and rec.get("fails", 0) >= settings.LOGIN_MAX_FAILS:
        raise ApiError("Muitas tentativas. Tente novamente em alguns minutos.", 429)


def register_fail(kind, ident):
    col("login_attempts").update_one(
        {"_id": _attempt_key(kind, ident)},
        {"$inc": {"fails": 1}, "$set": {"expira_em": now() + timedelta(minutes=settings.LOGIN_LOCK_MINUTES)}},
        upsert=True,
    )


def clear_fails(kind, ident):
    col("login_attempts").delete_one({"_id": _attempt_key(kind, ident)})


def client_ip(request):
    # Atrás do nginx do front-end usamos o X-Real-IP definido pelo proxy.
    return request.META.get("HTTP_X_REAL_IP") or request.META.get("REMOTE_ADDR", "?")


# ----------------------------------------------------------------------------- Views
def _authenticate(request):
    header = request.META.get("HTTP_AUTHORIZATION", "")
    if not header.startswith("Bearer "):
        raise ApiError("Não autenticado.", 401)
    data = decode_token(header[7:], "access")
    user = col("users").find_one({"_id": oid(data["sub"]), "ativo": True})
    if not user or user.get("token_version", 0) != data.get("tv", 0):
        raise ApiError("Sessão inválida.", 401)
    return user


def api(methods=("GET",), roles=None, auth=True):
    """Decorador para views JSON: método, autenticação, papel, parse do corpo e erros."""
    methods = tuple(m.upper() for m in methods)

    def deco(fn):
        @csrf_exempt  # API sem cookies (Bearer token) => CSRF não se aplica
        @wraps(fn)
        def wrapper(request, *args, **kwargs):
            try:
                if request.method not in methods:
                    raise ApiError("Método não permitido.", 405)
                request.user_doc = _authenticate(request) if auth else None
                if roles and request.user_doc["role"] not in roles:
                    raise ApiError("Acesso negado.", 403)
                request.json = {}
                if request.method in ("POST", "PUT", "PATCH") and request.content_type == "application/json":
                    try:
                        request.json = json.loads(request.body or b"{}")
                    except json.JSONDecodeError:
                        raise ApiError("JSON inválido.")
                    if not isinstance(request.json, dict):
                        raise ApiError("Corpo deve ser um objeto JSON.")
                result = fn(request, *args, **kwargs)
                if isinstance(result, JsonResponse) or hasattr(result, "status_code"):
                    return result
                return JsonResponse(result, safe=False)
            except ApiError as e:
                return JsonResponse({"erro": e.message, **e.extra}, status=e.status)
            except Exception:  # noqa: BLE001
                log.error("Erro inesperado: %s", traceback.format_exc())
                return JsonResponse({"erro": "Erro interno do servidor."}, status=500)
        return wrapper
    return deco


def require_str(data, field, max_len=5000, required=True, label=None):
    v = data.get(field)
    if v is None or v == "":
        if required:
            raise ApiError(f"Campo obrigatório: {label or field}.")
        return ""
    if not isinstance(v, str):
        raise ApiError(f"Campo inválido: {label or field}.")
    v = v.strip()
    if len(v) > max_len:
        raise ApiError(f"Campo muito longo: {label or field}.")
    return v


def validate_password(pw):
    if not isinstance(pw, str) or len(pw) < 8 or pw.lower() == pw or not any(c.isdigit() for c in pw):
        raise ApiError("A senha deve ter ao menos 8 caracteres, uma letra maiúscula e um número.")
    return pw


class SecurityHeadersMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        resp = self.get_response(request)
        resp["Cache-Control"] = "no-store"
        resp["Referrer-Policy"] = "no-referrer"
        resp["Permissions-Policy"] = "camera=(self)"
        return resp
