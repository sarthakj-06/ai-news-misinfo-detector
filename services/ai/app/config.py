from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field
from typing import Optional
import sys


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Auth
    ai_service_token: str = Field(
        min_length=32, description="Shared secret for API authentication"
    )

    # Groq — optional; preferred when GROQ_API_KEY is set
    groq_api_key: Optional[str] = Field(
        default=None, description="Groq API key (starts with gsk_)"
    )
    groq_model: str = Field(
        default="openai/gpt-oss-120b", description="Groq model name"
    )

    # Gemini — optional; service starts in mock mode if neither Groq nor Gemini is set
    gemini_api_key: Optional[str] = Field(
        default=None, description="Google Gen AI API key (starts with AIzaSy)"
    )
    gemini_model: str = Field(
        default="gemini-2.0-flash", description="Gemini model name"
    )

    # LLM settings
    llm_timeout_seconds: int = Field(default=60, ge=10, le=300)
    llm_max_output_tokens: int = Field(default=8192, ge=256, le=65536)
    llm_temperature: float = Field(default=0.1, ge=0.0, le=1.0)

    # Pipeline limits
    max_claims: int = Field(default=8, ge=1, le=20)
    max_sources_per_claim: int = Field(default=6, ge=1, le=20)
    evidence_chars: int = Field(default=1500, ge=100, le=10000)
    max_article_chars: int = Field(default=30000, ge=1000, le=100000)

    # Service
    environment: str = Field(default="development")
    log_level: str = Field(default="INFO")
    port: int = Field(default=8001, ge=1024, le=65535)
    host: str = Field(default="0.0.0.0")

    @property
    def groq_available(self) -> bool:
        return bool(
            self.groq_api_key
            and len(self.groq_api_key) > 20
            and not self.groq_api_key.startswith(("PASTE", "CHANGE_ME"))
        )

    @property
    def gemini_available(self) -> bool:
        return bool(
            self.gemini_api_key
            and self.gemini_api_key != "PASTE_YOUR_GEMINI_KEY_HERE"
            and len(self.gemini_api_key) > 20
            and not self.gemini_api_key.startswith(("PASTE", "CHANGE_ME"))
        )

    @property
    def llm_available(self) -> bool:
        return self.groq_available or self.gemini_available


def get_settings() -> Settings:
    try:
        return Settings()  # type: ignore[call-arg]
    except Exception as e:
        print(f"[CONFIG] AI service configuration error: {e}", file=sys.stderr)
        sys.exit(1)


settings = get_settings()
