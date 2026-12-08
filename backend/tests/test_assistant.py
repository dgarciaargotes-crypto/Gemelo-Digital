"""Asistente técnico con IA (ADR-025).

Las pruebas nunca llaman a una API real (AGENTS, regla 41): el proveedor se
sustituye por uno simulado que registra lo que recibe. Datos sintéticos DEMO.
"""

from __future__ import annotations

import io
import json
import urllib.error
from collections.abc import Iterator

import pymupdf
from app.ai.knowledge import KnowledgeScope, build_knowledge
from app.ai.prompts import SYSTEM_PROMPT
from app.ai.providers import (
    AIProviderError,
    MistralProvider,
    OpenRouterProvider,
    ProviderStatus,
)
from app.core.config import Settings
from tests.test_electrical_reports import _synthetic_report
from tests.test_prueba_motor_history import make_reference

API = "/api/v1"


class FakeProvider:
    name = "fake"
    label = "Proveedor simulado"
    model = "demo-model"
    context = "completo"

    def __init__(self, *, configured: bool = True, fail: str | None = None) -> None:
        self.configured = configured
        self.fail = fail
        self.calls: list[dict] = []

    def status(self) -> ProviderStatus:
        return ProviderStatus(
            self.configured, "listo" if self.configured else "Falta la clave DEMO."
        )

    def stream(self, *, system: str, knowledge: str, messages: list[dict]) -> Iterator[str]:
        self.calls.append({"system": system, "knowledge": knowledge, "messages": messages})
        yield "Primera parte. "
        if self.fail:
            raise AIProviderError(self.fail)
        yield "Segunda parte."


def _events(response) -> list[dict]:
    return [json.loads(line) for line in response.text.splitlines() if line.strip()]


def _motor_with_report(client) -> str:
    asset = client.post(
        f"{API}/assets", json={"unit_code": "U1", "name": "Motor pulverizador de carbón A – U1"}
    )
    assert asset.status_code in (200, 201), asset.text
    report = client.post(
        f"{API}/units/U1/electrical-reports",
        files={"file": ("informe.pdf", _synthetic_report(), "application/pdf")},
    )
    assert report.status_code == 201, report.text
    return asset.json()["id"]


def _normative_pdf(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text, fontsize=10)
    return doc.tobytes()


def test_knowledge_includes_results_and_normatives(app, client) -> None:
    _motor_with_report(client)
    reference = make_reference(client, code="DEMO-43", scope="Resistencia de aislamiento DEMO")
    attached = client.post(
        f"{API}/normative-references/{reference['id']}/files",
        files={
            "file": ("demo.pdf", _normative_pdf("Texto normativo DEMO sobre IP"), "application/pdf")
        },
        data={"kind": "vista_previa"},
    )
    assert attached.status_code == 201, attached.text

    with app.state.session_factory() as session:
        first = build_knowledge(session, app.state.storage)
        second = build_knowledge(session, app.state.storage)

    text = first.text
    assert "Motor pulverizador de carbón A – U1" in text
    assert "fabricante=MITSUBISHI" in text
    assert "prueba OFF-LINE 2026-10-06" in text
    assert "DEMO DEMO-43" in text and "Resistencia de aislamiento DEMO" in text
    assert "Texto normativo DEMO sobre IP" in text
    assert first.stats.results == 1 and first.stats.normative_files == 1
    # Mismo texto para los mismos datos: la caché del proveedor funciona.
    assert first.text == second.text


def test_status_reports_provider_and_knowledge(app, client) -> None:
    app.state.ai_provider = FakeProvider(configured=False)
    body = client.get(f"{API}/assistant/status").json()
    assert body["configured"] is False
    assert body["message"] == "Falta la clave DEMO."
    assert body["knowledge"]["motors"] == 0
    assert {item["id"] for item in body["quick_prompts"]} == {"fleet", "caution", "anomalies"}


def test_chat_streams_answer_with_knowledge_and_focus(app, client) -> None:
    asset_id = _motor_with_report(client)
    provider = FakeProvider()
    app.state.ai_provider = provider

    response = client.post(
        f"{API}/assistant/chat",
        json={
            "messages": [{"role": "user", "content": "¿Cómo está este motor?"}],
            "focus": {"asset_id": asset_id},
        },
    )
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/x-ndjson")
    events = _events(response)
    assert (
        "".join(e["text"] for e in events if e["type"] == "text") == "Primera parte. Segunda parte."
    )
    assert events[-1] == {"type": "done"}

    call = provider.calls[0]
    assert call["system"] == SYSTEM_PROMPT
    assert "fabricante=MITSUBISHI" in call["knowledge"]
    last = call["messages"][-1]["content"]
    assert "Motor pulverizador de carbón A – U1" in last.splitlines()[0]
    assert last.endswith("¿Cómo está este motor?")


def test_chat_reports_provider_errors_in_the_stream(app, client) -> None:
    app.state.ai_provider = FakeProvider(fail="La clave DEMO no es válida.")
    response = client.post(
        f"{API}/assistant/chat", json={"messages": [{"role": "user", "content": "Hola"}]}
    )
    events = _events(response)
    assert events[0] == {"type": "text", "text": "Primera parte. "}
    assert events[-1] == {"type": "error", "message": "La clave DEMO no es válida."}


def test_chat_requires_a_configured_provider_and_a_valid_conversation(app, client) -> None:
    app.state.ai_provider = FakeProvider(configured=False)
    blocked = client.post(
        f"{API}/assistant/chat", json={"messages": [{"role": "user", "content": "Hola"}]}
    )
    assert blocked.status_code == 503
    assert blocked.json()["error"]["code"] == "assistant_not_configured"

    app.state.ai_provider = FakeProvider()
    invalid = client.post(
        f"{API}/assistant/chat",
        json={
            "messages": [
                {"role": "user", "content": "Hola"},
                {"role": "assistant", "content": "¿Sí?"},
            ]
        },
    )
    assert invalid.status_code == 422


# --- Modo enfocado (planes gratuitos) -------------------------------------------


def test_focused_knowledge_details_only_the_focus_and_picks_relevant_norm_pages(app, client):
    asset_id = _motor_with_report(client)
    other = client.post(f"{API}/assets", json={"unit_code": "U2", "name": "Motor DEMO B – U2"})
    assert other.status_code in (200, 201), other.text
    reference = make_reference(client, code="DEMO-IR")
    pdf = pymupdf.open()
    pdf.new_page().insert_text((72, 72), "Scope of the DEMO document", fontsize=10)
    pdf.new_page().insert_text(
        (72, 72), "Insulation resistance and polarization index", fontsize=10
    )
    attached = client.post(
        f"{API}/normative-references/{reference['id']}/files",
        files={"file": ("demo.pdf", pdf.tobytes(), "application/pdf")},
        data={"kind": "vista_previa"},
    )
    assert attached.status_code == 201, attached.text

    with app.state.session_factory() as session:
        storage = app.state.storage
        focused = build_knowledge(
            session,
            storage,
            KnowledgeScope("enfocado", asset_id=asset_id, question="índice de polarización"),
        ).text
        elsewhere = build_knowledge(
            session, storage, KnowledgeScope("enfocado", unit_code="U2", question="aislamiento")
        ).text

    # El motor en pantalla lleva el detalle completo; fuera de foco, solo el resumen.
    assert "fabricante=MITSUBISHI" in focused
    assert "fabricante=MITSUBISHI" not in elsewhere
    assert "#### Resumen · " in elsewhere
    # La pregunta en español encuentra la página en inglés.
    assert "Insulation resistance and polarization index" in focused
    # La página sin relación con la pregunta queda fuera.
    assert "Scope of the DEMO document" not in focused


def test_chat_uses_the_provider_context_mode(app, client):
    asset_id = _motor_with_report(client)
    provider = FakeProvider()
    provider.context = "enfocado"
    app.state.ai_provider = provider
    status = client.get(f"{API}/assistant/status").json()
    assert status["context"] == "enfocado"

    client.post(
        f"{API}/assistant/chat",
        json={"messages": [{"role": "user", "content": "Hola"}], "focus": {"unit_code": "u2"}},
    )
    knowledge = provider.calls[0]["knowledge"]
    assert "Modo enfocado" in knowledge
    assert asset_id  # el motor de U1 queda solo como resumen
    assert "fabricante=MITSUBISHI" not in knowledge


# --- Adaptador de Mistral (sin red: se simula urlopen) --------------------------


class _Response:
    def __init__(self, lines: list[bytes] | None = None, body: dict | None = None) -> None:
        self._lines = lines or []
        self._body = json.dumps(body or {}).encode()

    def __enter__(self):
        return self

    def __exit__(self, *exc) -> None:
        return None

    def __iter__(self):
        return iter(self._lines)

    def read(self, *args) -> bytes:
        return self._body


def _mistral(monkeypatch, handler) -> MistralProvider:
    monkeypatch.setattr("app.ai.providers.urllib.request.urlopen", handler)
    MistralProvider._checked.clear()
    return MistralProvider(Settings(mistral_api_key="demo-key-123456", mistral_model="demo-large"))


def test_mistral_without_key_is_not_configured() -> None:
    status = MistralProvider(Settings(mistral_api_key=None)).status()
    assert status.configured is False
    assert "MISTRAL_API_KEY" in status.message


def test_mistral_checks_the_model_and_streams_the_answer(monkeypatch) -> None:
    sent: list[dict] = []

    def handler(request, timeout=None):
        assert request.get_header("Authorization") == "Bearer demo-key-123456"
        if request.full_url.endswith("/models"):
            return _Response(body={"data": [{"id": "demo-large-2612", "aliases": ["demo-large"]}]})
        sent.append(json.loads(request.data))
        return _Response(
            [
                b'data: {"choices":[{"delta":{"content":"Motor "}}]}\n',
                b"\n",
                b'data: {"choices":[{"delta":{"content":[{"type":"text","text":"DEMO"}]}}]}\n',
                b'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n',
                b"data: [DONE]\n",
            ]
        )

    provider = _mistral(monkeypatch, handler)
    assert provider.status().configured is True
    text = "".join(
        provider.stream(system="S", knowledge="K", messages=[{"role": "user", "content": "Q"}])
    )
    assert text == "Motor DEMO"
    assert sent[0]["model"] == "demo-large" and sent[0]["stream"] is True
    assert sent[0]["messages"][0] == {"role": "system", "content": "S\n\nK"}


def test_mistral_reports_unknown_model_and_bad_key(monkeypatch) -> None:
    provider = _mistral(
        monkeypatch,
        lambda request, timeout=None: _Response(body={"data": [{"id": "otro-latest"}]}),
    )
    status = provider.status()
    assert status.configured is False and "otro-latest" in status.message

    def unauthorized(request, timeout=None):
        raise urllib.error.HTTPError(request.full_url, 401, "Unauthorized", {}, io.BytesIO(b"{}"))

    provider = _mistral(monkeypatch, unauthorized)
    assert "no es válida" in provider.status().message
    try:
        list(provider.stream(system="S", knowledge="K", messages=[]))
    except AIProviderError as exc:
        assert "no es válida" in exc.message
    else:  # pragma: no cover
        raise AssertionError("Se esperaba AIProviderError")


# --- Adaptador de OpenRouter (sin red: se simula urlopen) -----------------------


def _openrouter(monkeypatch, handler) -> OpenRouterProvider:
    monkeypatch.setattr("app.ai.providers.urllib.request.urlopen", handler)
    OpenRouterProvider._checked.clear()
    return OpenRouterProvider(Settings(openrouter_api_key="demo-or-key-123456"))


def test_openrouter_without_key_is_not_configured() -> None:
    status = OpenRouterProvider(Settings(openrouter_api_key=None)).status()
    assert status.configured is False
    assert "OPENROUTER_API_KEY" in status.message


def test_openrouter_reports_quota_and_streams_with_privacy(monkeypatch) -> None:
    sent: list[dict] = []

    def handler(request, timeout=None):
        assert request.get_header("Authorization") == "Bearer demo-or-key-123456"
        # Sin cabeceras de atribución: no se publica el nombre de la aplicación.
        assert request.get_header("Http-referer") is None
        if request.full_url.endswith("/key"):
            quota = {"used": 3, "limit": 50, "remaining": 47}
            return _Response(body={"data": {"free_model_daily_requests": quota}})
        sent.append(json.loads(request.data))
        return _Response(
            [
                b": OPENROUTER PROCESSING\n",
                b'data: {"choices":[{"delta":{"content":"Motor ","role":"assistant"}}]}\n',
                b'data: {"choices":[{"delta":{"content":"DEMO"},"finish_reason":"stop"}]}\n',
                b"data: [DONE]\n",
            ]
        )

    provider = _openrouter(monkeypatch, handler)
    status = provider.status()
    assert status.configured is True and "47 de 50" in status.message
    text = "".join(
        provider.stream(system="S", knowledge="K", messages=[{"role": "user", "content": "Q"}])
    )
    assert text == "Motor DEMO"
    assert sent[0]["model"] == "openrouter/free"
    assert sent[0]["provider"] == {"data_collection": "deny"}


def test_openrouter_explains_limits_and_midstream_errors(monkeypatch) -> None:
    def rate_limited(request, timeout=None):
        body = io.BytesIO(b'{"error":{"code":429,"message":"Rate limit exceeded"}}')
        raise urllib.error.HTTPError(request.full_url, 429, "Too Many", {}, body)

    provider = _openrouter(monkeypatch, rate_limited)
    try:
        list(provider.stream(system="S", knowledge="K", messages=[]))
    except AIProviderError as exc:
        assert "50 al día" in exc.message
    else:  # pragma: no cover
        raise AssertionError("Se esperaba AIProviderError")

    def midstream(request, timeout=None):
        return _Response(
            [
                b'data: {"choices":[{"delta":{"content":"Hola"}}]}\n',
                b'data: {"error":{"code":502,"message":"Provider disconnected"},'
                b'"choices":[{"finish_reason":"error"}]}\n',
            ]
        )

    provider = _openrouter(monkeypatch, midstream)
    received: list[str] = []
    try:
        for part in provider.stream(system="S", knowledge="K", messages=[]):
            received.append(part)
    except AIProviderError as exc:
        assert "502" in exc.message and "Provider disconnected" in exc.message
    else:  # pragma: no cover
        raise AssertionError("Se esperaba AIProviderError")
    assert received == ["Hola"]
