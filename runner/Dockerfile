# Sandbox de execução do código dos alunos: Python + Node, sem rede, usuário sem privilégios.
FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends nodejs && rm -rf /var/lib/apt/lists/* \
    && useradd -m -u 1002 runner
WORKDIR /srv
COPY server.py .
USER runner
EXPOSE 8090
CMD ["python", "-u", "server.py"]
