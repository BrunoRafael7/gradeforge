"""Autenticação: web (usuário+senha -> reconhecimento facial) e mobile (somente reconhecimento facial)."""
from django.conf import settings
from django.contrib.auth.hashers import check_password

from .. import face
from ..db import col, now, oid
from ..security import (ApiError, api, check_locked, clear_fails, client_ip, decode_token, issue_mfa_token,
                        issue_session, register_fail, require_str, revoke_refresh, rotate_refresh)

GENERIC = "Usuário ou senha inválidos."


def public_user(u):
    return {"id": str(u["_id"]), "nome": u["nome"], "role": u["role"], "username": u["username"],
            "matricula": u.get("matricula"), "foto": u.get("foto"), "email": u.get("email"),
            "face_cadastrado": bool(u.get("face_encodings"))}


def _find_user(username):
    return col("users").find_one({"$or": [{"username": username}, {"matricula": username}], "ativo": True})


@api(methods=["POST"], auth=False)
def login(request):
    username = require_str(request.json, "username", 100, label="usuário").lower()
    password = require_str(request.json, "password", 200, label="senha")
    ip = client_ip(request)
    check_locked("pw", username)
    check_locked("ip", ip)
    user = _find_user(username)
    if not user or not check_password(password, user["password_hash"]):
        register_fail("pw", username)
        register_fail("ip", ip)
        raise ApiError(GENERIC, 401)
    clear_fails("pw", username)
    enrolled = bool(user.get("face_encodings"))
    if not enrolled and not settings.FACE_BOOTSTRAP_ENROLL:
        raise ApiError("Seu rosto ainda não foi cadastrado. Procure a secretaria.", 403)
    return {"mfa_token": issue_mfa_token(user, "web"), "nome": user["nome"], "face_cadastrado": enrolled,
            "mensagem": "Senha confirmada. Agora faça o reconhecimento facial."}


@api(methods=["POST"], auth=False)
def face_verify(request):
    data = decode_token(require_str(request.json, "mfa_token", 2000), "mfa")
    image = request.json.get("image")
    check_locked("face", data["sub"])
    user = col("users").find_one({"_id": oid(data["sub"]), "ativo": True})
    if not user:
        raise ApiError("Sessão inválida.", 401)
    enc = face.single_encoding(image)
    if not user.get("face_encodings"):
        if not settings.FACE_BOOTSTRAP_ENROLL:
            raise ApiError("Rosto não cadastrado.", 403)
        # Primeiro acesso de um usuário de exemplo: cadastra o rosto (somente após senha correta).
        col("users").update_one({"_id": user["_id"]}, {"$set": {
            "face_encodings": [enc.tolist()], "foto": face.thumbnail_b64(image), "face_cadastrado_em": now()}})
    else:
        d = face.distance(user["face_encodings"], enc)
        if d > settings.FACE_LOGIN_TOLERANCE:
            register_fail("face", data["sub"])
            raise ApiError("Rosto não reconhecido. Tente novamente com boa iluminação.", 401)
    clear_fails("face", data["sub"])
    col("users").update_one({"_id": user["_id"]}, {"$set": {"ultimo_login": now()}})
    user = col("users").find_one({"_id": user["_id"]})
    return {**issue_session(user, "web"), "user": public_user(user)}


@api(methods=["POST"], auth=False)
def mobile_login(request):
    """Smartphone: aluno/professor entram apenas com reconhecimento facial (rosto já cadastrado)."""
    username = require_str(request.json, "username", 100, label="matrícula/usuário").lower()
    ip = client_ip(request)
    check_locked("mobile", username)
    check_locked("ip", ip)
    user = _find_user(username)
    enc = face.single_encoding(request.json.get("image"))
    ok = (user and user["role"] in ("aluno", "professor") and user.get("face_encodings")
          and face.distance(user["face_encodings"], enc) <= settings.FACE_LOGIN_TOLERANCE)
    if not ok:
        register_fail("mobile", username)
        register_fail("ip", ip)
        raise ApiError("Não foi possível autenticar. Verifique a matrícula e tente novamente.", 401)
    clear_fails("mobile", username)
    col("users").update_one({"_id": user["_id"]}, {"$set": {"ultimo_login": now()}})
    return {**issue_session(user, "mobile"), "user": public_user(user)}


@api(methods=["POST"], auth=False)
def refresh(request):
    return rotate_refresh(require_str(request.json, "refresh", 2000))


@api(methods=["POST"], auth=False)
def logout(request):
    token = request.json.get("refresh")
    if isinstance(token, str):
        revoke_refresh(token)
    return {"ok": True}


@api()
def me(request):
    return public_user(request.user_doc)


@api(methods=["POST"])
def logout_all(request):
    col("users").update_one({"_id": request.user_doc["_id"]}, {"$inc": {"token_version": 1}})
    col("refresh_tokens").delete_many({"user_id": request.user_doc["_id"]})
    return {"ok": True}

