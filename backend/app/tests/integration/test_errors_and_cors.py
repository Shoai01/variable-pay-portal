from collections.abc import Callable

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.core.config import Settings
from app.core.errors import ForbiddenError, NotFoundError
from app.main import create_app

INTERNAL_DETAIL = "relation salary_history does not exist; password=hunter2"


class Payload(BaseModel):
    count: int


def _app_with_test_routes(app: FastAPI) -> FastAPI:
    @app.get("/boom")
    async def boom() -> None:
        raise RuntimeError(INTERNAL_DETAIL)

    @app.get("/missing")
    async def missing() -> None:
        raise NotFoundError()

    @app.get("/denied")
    async def denied() -> None:
        raise ForbiddenError()

    @app.post("/payload")
    async def payload(body: Payload) -> Payload:
        return body

    return app


def _client(settings: Settings) -> TestClient:
    return TestClient(_app_with_test_routes(create_app(settings)), raise_server_exceptions=False)


def test_unhandled_error_returns_safe_500(app: FastAPI) -> None:
    client = TestClient(_app_with_test_routes(app), raise_server_exceptions=False)
    response = client.get("/boom")
    assert response.status_code == 500
    body = response.json()["error"]
    assert body["code"] == "internal_error"
    assert body["request_id"] == response.headers["X-Request-ID"]
    assert "hunter2" not in response.text
    assert "salary_history" not in response.text
    assert "Traceback" not in response.text
    assert response.headers["X-Content-Type-Options"] == "nosniff"


def test_app_errors_use_consistent_shape(app: FastAPI) -> None:
    client = TestClient(_app_with_test_routes(app), raise_server_exceptions=False)
    missing = client.get("/missing")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "not_found"
    denied = client.get("/denied")
    assert denied.status_code == 403
    assert denied.json()["error"]["code"] == "forbidden"


def test_unknown_route_and_wrong_method_are_safe(client: TestClient) -> None:
    not_found = client.get("/api/v1/nope")
    assert not_found.status_code == 404
    assert not_found.json()["error"]["code"] == "not_found"
    wrong_method = client.post("/api/v1/health")
    assert wrong_method.status_code == 405
    assert wrong_method.json()["error"]["code"] == "method_not_allowed"


def test_validation_errors_do_not_echo_input(app: FastAPI) -> None:
    client = TestClient(_app_with_test_routes(app), raise_server_exceptions=False)
    response = client.post("/payload", json={"count": "SENSITIVE-VALUE"})
    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert error["details"][0]["field"] == "body.count"
    assert "SENSITIVE-VALUE" not in response.text


def test_cors_allows_configured_origin(client: TestClient) -> None:
    response = client.get("/api/v1/health", headers={"Origin": "http://localhost:5173"})
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert response.headers["access-control-allow-credentials"] == "true"


def test_cors_does_not_allow_other_origin(client: TestClient) -> None:
    response = client.get("/api/v1/health", headers={"Origin": "https://evil.example.com"})
    assert "access-control-allow-origin" not in response.headers


def test_cors_preflight_for_other_origin_is_rejected(client: TestClient) -> None:
    response = client.options(
        "/api/v1/health",
        headers={"Origin": "https://evil.example.com", "Access-Control-Request-Method": "GET"},
    )
    assert response.status_code == 400
    assert "access-control-allow-origin" not in response.headers


def test_no_cors_headers_when_no_origins_configured(
    settings_factory: Callable[..., Settings],
) -> None:
    client = _client(settings_factory())
    response = client.get("/api/v1/health", headers={"Origin": "http://localhost:5173"})
    assert "access-control-allow-origin" not in response.headers


def test_production_hides_docs_and_sets_hsts(settings_factory: Callable[..., Settings]) -> None:
    client = _client(
        settings_factory(
            app_env="production",
            db_user="u",
            db_password="p",
            db_name="x",
            allowed_origins="https://pay.example.com",
        )
    )
    assert client.get("/docs").status_code == 404
    assert client.get("/openapi.json").status_code == 404
    assert "Strict-Transport-Security" in client.get("/api/v1/health").headers


def test_docs_available_in_non_production(client: TestClient) -> None:
    assert client.get("/docs").status_code == 200
