# Yachiq AI

Interfaz moderna y minimalista con glassmorfismo tipo liquid glass para conversar con un modelo en Ollama.

## como usar el sistema

1. Inicia Ollama en tu equipo.
2. Asegurate de tener un modelo instalado de preferencia `qwen3` o `qwen2.5`
3. Si es la primera vez que inicias el sistema utiliza "open firewall.bat" para permitir que el sistema se comunique en la red
4. para iniciar el servidor utiliza start.bat
5. para parar el servidor utiliza stop.bat
6. Si tu instalacion de Ollama usa otra URL, ajusta el campo "Endpoint Ollama".
7. Asegurate crear un base de datos llamada "Yachiq.db" en la carpeta data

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

## RECOMENDACION

Desde tu panel del modem en "192.168.1.1" configura la IP de tu ordenador en "192.168.1.43" para evitar incosistencias en su funcionamiento en LAN, 
para configurarlo debes tener tu direccion MAC la cual la encuentras desde Panel de Control o desde el mismo panel del modem, si tu modem es propietario de Movistar o de algun otro operador
no te recomiendo pedirles ayuda telefonica ya que te van a ofrecer un plan de internet empresarial, mi recomendacion es que busques el modelo de tu modem en la etiqueta y busques un tutorial en YouTube

## NOTA SOBRE EL MODO LEGADO

el Modo Legacy no es totalmente funcional y solo es recomendable en caso debas iniciar el sistema de AI en un navegador obsoleto, por ningun motivo recomiendo iniciar este sistema en un hardware inferior a un Ryzen 5 5500 y una RTX 3050 6GB ya que puede causar errores criticos por falta de memoria de video y si deseas usar el sistema en un ordenador obsoleto te recomiendo iniciarlo desde una computadora mas potente y conectarte al modo Legacy por LAN, si vas a intentar iniciar el sistema en hardware inferior al antes mencionado no te va a detener el sistema pero puedes perder trabajo sin guardar debido a que el sistema puede reiniciarse debido a falta de memoria, eso lo dejo a tu propio riesgo


## FAQ

Q: Puedo iniciar el Sistema de AI en una Mac?

A: No esta probado ya que aunque tengo acceso a Mac aun no lo he probado debido a que es una MacBook Neo y no cuenta con la potencia suficiente pero supongo que si usas CrossOver para correr los      .bat y usas una MacBook Pro con Chip Apple Silicon pues quizas si arranque pero con limitaciones

Q: Que Hardware Necesito?

A: El hardware mas debil en el que he probado este sistema de AI es en un Ryzen 5 5500 y una RTX 3050 6GB, de preferencia utiliza ese hardware base y si es posible usa una RTX 4070 para mejor rendimiento

Q: Puedo usar Radeon en lugar de NVIDIA?

A: No esta probado ya que no uso Radeon pero al estar basado en Ollama quizas si funcione en Radeon pero no con el rendimiento esperado e incluso puede funcionar peor que en una RTX 3050

Q: Puedo usar una GTX en lugar de una RTX?

A: NO, ya que esas GPUs no cuentan con la potencia suficiente para sistemas de IA complejos y no cuentan con suficientes caracteristicas para IA como una RTX

Q: Yachiq AI tiene limitaciones eticas?

A: aun no lo implemento y te pido que uses el sistema de forma etica ya que al no estar implementado en el modelfile pues es muy probable que se pueda usar de forma maliciosa pero NO LO HAGAS y usa el sistema de forma etica y responsable

Q: Puedo usar el sistema para RP?

A: tecnicamente si pero no lo recomendaria principalmente por que aun no implemento limitaciones eticas

Q: Puedo usar el sistema para gestionar las ventas de mi empresa?

A: Si pero Yachiq AI no esta creada para ese proposito, si planeas usar el sistema de esa manera te recomiento modificar el frontend y el modelfile ya que este sistema fue creado como un asistente personal y no como un agente de ventas
  
