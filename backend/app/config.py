from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings, read from environment variables or the root .env file."""

    model_config = SettingsConfigDict(env_file="../.env", extra="ignore")

    database_url: str = "postgresql+psycopg://rag:rag@localhost:5432/rag"
    redis_url: str = "redis://localhost:6379/0"
    storage_dir: str = "./storage"

    oidc_issuer_url: str = "http://localhost:8080/realms/company"
    oidc_client_id: str = "rag-assistant"
    oidc_audience: str = "rag-assistant"

    llm_base_url: str = "http://localhost:11434/v1"
    llm_model: str = "qwen3:4b"
    vlm_model: str = "qwen2.5vl:3b"
    llm_num_ctx: int = 4096

    embedding_model: str = "BAAI/bge-m3"
    embedding_device: str = "cpu"
    reranker_model: str = "BAAI/bge-reranker-v2-m3"

    ocr_langs: str = "eng"
    chunk_tokens: int = 500
    chunk_overlap: float = 0.15
    top_k_retrieve: int = 20
    top_k_final: int = 5
    min_relevance_score: float = 0.3


settings = Settings()
