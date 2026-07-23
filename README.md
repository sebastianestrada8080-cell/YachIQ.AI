# Yachiq AI

Interfaz moderna y minimalista con glassmorfismo tipo liquid glass para conversar con un modelo en Ollama.

## como usar el sistema

1. Inicia Ollama en tu equipo.
2. Asegurate de tener un modelo instalado de preferencia `qwen3` o `qwen2.5`
3. Abre `index.html` en tu navegador.
4. Si tu instalacion de Ollama usa otra URL, ajusta el campo "Endpoint Ollama".
4. Asegurate crear un base de datos llamada "Yachiq.db" en la carpeta data

## Endpoint Necesario

La app usa:

- `POST /api/chat` de Ollama
- Payload con `model`, `messages` y `stream`

## Nota CORS

Si el navegador bloquea la conexion por CORS, ejecuta el frontend con un servidor local simple y configura Ollama para permitir origenes segun tu entorno.

## IMPORTANTE

para el correcto funcionamiento de yachiq debes tener un modelfile, lo estoy dejando en la carpeta del proyecto
copia y pega el modelfile en una carpeta libre y cargalo usando la terminal
no te lo voy a explicar aqui por que no quiero asi que busca un tutorial
