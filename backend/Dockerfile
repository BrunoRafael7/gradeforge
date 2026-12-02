FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
RUN apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libopenblas0 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt \
    && pip install --no-deps face_recognition==1.3.0 \
    && python -c "import face_recognition; print('face_recognition OK')"
COPY . .
RUN useradd -m -u 1001 app && mkdir -p /app/models_store && chown -R app /app
USER app
EXPOSE 8000
CMD ["./entrypoint.sh"]
