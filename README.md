# Yachiq AI Frontend

Interfaz moderna y minimalista con glassmorfismo tipo liquid glass para conversar con un modelo en Ollama.

## Uso rapido

1. Inicia Ollama en tu equipo.
2. Asegurate de tener cargado el modelo `yachiq-ai` (o cambia el nombre desde la interfaz).
3. Abre `index.html` en tu navegador.
4. Si tu instancia de Ollama usa otra URL, ajusta el campo "Endpoint Ollama".

## Endpoint esperado

La app usa:

- `POST /api/chat` de Ollama
- Payload con `model`, `messages` y `stream`

## Nota CORS

Si el navegador bloquea la conexion por CORS, ejecuta el frontend con un servidor local simple y configura Ollama para permitir origenes segun tu entorno.
