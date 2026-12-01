"""
Author: Kishore Kumar
AI resume editing: rule-based commands, safe use of an optional free AI model, quotas and provider presets.
"""

import pytest
from helpers import register
from test_resume_tools import API, RESUME, _store_resume

from app.database import settings
from app.services.ai import editor, llm


@pytest.mark.asyncio
async def test_rules_remove_and_add_skills(client, user):
    r = (await client.post(f"{API}/tools/ai/edit", json={"resume_text": RESUME, "instruction": "remove Java from skills"})).json()
    assert r["engine"] == "rules" and r["changed"] and "Languages: Python, JavaScript" in r["content"] and "Java," not in r["content"]
    a = (await client.post(f"{API}/tools/ai/edit", json={"resume_text": RESUME, "instruction": "add Kubernetes and Terraform to skills"})).json()
    assert a["changed"] and "Kubernetes" in a["content"] and "Terraform" in a["content"]


@pytest.mark.asyncio
async def test_rules_strengthen_bullets_never_invent_numbers(client, user):
    r = (await client.post(f"{API}/tools/ai/edit", json={"resume_text": RESUME, "instruction": "improve my bullets"})).json()
    assert r["changed"] and "Responsible for managing" not in r["content"]
    assert editor._numbers(r["content"]) <= editor._numbers(RESUME)


@pytest.mark.asyncio
async def test_summary_and_unknown_requests(client, user):
    s = (await client.post(f"{API}/tools/ai/edit", json={"resume_text": RESUME, "instruction": "rewrite my summary"})).json()
    assert s["changed"] and "Hardworking team player" not in s["content"]
    u = (await client.post(f"{API}/tools/ai/edit", json={"resume_text": RESUME, "instruction": "translate this into French"})).json()
    assert not u["changed"] and u["content"].strip() == RESUME.strip() and "free AI model" in u["explanation"]


@pytest.mark.asyncio
async def test_only_real_edits_use_credits_and_free_plan_is_capped(client, user):
    await client.post(f"{API}/tools/ai/edit", json={"resume_text": RESUME, "instruction": "translate this into French"})
    used = lambda u: next(x for x in u["usage"] if x["feature"] == "ai_edit")["used"]  # noqa: E731
    assert used((await client.get(f"{API}/tools/usage")).json()) == 0
    for _ in range(10):
        assert (await client.post(f"{API}/tools/ai/edit", json={"resume_text": RESUME, "instruction": "improve my bullets"})).status_code == 200
    assert (await client.post(f"{API}/tools/ai/edit", json={"resume_text": RESUME, "instruction": "improve my bullets"})).status_code == 402


@pytest.mark.asyncio
async def test_saved_document_edit_and_privacy(client, user):
    doc = (await client.post(f"{API}/tools/documents", json={"title": "Mine", "content": RESUME})).json()
    ok = await client.post(f"{API}/tools/ai/edit", json={"document_id": doc["id"], "instruction": "improve my bullets"})
    assert ok.status_code == 200 and ok.json()["changed"]
    await client.post("/api/v1/auth/logout")
    await register(client, email="other@gmail.com", name="Other Person")
    assert (await client.post(f"{API}/tools/ai/edit", json={"document_id": doc["id"], "instruction": "improve my bullets"})).status_code == 404


@pytest.mark.asyncio
async def test_ai_model_answer_is_used_only_when_safe(monkeypatch):
    monkeypatch.setattr(llm, "enabled", lambda: True)

    async def good(system, messages, **kw):
        return '```json\n{"resume": "' + RESUME.replace("Hardworking team player.", "Engineer who ships reliable services.").replace("\n", "\\n") + '", "explanation": "Rewrote the summary."}\n```'

    monkeypatch.setattr(llm, "complete", good)
    r = await editor.edit(RESUME, "make my summary stronger")
    assert r["engine"] == "ai" and "ships reliable services" in r["content"]

    async def invents(system, messages, **kw):
        return '{"resume": "' + RESUME.replace("Hardworking team player.", "Grew revenue by 300%.").replace("\n", "\\n") + '", "explanation": "x"}'

    monkeypatch.setattr(llm, "complete", invents)
    r = await editor.edit(RESUME, "remove Java from skills")
    assert r["engine"] == "rules" and "300%" not in r["content"], "invented numbers must be rejected"


def test_provider_presets(monkeypatch):
    for name in ("AI_BASE_URL", "AI_MODEL", "AI_API_KEY"):
        monkeypatch.setattr(settings, name, "")
    monkeypatch.setattr(settings, "AI_PROVIDER", "")
    assert llm.config() is None and llm.provider_name() is None
    monkeypatch.setattr(settings, "AI_PROVIDER", "Groq")
    base, model, _ = llm.config()
    assert base.startswith("https://api.groq.com") and model and llm.provider_name() == "groq"
    monkeypatch.setattr(settings, "AI_MODEL", "my-model")
    assert llm.config()[1] == "my-model"
