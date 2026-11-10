from pathlib import Path

import pytest

from app.config import Settings


@pytest.mark.parametrize(
    ("name", "value"),
    [
        ("DATABASE_URL", "postgresql+psycopg://test@localhost/test"),
        ("REDIS_URL", "redis://localhost:6380/1"),
        ("OIDC_ISSUER_URL", "http://localhost:8081/realms/test"),
        ("LLM_BASE_URL", "http://localhost:11435/v1"),
        ("LLM_MODEL", "test-answer-model"),
        ("VLM_MODEL", "test-vision-model"),
        ("EMBEDDING_MODEL", "test-embedding-model"),
        ("EMBEDDING_DEVICE", "cuda"),
        ("RERANKER_MODEL", "test-reranker-model"),
    ],
)
def test_models_and_urls_can_be_overridden(
    monkeypatch: pytest.MonkeyPatch, name: str, value: str
) -> None:
    monkeypatch.setenv(name, value)

    settings = Settings(_env_file=None)

    assert getattr(settings, name.lower()) == value


def test_environment_overrides_dotenv(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    env_file = tmp_path / ".env"
    env_file.write_text(
        "LLM_MODEL=dotenv-model\nLLM_BASE_URL=http://localhost:11436/v1\nLLM_NUM_CTX=8192\n",
        encoding="utf-8",
    )
    monkeypatch.delenv("LLM_BASE_URL", raising=False)
    monkeypatch.delenv("LLM_NUM_CTX", raising=False)
    monkeypatch.setenv("LLM_MODEL", "environment-model")

    settings = Settings(_env_file=env_file)

    assert settings.llm_model == "environment-model"
    assert settings.llm_base_url == "http://localhost:11436/v1"
    assert settings.llm_num_ctx == 8192
