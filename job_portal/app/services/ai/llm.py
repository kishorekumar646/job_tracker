"""
Author: Kishore Kumar
Optional free LLM: any OpenAI-compatible ``/chat/completions`` endpoint (local Ollama, LM Studio,
or a hosted free tier). Returns None when it is not configured or fails, so callers fall back to rules.
"""

import logging

import httpx

from ...database import settings

logger = logging.getLogger("job_portal.ai")


def enabled() -> bool:
    return bool(settings.AI_BASE_URL and settings.AI_MODEL)


async def complete(system: str, messages: list[dict], *, max_tokens: int = 700, temperature: float = 0.4) -> str | None:
    if not enabled():
        return None
    headers = {"Authorization": f"Bearer {settings.AI_API_KEY}"} if settings.AI_API_KEY else {}
    body = {
        "model": settings.AI_MODEL,
        "messages": [{"role": "system", "content": system}, *messages],
        "max_tokens": max_tokens,
        "temperature": temperature,
    }
    try:
        async with httpx.AsyncClient(timeout=settings.AI_TIMEOUT_SECONDS) as client:
            res = await client.post(settings.AI_BASE_URL.rstrip("/") + "/chat/completions", json=body, headers=headers)
            res.raise_for_status()
            content = res.json()["choices"][0]["message"]["content"]
            return content.strip() or None
    except Exception as exc:  # network, quota, malformed response: use the rule engine instead
        logger.warning("AI model call failed, using built-in engine: %s", exc)
        return None
