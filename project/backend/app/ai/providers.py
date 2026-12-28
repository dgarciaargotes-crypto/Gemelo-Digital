"""Adaptadores de proveedores de IA detrás de `AIProvider` (ADR-025).

- `OpenRouterProvider`: modelos gratuitos de OpenRouter (por defecto, 2026-12-08).
- `MistralProvider`: API de Mistral (desde diciembre de 2026 su modo gratuito no
  incluye la API: requiere créditos o un plan Pro, Education o Team).
- `AnthropicProvider`: API de Claude (de pago).
- `OllamaProvider`: modelo local, para equipos con memoria suficiente.
- `DisabledProvider`: sin IA.

Cada adaptador recibe el prompt del sistema, la base de conocimiento y la
conversación, y devuelve el texto de la respuesta por fragmentos. Los errores
se convierten en `AIProviderError` con un mensaje en español para el usuario.
"""

from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.request
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

from app.core.config import Settings

Message = dict[str, str]

# Modelos que admiten el respaldo del servidor ante un rechazo (fallbacks).
_FALLBACK_MODELS = {
    "claude-opus-5-5",
    "claude-opus-5",
    "claude-sonnet-5-5",
    "claude-fable-5-2",
    "claude-fable-5-1",
}
_FALLBACK_BETA = "server-side-fallback-2026-07-01"


class AIProviderError(Exception):
    """El proveedor no pudo responder. `message` se muestra al usuario."""

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


@dataclass(frozen=True)
class ProviderStatus:
    configured: bool
    message: str


class AIProvider(Protocol):
    name: str
    label: str
    model: str
    # Contexto que conviene por defecto: «completo» o «enfocado» (ver knowledge.KnowledgeScope).
    context: str

    def status(self) -> ProviderStatus: ...

    def stream(self, *, system: str, knowledge: str, messages: list[Message]) -> Iterator[str]: ...


class DisabledProvider:
    name = "none"
    label = "Sin proveedor"
    model = ""
    context = "completo"

    def status(self) -> ProviderStatus:
        return ProviderStatus(
            False, "El asistente está desactivado en la configuración (AI_PROVIDER=none)."
        )

    def stream(self, *, system: str, knowledge: str, messages: list[Message]) -> Iterator[str]:
        raise AIProviderError(self.status().message)


class AnthropicProvider:
    name = "anthropic"
    label = "Claude (Anthropic)"
    context = "completo"

    def __init__(self, settings: Settings) -> None:
        self.model = settings.ai_model
        self._effort = settings.ai_effort
        self._max_tokens = settings.ai_max_output_tokens
        self._api_key = (settings.anthropic_api_key or "").strip() or None

    def _client(self):  # noqa: ANN202 - el tipo depende del SDK instalado
        try:
            import anthropic
        except ImportError as exc:  # pragma: no cover - dependencia declarada
            raise AIProviderError("Falta instalar el paquete «anthropic» en el backend.") from exc
        try:
            # Sin clave explícita, el SDK la busca en ANTHROPIC_API_KEY o en un
            # perfil de `ant auth login`.
            return (
                anthropic.Anthropic(api_key=self._api_key)
                if self._api_key
                else anthropic.Anthropic()
            )
        except anthropic.AnthropicError as exc:
            raise AIProviderError(
                "No hay clave de la API de Claude. Escriba ANTHROPIC_API_KEY en el archivo .env "
                "de la raíz del proyecto y reinicie el backend."
            ) from exc

    def _has_credentials(self) -> bool:
        """Solo comprueba que exista una credencial; nunca la lee ni la muestra."""
        if self._api_key:
            return True
        if any(
            os.environ.get(name, "").strip()
            for name in ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN")
        ):
            return True
        # Perfil creado con `ant auth login`.
        return (Path.home() / ".config" / "anthropic").is_dir()

    def status(self) -> ProviderStatus:
        if not self._has_credentials():
            return ProviderStatus(
                False,
                "Falta la clave de la API de Claude. Escriba ANTHROPIC_API_KEY=… en el archivo "
                ".env de la raíz del proyecto y reinicie el backend.",
            )
        try:
            self._client()
        except AIProviderError as exc:
            return ProviderStatus(False, exc.message)
        return ProviderStatus(True, f"Listo: {self.label}, modelo {self.model}.")

    def stream(self, *, system: str, knowledge: str, messages: list[Message]) -> Iterator[str]:
        import anthropic

        client = self._client()
        params: dict = {
            "model": self.model,
            "max_tokens": self._max_tokens,
            # Prompt estable primero y base de conocimiento en caché: las
            # preguntas siguientes la leen de caché mientras no cambien los datos.
            "system": [
                {"type": "text", "text": system},
                {"type": "text", "text": knowledge, "cache_control": {"type": "ephemeral"}},
            ],
            "output_config": {"effort": self._effort},
            "messages": messages,
        }
        if self.model in _FALLBACK_MODELS:
            params["betas"] = [_FALLBACK_BETA]
            params["fallbacks"] = "default"
        try:
            with client.beta.messages.stream(**params) as stream:
                yield from stream.text_stream
                final = stream.get_final_message()
            if final.stop_reason == "refusal":
                yield "\n\n_El modelo declinó responder esta consulta. Reformúlela, por favor._"
            elif final.stop_reason == "max_tokens":
                yield (
                    "\n\n_La respuesta se cortó por longitud. "
                    "Pida que continúe o acote la pregunta._"
                )
        except anthropic.AuthenticationError as exc:
            raise AIProviderError("La clave de la API de Claude no es válida.") from exc
        except anthropic.PermissionDeniedError as exc:
            raise AIProviderError("La clave no tiene permiso para usar este modelo.") from exc
        except anthropic.NotFoundError as exc:
            raise AIProviderError(
                f"El modelo «{self.model}» no existe o no está disponible."
            ) from exc
        except anthropic.RateLimitError as exc:
            raise AIProviderError(
                "Se alcanzó el límite de uso de la API. Intente en un minuto. Si se repite en "
                "cada consulta, el nivel de la cuenta no admite el tamaño de la base de "
                "conocimiento: revise sus límites de tokens por minuto en la consola de Anthropic."
            ) from exc
        except anthropic.BadRequestError as exc:
            raise AIProviderError(f"La API rechazó la consulta: {exc.message}") from exc
        except anthropic.APIStatusError as exc:
            raise AIProviderError(
                f"La API de Claude respondió con error {exc.status_code}."
            ) from exc
        except anthropic.APIConnectionError as exc:
            raise AIProviderError("No hay conexión con la API de Claude. Revise la red.") from exc


class OllamaProvider:
    """Modelo local servido por Ollama (`ollama serve`). Necesita memoria suficiente."""

    name = "ollama"
    label = "Ollama (modelo local)"
    context = "enfocado"

    def __init__(self, settings: Settings) -> None:
        self.model = settings.ollama_model
        self._base = settings.ollama_base_url.rstrip("/")

    def status(self) -> ProviderStatus:
        try:
            with urllib.request.urlopen(f"{self._base}/api/tags", timeout=2) as response:
                tags = json.load(response)
        except OSError, ValueError:
            return ProviderStatus(False, f"Ollama no responde en {self._base}.")
        names = {item.get("name") for item in tags.get("models", [])}
        if self.model not in names:
            return ProviderStatus(
                False, f"Ollama no tiene el modelo «{self.model}» (ollama pull {self.model})."
            )
        return ProviderStatus(True, f"Listo: {self.label}, modelo {self.model}.")

    def stream(self, *, system: str, knowledge: str, messages: list[Message]) -> Iterator[str]:
        body = json.dumps(
            {
                "model": self.model,
                "stream": True,
                "messages": [{"role": "system", "content": f"{system}\n\n{knowledge}"}, *messages],
            }
        ).encode("utf-8")
        request = urllib.request.Request(
            f"{self._base}/api/chat", data=body, headers={"Content-Type": "application/json"}
        )
        try:
            with urllib.request.urlopen(request, timeout=600) as response:
                for line in response:
                    if not line.strip():
                        continue
                    chunk = json.loads(line)
                    if chunk.get("error"):
                        raise AIProviderError(f"Ollama: {chunk['error']}")
                    text = (chunk.get("message") or {}).get("content")
                    if text:
                        yield text
        except urllib.error.URLError as exc:
            raise AIProviderError(f"Ollama no responde en {self._base}.") from exc


class MistralProvider:
    """API de Mistral (plan gratuito «Experiment»).

    En el plan gratuito, Mistral puede usar las consultas para entrenar sus
    modelos salvo que se desactive en la consola (Admin → Privacy). Por los
    límites por minuto del plan gratuito, usa por defecto el contexto enfocado.
    """

    name = "mistral"
    label = "Mistral AI"
    context = "enfocado"
    _API = "https://api.mistral.ai/v1"
    # Resultado de la verificación del modelo: (instante, estado).
    _checked: dict[tuple[str, str], tuple[float, ProviderStatus]] = {}

    def __init__(self, settings: Settings) -> None:
        self.model = settings.mistral_model
        self._api_key = (settings.mistral_api_key or "").strip() or None
        self._max_tokens = settings.ai_max_output_tokens
        self._temperature = settings.ai_temperature

    def _request(self, path: str, body: dict | None = None) -> urllib.request.Request:
        headers = {"Authorization": f"Bearer {self._api_key}", "Accept": "application/json"}
        data = None
        if body is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(body).encode("utf-8")
        return urllib.request.Request(f"{self._API}{path}", data=data, headers=headers)

    @staticmethod
    def _error_message(exc: urllib.error.HTTPError) -> str:
        detail = ""
        try:
            body = json.loads(exc.read().decode("utf-8") or "{}")
            detail = str(body.get("message") or body.get("detail") or "")[:300]
        except ValueError:
            pass
        if exc.code == 401:
            reason = f" Motivo de Mistral: «{detail}»." if detail else ""
            return f"La clave de Mistral no es válida (MISTRAL_API_KEY).{reason}"
        if exc.code == 402:
            return (
                "La cuenta de Mistral no tiene un plan activo. Active el plan gratuito "
                "«Experiment» en console.mistral.ai (Admin → Billing / Plans; pide verificar "
                "un número de teléfono) y vuelva a preguntar."
            )
        if exc.code == 403:
            return "La clave de Mistral no tiene acceso a este modelo o el plan no lo incluye."
        if exc.code == 429:
            return (
                "Se alcanzó el límite del plan gratuito de Mistral. Espere un minuto y vuelva a "
                "preguntar; si se repite, revise los límites en la consola de Mistral."
            )
        if exc.code == 400 and detail:
            return f"Mistral rechazó la consulta: {detail}"
        return f"Mistral respondió con error {exc.code}." + (f" {detail}" if detail else "")

    def status(self) -> ProviderStatus:
        if not self._api_key:
            return ProviderStatus(
                False,
                "Falta la clave gratuita de Mistral. Créela en console.mistral.ai (plan "
                "Experiment), escriba MISTRAL_API_KEY=… en el archivo .env de la raíz del "
                "proyecto y reinicie el backend.",
            )
        key = (self._api_key[-6:], self.model)
        cached = self._checked.get(key)
        if cached and time.monotonic() - cached[0] < 300:
            return cached[1]
        try:
            with urllib.request.urlopen(self._request("/models"), timeout=8) as response:
                models = json.load(response)
            ids = {m.get("id") for m in models.get("data", [])}
            for m in models.get("data", []):
                ids.update(m.get("aliases") or [])
            if self.model in ids:
                result = ProviderStatus(
                    True,
                    f"Listo: {self.label}, modelo {self.model}. Recuerde desactivar el "
                    "entrenamiento con sus datos en console.mistral.ai (Privacy).",
                )
            else:
                options = ", ".join(sorted(i for i in ids if i and i.endswith("-latest")))
                result = ProviderStatus(
                    False,
                    f"La cuenta de Mistral no tiene el modelo «{self.model}». Cambie "
                    f"MISTRAL_MODEL en .env. Disponibles: {options or 'ver la consola'}.",
                )
        except urllib.error.HTTPError as exc:
            result = ProviderStatus(False, self._error_message(exc))
        except OSError, ValueError:
            # Sin red no se puede verificar; se intenta igual al preguntar.
            return ProviderStatus(True, f"{self.label}, modelo {self.model} (sin verificar).")
        # Solo se recuerda el éxito: un fallo (clave recién creada, plan sin activar)
        # se vuelve a comprobar en el siguiente intento.
        if result.configured:
            self._checked[key] = (time.monotonic(), result)
        return result

    def stream(self, *, system: str, knowledge: str, messages: list[Message]) -> Iterator[str]:
        body = {
            "model": self.model,
            "stream": True,
            "max_tokens": self._max_tokens,
            "temperature": self._temperature,
            "messages": [{"role": "system", "content": f"{system}\n\n{knowledge}"}, *messages],
        }
        finish = None
        try:
            with urllib.request.urlopen(self._request("/chat/completions", body), timeout=600) as r:
                for raw in r:
                    line = raw.decode("utf-8").strip()
                    if not line.startswith("data:"):
                        continue
                    payload = line[5:].strip()
                    if payload == "[DONE]":
                        break
                    chunk = json.loads(payload)
                    for choice in chunk.get("choices") or []:
                        finish = choice.get("finish_reason") or finish
                        content = (choice.get("delta") or {}).get("content")
                        if isinstance(content, list):
                            content = "".join(
                                part.get("text", "") for part in content if isinstance(part, dict)
                            )
                        if content:
                            yield content
        except urllib.error.HTTPError as exc:
            raise AIProviderError(self._error_message(exc)) from exc
        except urllib.error.URLError as exc:
            raise AIProviderError("No hay conexión con la API de Mistral. Revise la red.") from exc
        if finish == "length":
            yield (
                "\n\n_La respuesta se cortó por longitud. Pida que continúe o acote la pregunta._"
            )


class OpenRouterProvider:
    """OpenRouter con modelos gratuitos (elección del usuario del 2026-12-08).

    - Modelo por defecto `openrouter/free`: enrutador que elige un modelo gratuito
      (la lista de gratuitos cambia a menudo).
    - Límites del plan gratuito: 20 consultas por minuto y 50 al día (1 000 al día
      tras comprar una vez 10 USD en créditos).
    - `provider.data_collection = "deny"`: solo proveedores que no guardan ni
      entrenan con los datos (regla 17). Si ningún modelo gratuito lo cumple, la
      consulta falla con un mensaje que lo explica.
    - Sin cabeceras de atribución: no se publica el nombre de la aplicación.
    """

    name = "openrouter"
    label = "OpenRouter (gratuito)"
    context = "enfocado"
    _API = "https://openrouter.ai/api/v1"
    _checked: dict[tuple[str, str], tuple[float, ProviderStatus]] = {}

    def __init__(self, settings: Settings) -> None:
        self.model = settings.openrouter_model
        self._api_key = (settings.openrouter_api_key or "").strip() or None
        self._data_collection = settings.openrouter_data_collection
        self._max_tokens = min(settings.ai_max_output_tokens, 8000)
        self._temperature = settings.ai_temperature

    def _request(self, path: str, body: dict | None = None) -> urllib.request.Request:
        headers = {"Authorization": f"Bearer {self._api_key}", "Accept": "application/json"}
        data = None
        if body is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(body).encode("utf-8")
        return urllib.request.Request(f"{self._API}{path}", data=data, headers=headers)

    def _error_message(self, code: int, detail: str) -> str:
        lowered = detail.lower()
        if code == 401:
            return "La clave de OpenRouter no es válida (OPENROUTER_API_KEY)."
        if code == 402:
            return "OpenRouter rechazó la consulta por saldo negativo en la cuenta."
        if code == 429:
            return (
                "Se alcanzó el límite gratuito de OpenRouter (20 consultas por minuto y 50 al "
                "día). Espere un minuto o vuelva mañana."
            )
        if code == 404 and ("data policy" in lowered or "endpoints" in lowered):
            return (
                "Ningún modelo gratuito disponible cumple la política de privacidad pedida "
                "(sin guardar ni entrenar con los datos). Pruebe más tarde u otro modelo "
                "(OPENROUTER_MODEL). Permitirlo (OPENROUTER_DATA_COLLECTION=allow) significa "
                "aceptar que el proveedor guarde o entrene con los datos de planta."
            )
        if "context" in lowered and ("length" in lowered or "window" in lowered):
            return (
                "La consulta excede el contexto del modelo gratuito elegido. Pruebe de nuevo "
                "(el enrutador puede elegir otro) o fije OPENROUTER_MODEL con uno de contexto "
                "mayor."
            )
        suffix = f" {detail}" if detail else ""
        return f"OpenRouter respondió con error {code}.{suffix}"

    @staticmethod
    def _detail(body: bytes) -> str:
        try:
            payload = json.loads(body.decode("utf-8") or "{}")
        except ValueError:
            return ""
        error = payload.get("error") if isinstance(payload, dict) else None
        if isinstance(error, dict):
            return str(error.get("message") or "")[:300]
        return str(payload.get("message") or "")[:300] if isinstance(payload, dict) else ""

    def status(self) -> ProviderStatus:
        if not self._api_key:
            return ProviderStatus(
                False,
                "Falta la clave gratuita de OpenRouter. Créela en openrouter.ai (Keys), "
                "escriba OPENROUTER_API_KEY=… en el archivo .env de la raíz del proyecto y "
                "reinicie el backend.",
            )
        key = (self._api_key[-6:], self.model)
        cached = self._checked.get(key)
        if cached and time.monotonic() - cached[0] < 60:
            return cached[1]
        try:
            with urllib.request.urlopen(self._request("/key"), timeout=8) as response:
                info = (json.load(response) or {}).get("data") or {}
        except urllib.error.HTTPError as exc:
            return ProviderStatus(False, self._error_message(exc.code, self._detail(exc.read())))
        except OSError, ValueError:
            return ProviderStatus(True, f"{self.label}, modelo {self.model} (sin verificar).")
        quota = info.get("free_model_daily_requests") or {}
        remaining = quota.get("remaining")
        limit = quota.get("limit")
        today = (
            f" Consultas gratuitas restantes hoy: {remaining} de {limit}."
            if remaining is not None and limit is not None
            else ""
        )
        result = ProviderStatus(True, f"Listo: {self.label}, modelo {self.model}.{today}")
        self._checked[key] = (time.monotonic(), result)
        return result

    def stream(self, *, system: str, knowledge: str, messages: list[Message]) -> Iterator[str]:
        body = {
            "model": self.model,
            "stream": True,
            "max_tokens": self._max_tokens,
            "temperature": self._temperature,
            "messages": [{"role": "system", "content": f"{system}\n\n{knowledge}"}, *messages],
            "provider": {"data_collection": self._data_collection},
        }
        finish = None
        self._checked.clear()  # el cupo diario cambia con cada consulta
        try:
            with urllib.request.urlopen(self._request("/chat/completions", body), timeout=600) as r:
                for raw in r:
                    line = raw.decode("utf-8").strip()
                    # Las líneas que empiezan por «:» son avisos de espera (keepalive).
                    if not line.startswith("data:"):
                        continue
                    payload = line[5:].strip()
                    if payload == "[DONE]":
                        break
                    chunk = json.loads(payload)
                    if isinstance(chunk.get("error"), dict):
                        error = chunk["error"]
                        raise AIProviderError(
                            self._error_message(
                                int(error.get("code") or 500), str(error.get("message") or "")
                            )
                        )
                    for choice in chunk.get("choices") or []:
                        finish = choice.get("finish_reason") or finish
                        content = (choice.get("delta") or {}).get("content")
                        if content:
                            yield content
        except urllib.error.HTTPError as exc:
            raise AIProviderError(self._error_message(exc.code, self._detail(exc.read()))) from exc
        except urllib.error.URLError as exc:
            raise AIProviderError("No hay conexión con OpenRouter. Revise la red.") from exc
        if finish == "length":
            yield (
                "\n\n_La respuesta se cortó por longitud. Pida que continúe o acote la pregunta._"
            )


def build_provider(settings: Settings) -> AIProvider:
    provider = settings.ai_provider.strip().lower()
    if provider == "openrouter":
        return OpenRouterProvider(settings)
    if provider == "mistral":
        return MistralProvider(settings)
    if provider == "anthropic":
        return AnthropicProvider(settings)
    if provider == "ollama":
        return OllamaProvider(settings)
    return DisabledProvider()
