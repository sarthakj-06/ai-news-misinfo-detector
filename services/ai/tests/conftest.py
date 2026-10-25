"""Test configuration for Verity AI service tests."""
import os
import pytest

# Set required env vars before importing app
os.environ.setdefault("AI_SERVICE_TOKEN", "dev-ai-service-token-please-change-this-32chrs")
os.environ.setdefault("GEMINI_API_KEY", "")
os.environ.setdefault("GEMINI_MODEL", "gemini-2.0-flash")
