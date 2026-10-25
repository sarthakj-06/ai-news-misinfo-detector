from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field
import sys


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Auth
    ai_service_token: str = Field(
        min_length=32, description="Shared secret for API authentication"
    )

    # Gemini
    gemini_api_key: str = Field(min_length=1, description="Google Gen AI API key")
    gemini_model: str = Field(
        default="gemini-2.0-flash", description="Gemini model name (required)"
    )

    # LLM settings
    llm_timeout_seconds: int = Field(default=60, ge=10, le=300)
    llm_max_output_tokens: int = Field(default=8192, ge=256, le=65536)

    # Service
    log_level: str = Field(default="INFO")
    port: int = Field(default=8001, ge=1024, le=65535)
    host: str = Field(default="0.0.0.0")


def get_settings() -> Settings:
    try:
        return Settings()  # type: ignore[call-arg]
    except Exception as e:
        print(f"[CONFIG] AI service configuration error: {e}", file=sys.stderr)
        sys.exit(1)


settings = get_settings()
