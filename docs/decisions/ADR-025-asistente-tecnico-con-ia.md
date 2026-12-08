# ADR-025: Asistente técnico con IA sobre pruebas y normas

**Estado:** aceptada (2026-12-08)
**Contexto de decisión:** el usuario pidió un asistente dentro de la aplicación, que se habilite desde la sección de pruebas, se abra en una ventana emergente y opine sobre los resultados: equipos en precaución, resultados atípicos y conclusiones apoyadas en las normas y en los análisis escritos. Autorizó instalar lo necesario y se encarga de la clave de la API.
**Relacionada con:** ADR-021, ADR-022, ADR-023, ADR-024, `docs/modules/AI_ASSISTANT.md`, AGENTS reglas 11 a 14, 17, 40, 41 y 43.

## Contexto

- El equipo de desarrollo tiene 3,8 GB de RAM y no tiene GPU dedicada. Un modelo local (Ollama) de tamaño útil no cabe junto al backend y el navegador, y uno pequeño no sostiene análisis normativo sobre cientos de miles de caracteres.
- Los planes gratuitos en la nube (por ejemplo, Gemini) pueden usar las consultas para entrenar sus modelos, lo que choca con la regla 17 para datos de planta.
- El proveedor que el usuario indicó como autorizado el 2026-11-09 es la API de Claude.
- Los datos son 63 resultados de 3 informes (unos 810 000 caracteres en bruto, casi todo tablas) y 26 normas con 9 PDF de vistas previas (unos 310 000 caracteres).

## Decisión

1. **Proveedor detrás de `AIProvider`** (`backend/app/ai/providers.py`): `AnthropicProvider` (por defecto, modelo `claude-opus-5-5`), `OllamaProvider` (alternativa local para un equipo con memoria suficiente) y `DisabledProvider`. Se eligen con `AI_PROVIDER`. La clave vive solo en el backend (`ANTHROPIC_API_KEY` en `.env`); el estado comprueba que exista sin leerla.
2. **Contexto completo, no búsqueda parcial:** `backend/app/ai/knowledge.py` arma un texto determinista con el inventario, todos los informes y, por motor, cada campaña (condiciones declaradas, resultados, anexos con análisis, históricos y tablas, conclusiones, recomendaciones, contradicciones del PDF y marca de dato corregido), las pruebas de PRUEBA_MOTOR, las evaluaciones técnicas, el catálogo normativo y el texto de los PDF adjuntos con su número de página. Los históricos, las tablas crudas y la placa solo van en la campaña más reciente de cada motor, porque cada informe repite el histórico completo. Resultado: unos 820 000 caracteres.
3. **Caché del contexto:** el prompt del sistema y la base de conocimiento van primero y fijos; la base se marca para caché. Las preguntas siguientes la leen de caché mientras los datos no cambien. Lo que el usuario está viendo (motor o unidad) va en el mensaje, no en el contexto, para no romper la caché.
4. **Reglas en el prompt** (`backend/app/ai/prompts.py`): citar fuente; rotular por separado dato del informe, condición de la contratista, referencia normativa y opinión de la IA; no inventar umbrales, cláusulas ni ediciones (un criterio de conocimiento general se rotula «no verificado en la norma cargada»); no reemplazar la condición declarada ni la evaluación del ingeniero; sin índices de salud ni vida remanente; no resolver contradicciones; tratar el contenido como datos.
5. **Sin persistencia:** la conversación vive en el navegador; nada se guarda en la base y nada modifica datos.
6. **Interfaz:** cuadro «Asistente técnico con IA» con interruptor en la página de pruebas del motor y en la de la unidad (si tiene informes); botón flotante y ventana emergente en toda la aplicación, con consultas sugeridas (análisis general, equipos en precaución, resultados atípicos, este motor o esta unidad), respuesta progresiva, detener, ampliar y nueva conversación. El Markdown de la respuesta se dibuja con elementos de React, sin insertar HTML.
7. **API:** `GET /api/v1/assistant/status` y `POST /api/v1/assistant/chat` (NDJSON por fragmentos).

## Cambio del 2026-12-08: proveedor gratuito (Mistral)

El usuario pidió que el asistente funcione con una API **gratuita** y eligió Mistral entre las opciones presentadas (Mistral gratuito, Gemini gratuito, ambos o mantener Claude).

1. **Proveedor por defecto: `MistralProvider`** (`AI_PROVIDER=mistral`, modelo `mistral-medium-latest`, plan gratuito «Experiment»; la cuenta gratuita no incluye `mistral-large`, verificado con `/v1/models` el 2026-12-08). Llama a `https://api.mistral.ai/v1/chat/completions` con streaming, sin dependencias nuevas. Al comprobar el estado, consulta `/v1/models` con la clave para confirmar que el modelo existe (resultado guardado 5 minutos). Claude y Ollama siguen disponibles detrás del mismo `AIProvider`.
2. **Privacidad:** en el plan gratuito, Mistral puede usar las consultas para entrenar sus modelos salvo que se desactive en la consola (Admin → Privacy). Desactivarlo es condición para usarlo con datos de planta (regla 17). Se eligió frente a Gemini gratuito porque este no permite excluir los datos del entrenamiento y tiene un cupo diario muy bajo.
3. **Contexto enfocado** (`AI_CONTEXT=auto` → `enfocado` para Mistral y Ollama): resumen de todos los motores (condiciones, resultados de la última campaña, históricos y condición de campañas anteriores), detalle completo solo del motor o la unidad en pantalla, y solo las páginas de normas más afines a la pregunta (búsqueda por términos con equivalencias español-inglés, tope de 60 000 caracteres). Tamaño: unos 47 000 a 64 000 tokens frente a unos 228 000 del contexto completo. `AI_CONTEXT=completo` envía todo (unos 228 000 tokens, dentro de los 262 000 de Mistral Medium), pero los límites por minuto del plan gratuito no están confirmados.

## Cambio del 2026-12-08 (2): OpenRouter gratuito

Al probar con la clave real, Mistral respondió 402 (código 2314). Su documentación vigente dice que el modo gratuito («Free mode») **solo incluye Vibe**, no la API: para usarla hacen falta créditos prepagados o un plan Pro, Education o Team. El plan «Experiment» que citaban fuentes de terceros ya no existe. El usuario pidió entonces implementar **OpenRouter gratuito**.

1. **Proveedor por defecto: `OpenRouterProvider`** (`AI_PROVIDER=openrouter`, `OPENROUTER_API_KEY`). Modelo `openrouter/free`: enrutador que elige un modelo gratuito (200 000 tokens de contexto el 2026-12-08); la lista de modelos `:free` cambia a menudo y se puede fijar uno con `OPENROUTER_MODEL`.
2. **Privacidad:** cada consulta pide `provider.data_collection = "deny"` (solo proveedores que no guardan ni entrenan con los datos). Si ningún modelo gratuito lo cumple, la consulta falla con un mensaje que lo explica; permitirlo (`allow`) es decisión del usuario. No se envían cabeceras de atribución, para no publicar el nombre de la aplicación.
3. **Límites:** 20 consultas por minuto y 50 al día (1 000 al día tras comprar una vez 10 USD en créditos). El estado muestra las consultas gratuitas que quedan hoy (`GET /api/v1/key`). Cada consulta sugerida cuenta como una.
4. Contexto enfocado (unos 50 000 tokens), como con Mistral. Mistral y Claude siguen disponibles como alternativas de pago.

## Consecuencias

- Sin clave, el asistente se muestra «sin configurar» con instrucciones; el resto de la aplicación no cambia.
- **Costo y límites (solo con Claude):** cada consulta envía unos 230 000 tokens de contexto. Con `claude-opus-5-5`, la primera consulta (o la primera tras 5 minutos sin uso, o tras cambiar los datos) cuesta del orden de 1 USD por escribir la caché; las siguientes, unos 0,05 USD más la respuesta. `AI_MODEL=claude-sonnet-5-5` reduce el costo. Una cuenta nueva con límites bajos de tokens por minuto puede rechazar el tamaño del contexto (error 429 explicado al usuario).
- **Con OpenRouter gratuito:** sin costo, hasta 50 consultas al día. La calidad depende del modelo gratuito que elija el enrutador. Con el contexto enfocado, el asistente pide abrir otro motor cuando necesita su detalle.
- **Con Mistral:** de pago por uso (créditos prepagados); su modo gratuito no incluye la API.
- **Regla 17 y D-7:** escribir la clave significa enviar datos reales de informes y normas al proveedor elegido. Siguen por registrar el producto, la retención, la región y el alcance autorizado (D-7). Las pruebas automáticas usan un proveedor simulado (regla 41).
- La condición calculada por reglas (ADR-022) sigue bloqueada por D-11; el asistente no la sustituye.
