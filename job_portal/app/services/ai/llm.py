"""
Author: Kishore Kumar
Optional free LLM: any OpenAI-compatible ``/chat/completions`` endpoint (local Ollama, LM Studio,
or a hosted free tier). Returns None when it is not configured or fails, so callers fall back to rules.
"""

import logging

import httpx

from ...database import settings

logger = logging.getLogger("job_portal.ai")


# Free-to-use engines that speak the OpenAI chat-completions protocol. Only a key is needed (Ollama needs none).
# Model names change over time; override with AI_MODEL if a provider retires one.
PRESETS: dict[str, tuple[str, str]] = {
    "ollama": ("http://localhost:11434/v1", "llama3.1"),
    "groq": ("https://api.groq.com/openai/v1", "llama-3.1-8b-instant"),
    "openrouter": ("https://openrouter.ai/api/v1", "meta-llama/llama-3.3-70b-instruct:free"),
    "gemini": ("https://generativelanguage.googleapis.com/v1beta/openai", "gemini-2.0-flash"),
}


def config() -> tuple[str, str, str] | None:
    """(base_url, model, api_key) from AI_PROVIDER presets plus explicit overrides, or None when unconfigured."""
    base, model = PRESETS.get(settings.AI_PROVIDER.strip().lower(), ("", ""))
    base, model = settings.AI_BASE_URL or base, settings.AI_MODEL or model
    return (base, model, settings.AI_API_KEY) if base and model else None


def provider_name() -> str | None:
    return (settings.AI_PROVIDER.strip().lower() or "custom") if config() else None


def enabled() -> bool:
    return config() is not None


async def complete(system: str, messages: list[dict], *, max_tokens: int = 700, temperature: float = 0.4) -> str | None:
    cfg = config()
    if not cfg:
        return None
    base_url, model, api_key = cfg
    headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
    body = {
        "model": model,
        "messages": [{"role": "system", "content": system}, *messages],
        "max_tokens": max_tokens,
        "temperature": temperature,
    }
    try:
        async with httpx.AsyncClient(timeout=settings.AI_TIMEOUT_SECONDS) as client:
            res = await client.post(base_url.rstrip("/") + "/chat/completions", json=body, headers=headers)
            res.raise_for_status()
            content = res.json()["choices"][0]["message"]["content"]
            return content.strip() or None
    except Exception as exc:  # network, quota, malformed response: use the rule engine instead
        logger.warning("AI model call failed, using built-in engine: %s", exc)
        return None
