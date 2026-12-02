#!/bin/sh
# Inicia o Ollama e garante que o modelo configurado (Gemma 4 12B) esteja baixado.
ollama serve &
PID=$!
until ollama list >/dev/null 2>&1; do sleep 1; done
if ! ollama list | grep -q "^${OLLAMA_MODEL}"; then
  echo "Baixando modelo ${OLLAMA_MODEL} (pode demorar na primeira execução)..."
  ollama pull "${OLLAMA_MODEL}"
fi
echo "Modelo ${OLLAMA_MODEL} pronto."
wait $PID
