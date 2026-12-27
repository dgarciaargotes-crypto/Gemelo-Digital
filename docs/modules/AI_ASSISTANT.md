# Módulo: Asistente técnico con IA

Decisión: ADR-025. Implementado el 2026-12-08 (Hito 5B, reorientado: de «adaptador para informes fuera de plantilla» a asistente de análisis).

## Qué hace

Analiza, a pedido del usuario, todos los resultados de pruebas y las normas cargadas, y responde con fuente:

- equipos en `PRECAUCION` o `SEVERO`, y en `OBSERVACION` con tendencia a empeorar;
- resultados atípicos: saltos frente al histórico, desbalances entre fases, diferencias con motores similares, condiciones que no concuerdan con los valores y contradicciones del PDF;
- relación con las normas del catálogo y con el texto de los PDF adjuntos;
- conclusión y recomendaciones priorizadas.

Es una **opinión de apoyo**: no reemplaza la condición declarada por la contratista, la evaluación del ingeniero ni la condición calculada por reglas (ADR-022, bloqueada por D-11). No guarda nada ni modifica datos.

## Uso

1. Crear una cuenta gratuita en openrouter.ai, crear una clave en Settings → Keys, escribirla en `.env` (raíz del proyecto) como `OPENROUTER_API_KEY=…` y reiniciar el backend. En Settings → Privacy, dejar desactivado el entrenamiento con los datos.
2. En **Configuración**, activar el interruptor del cuadro «Asistente técnico con IA». Desde el 2026-12-27 (pedido del usuario) el asistente se quitó de la sección de motores (pruebas realizadas y página de la unidad) y solo se usa desde Configuración.
3. Pulsar «Abrir asistente» o una consulta sugerida. El botón flotante «Asistente» aparece solo en Configuración (y sus subpáginas); la conversación se mantiene al salir y volver.
4. El asistente sabe qué motor o unidad se está viendo y lo usa como foco.

## Configuración (`.env`)

| Variable | Valor por defecto | Uso |
|---|---|---|
| `AI_PROVIDER` | `openrouter` | `openrouter` (gratuito), `mistral` (créditos), `anthropic` (pago), `ollama` o `none` |
| `OPENROUTER_API_KEY` | vacío | Clave gratuita de OpenRouter; solo en el backend |
| `OPENROUTER_MODEL` | `openrouter/free` | Enrutador de modelos gratuitos; se puede fijar un modelo `…:free` |
| `OPENROUTER_DATA_COLLECTION` | `deny` | Solo proveedores que no guardan ni entrenan con los datos; `allow` lo permite (decisión del usuario) |
| `MISTRAL_API_KEY` | vacío | Mistral: requiere créditos (su modo gratuito no incluye la API) |
| `MISTRAL_MODEL` | `mistral-medium-latest` | 262 000 tokens de contexto; `mistral-small-latest` es más barato |
| `AI_CONTEXT` | `auto` | `enfocado` (OpenRouter, Mistral, Ollama) o `completo` (Claude); se puede forzar |
| `AI_MAX_OUTPUT_TOKENS` | `16000` | Longitud máxima de una respuesta |
| `AI_TEMPERATURE` | `0.3` | Variabilidad de la respuesta (Mistral) |
| `ANTHROPIC_API_KEY`, `AI_MODEL`, `AI_EFFORT` | vacío, `claude-opus-5-5`, `high` | Alternativa de pago con Claude |
| `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | `http://127.0.0.1:11434`, `llama3.2:3b` | Alternativa local; requiere un equipo con más memoria que el de desarrollo |

## Base de conocimiento

**Modo enfocado** (por defecto con OpenRouter y Mistral): resumen de todos los motores (condiciones, resultados de la última campaña, históricos y condición en campañas anteriores), detalle completo solo del motor o la unidad en pantalla y solo las páginas de normas más afines a la pregunta (equivalencias español-inglés, tope de 60 000 caracteres). Unos 47 000 a 64 000 tokens. **Modo completo:** todo lo que sigue, unos 228 000 tokens.

`backend/app/ai/knowledge.py` arma un texto determinista (mismo texto para los mismos datos, para la caché):

1. Inventario por unidad.
2. Informes consolidados (nombre, fecha de prueba, archivo, páginas).
3. Por motor y campaña: condición global y por ensayo de la contratista, resultados OFF-LINE y ON-LINE, anexos (análisis, diagnósticos, tablas e históricos), conclusiones, recomendaciones, contradicciones del PDF y aviso de dato corregido. Históricos, tablas crudas y placa solo en la campaña más reciente.
4. Pruebas de PRUEBA_MOTOR (las vigentes) con sus mediciones.
5. Evaluaciones técnicas activas (Hito 3D).
6. Catálogo normativo (edición, estado, alcance, cláusula registrada, notas).
7. Texto de los PDF de normas, con `[pág. N]` (máximo 120 000 caracteres por PDF).

## API

- `GET /api/v1/assistant/status`: proveedor, modelo, si está configurado, contenido de la base y consultas sugeridas.
- `POST /api/v1/assistant/chat`: `{messages: [{role, content}], focus: {asset_id | unit_code}}`. Responde NDJSON: `{"type":"text"}` varias veces y `{"type":"done"}` o `{"type":"error","message"}`. 503 `assistant_not_configured` sin proveedor; 422 si la conversación no empieza y termina con el usuario.

## Pruebas

- Backend `tests/test_assistant.py`: contenido y determinismo de la base, modo enfocado (detalle del foco y páginas de normas afines), estado, streaming con foco, errores del proveedor, validación y adaptadores de Mistral y OpenRouter (verificación, cupo diario, privacidad `deny`, streaming SSE con avisos de espera, límites y errores a mitad de respuesta) con `urlopen` simulado; nunca la API real.
- Frontend `tests/unit/assistant.test.tsx`: lector NDJSON, detección de pantalla y Markdown sin HTML.

## Limitaciones

- Con OpenRouter gratuito: 50 consultas al día y calidad variable según el modelo gratuito disponible. Costo y límites de las alternativas: ADR-025, «Consecuencias».
- La mayoría de los PDF de normas son vistas previas parciales; el asistente lo sabe y no debe atribuir umbrales que no estén en ellas.
- D-7 (condiciones de uso de la API) sigue abierta: registrar producto, retención, región y alcance.
