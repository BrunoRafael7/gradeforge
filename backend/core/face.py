"""Reconhecimento facial com a biblioteca face_recognition (dlib)."""
import base64
import binascii
import io

import numpy as np
from PIL import Image, ImageOps

from .security import ApiError

try:
    import face_recognition  # type: ignore
    FACE_AVAILABLE = True
except BaseException:  # noqa: BLE001 - a lib chama quit() se faltar dependência
    face_recognition = None
    FACE_AVAILABLE = False

MAX_SIDE = 640
MAX_BYTES = 6 * 1024 * 1024


def _require():
    if not FACE_AVAILABLE:
        raise ApiError("Reconhecimento facial indisponível no servidor.", 503)


def decode_image(b64):
    """Recebe base64 (com ou sem prefixo data:) e devolve array RGB redimensionado."""
    if not isinstance(b64, str) or len(b64) < 100:
        raise ApiError("Imagem inválida.")
    if "," in b64[:100]:
        b64 = b64.split(",", 1)[1]
    try:
        raw = base64.b64decode(b64, validate=False)
    except (binascii.Error, ValueError):
        raise ApiError("Imagem inválida.")
    if len(raw) > MAX_BYTES:
        raise ApiError("Imagem muito grande.")
    try:
        img = Image.open(io.BytesIO(raw))
        img = ImageOps.exif_transpose(img).convert("RGB")
    except Exception:  # noqa: BLE001
        raise ApiError("Formato de imagem não suportado.")
    img.thumbnail((MAX_SIDE, MAX_SIDE))
    return np.array(img)


def thumbnail_b64(b64, size=160):
    arr = decode_image(b64)
    img = Image.fromarray(arr)
    img.thumbnail((size, size))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=80)
    return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()


def detect(arr):
    """Retorna [(box_relativa, encoding)] para cada rosto da imagem."""
    _require()
    h, w = arr.shape[:2]
    boxes = face_recognition.face_locations(arr, number_of_times_to_upsample=1, model="hog")
    encs = face_recognition.face_encodings(arr, boxes, num_jitters=1)
    out = []
    for (top, right, bottom, left), enc in zip(boxes, encs):
        out.append(({"top": top / h, "right": right / w, "bottom": bottom / h, "left": left / w}, enc))
    return out


def single_encoding(b64):
    """Exige exatamente um rosto na imagem (cadastro e login)."""
    faces = detect(decode_image(b64))
    if not faces:
        raise ApiError("Nenhum rosto detectado. Centralize o rosto e tente novamente.")
    if len(faces) > 1:
        raise ApiError("Mais de um rosto detectado. Apenas a pessoa deve aparecer na imagem.")
    return faces[0][1]


def enroll(images):
    if not isinstance(images, list) or not images:
        raise ApiError("Envie ao menos uma foto do rosto.")
    if len(images) > 5:
        raise ApiError("Envie no máximo 5 fotos.")
    encs = [single_encoding(img).tolist() for img in images]
    return encs


def distance(known_encodings, enc):
    if not known_encodings:
        return 1.0
    return float(np.min(face_recognition.face_distance(np.array(known_encodings), enc)))


def best_match(enc, candidates, tolerance):
    """candidates: [(id, [encodings])]. Retorna (id, distância) ou (None, dist)."""
    best_id, best_d = None, 1.0
    for cid, encs in candidates:
        if not encs:
            continue
        d = distance(encs, enc)
        if d < best_d:
            best_id, best_d = cid, d
    if best_d <= tolerance:
        return best_id, best_d
    return None, best_d
