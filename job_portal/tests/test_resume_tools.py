"""
Author: Kishore Kumar
AI resume tools (analysis, tailoring, cover letters, assistant, export) and Free / Pro / Elite plans.
"""

from datetime import datetime, timedelta

import pytest
from helpers import register
from sqlalchemy import select

from app.database import async_session_factory
from app.models import Order, User, UserProfile

API = "/api/v1"

RESUME = """ASHA KUMAR
asha@gmail.com | +91 98765 43210 | linkedin.com/in/asha

SUMMARY
Hardworking team player.

EXPERIENCE
Software Engineer, Acme Corp (2019 - 2024)
- Responsible for managing the release process for 12 microservices
- Worked on React dashboards used by 5,000 users
- Built CI/CD pipelines with Jenkins and Docker, cutting deploy time by 40%

EDUCATION
B.Tech Computer Science, VIT, 2019

SKILLS
Languages: Java, Python, JavaScript
Tools: Docker, Jenkins, Git, AWS
"""

JD = ("We are looking for a Senior Software Engineer with strong experience in Python, React and AWS. "
      "You will build microservices, own CI/CD pipelines with Kubernetes and Terraform, and mentor engineers. "
      "Kubernetes experience required.")


async def _set_plan(email: str, plan: str, days: int = 30):
    async with async_session_factory() as db:
        user = await db.scalar(select(User).where(User.email == email))
        user.plan, user.plan_expires_at = plan, datetime.utcnow() + timedelta(days=days)
        await db.commit()


async def _store_resume(email: str):
    async with async_session_factory() as db:
        user = await db.scalar(select(User).where(User.email == email))
        profile = await db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))
        if not profile:
            profile = UserProfile(user_id=user.id, skills=[])
            db.add(profile)
        profile.resume_text, profile.phone = RESUME, "+91 98765 43210"
        await db.commit()


async def test_public_plan_catalogue(client):
    res = await client.get(f"{API}/billing/plans")
    assert res.status_code == 200
    plans = {p["id"]: p for p in res.json()["plans"]}
    assert set(plans) == {"free", "pro", "elite"}
    pro = {c["cycle"]: c for c in plans["pro"]["prices"]}
    elite = {c["cycle"]: c for c in plans["elite"]["prices"]}
    assert (pro["monthly"]["price"], pro["half_yearly"]["price"], pro["yearly"]["price"]) == (499, 2499, 3999)
    assert (elite["monthly"]["price"], elite["half_yearly"]["price"], elite["yearly"]["price"]) == (999, 4999, 7999)
    assert elite["monthly"]["intro_price"] == 499 and pro["monthly"]["intro_price"] is None
    assert pro["yearly"]["savings"] == 499 * 12 - 3999
    assert plans["free"]["quotas"]["tailor"] == 3 and plans["elite"]["quotas"]["tailor"] is None


async def test_free_quota_blocks_fourth_analysis(client, user):
    await _store_resume(user["email"])
    for _ in range(3):
        res = await client.post(f"{API}/tools/analyze", json={})
        assert res.status_code == 200, res.text
        body = res.json()
        assert 0 <= body["score"] <= 100 and body["breakdown"] and body["checks"]
    blocked = await client.post(f"{API}/tools/analyze", json={})
    assert blocked.status_code == 402 and "Free plan" in blocked.json()["detail"]
    # rescoring has its own allowance
    assert (await client.post(f"{API}/tools/analyze", json={"rescore": True, "resume_text": RESUME})).status_code == 200
    usage = {u["feature"]: u for u in (await client.get(f"{API}/billing/me")).json()["usage"]}
    assert usage["analysis"]["used"] == 3 and usage["analysis"]["limit"] == 3 and usage["rescore"]["used"] == 1


async def test_elite_is_unlimited(client, user):
    await _set_plan(user["email"], "elite")
    for _ in range(5):
        assert (await client.post(f"{API}/tools/analyze", json={"resume_text": RESUME})).status_code == 200
    usage = (await client.get(f"{API}/tools/usage")).json()
    assert usage["plan"] == "elite" and all(u["limit"] is None for u in usage["usage"])


async def test_analyze_with_job_description(client, user):
    res = await client.post(f"{API}/tools/analyze", json={"resume_text": RESUME, "job_description": JD})
    kw = res.json()["keywords"]
    assert "Python" in kw["matched"] and "Kubernetes" in kw["missing"]
    assert any(f["suggestion"] == "Managed the release process for 12 microservices" for f in res.json()["bullet_feedback"])


async def test_analyze_requires_resume(client, user):
    assert (await client.post(f"{API}/tools/analyze", json={})).status_code == 400
    assert (await client.get(f"{API}/tools/resume")).json()["text"] is None
    await _store_resume(user["email"])
    assert (await client.get(f"{API}/tools/resume")).json()["text"] == RESUME


async def test_tailor_saves_document_and_only_adds_confirmed_keywords(client, user):
    await _store_resume(user["email"])
    short = await client.post(f"{API}/tools/tailor", json={"job_description": "too short"})
    assert short.status_code == 422
    res = await client.post(f"{API}/tools/tailor", json={
        "job_description": JD, "job_title": "Senior Software Engineer", "company": "Globex", "include_keywords": ["Kubernetes"],
    })
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["score_after"] >= body["score_before"]
    assert "Kubernetes" in body["content"] and "Terraform" not in body["content"]
    assert "Responsible for" not in body["content"] and "Managed the release process" in body["content"]
    assert body["document"]["kind"] == "resume" and body["document"]["company"] == "Globex"
    letter = await client.post(f"{API}/tools/cover-letters", json={"resume_document_id": body["document"]["id"]})
    assert letter.status_code == 201 and "Globex" in letter.json()["content"]
    docs = (await client.get(f"{API}/tools/documents?kind=resume")).json()
    assert [d["id"] for d in docs] == [body["document"]["id"]]


async def test_tailor_from_saved_job(client, user):
    await _store_resume(user["email"])
    job = (await client.post(f"{API}/jobs", json={
        "title": "Platform Engineer", "company": "Initech", "job_url": "https://example.com/j/1", "description": JD,
    })).json()
    res = await client.post(f"{API}/tools/tailor", json={"job_id": job["id"]})
    assert res.status_code == 200, res.text
    assert res.json()["document"]["job_title"] == "Platform Engineer" and res.json()["document"]["job_id"] == job["id"]


async def test_cover_letter_and_document_ownership(client, user):
    await _store_resume(user["email"])
    missing = await client.post(f"{API}/tools/cover-letters", json={"job_description": JD})
    assert missing.status_code == 422
    res = await client.post(f"{API}/tools/cover-letters", json={
        "job_description": JD, "job_title": "Senior Software Engineer", "company": "Globex", "tone": "enthusiastic",
        "hiring_manager": "Ms. Rao",
    })
    assert res.status_code == 201, res.text
    letter = res.json()
    assert letter["kind"] == "cover_letter" and "Dear Ms. Rao," in letter["content"] and "Globex" in letter["content"]
    edited = await client.patch(f"{API}/tools/documents/{letter['id']}", json={"content": "Edited", "template": "modern"})
    assert edited.json()["content"] == "Edited" and edited.json()["template"] == "modern"
    assert (await client.patch(f"{API}/tools/documents/{letter['id']}", json={"template": "fancy"})).status_code == 422

    await client.post(f"{API}/auth/logout")
    await register(client, "other@gmail.com", "Other")
    assert (await client.get(f"{API}/tools/documents/{letter['id']}")).status_code == 404
    assert (await client.delete(f"{API}/tools/documents/{letter['id']}")).status_code == 404


@pytest.mark.parametrize("fmt,magic", [("pdf", b"%PDF"), ("docx", b"PK"), ("txt", b"ASHA")])
async def test_render_templates(client, user, fmt, magic):
    templates = (await client.get(f"{API}/tools/templates")).json()
    assert {t["id"] for t in templates} >= {"classic", "modern", "compact"}
    for t in templates:
        res = await client.post(f"{API}/tools/render", json={"content": RESUME, "format": fmt, "template": t["id"], "title": "Asha CV"})
        assert res.status_code == 200 and res.content.startswith(magic)
        assert 'filename="Asha_CV.' in res.headers["content-disposition"]


async def test_assistant_asks_before_drafting_and_meters_credits(client, user):
    await _store_resume(user["email"])
    state = (await client.get(f"{API}/tools/assistant")).json()
    assert state["messages"] == [] and state["limit"] == 20 and state["suggestions"]
    first = (await client.post(f"{API}/tools/assistant/messages", json={"message": "Help me write a summary"})).json()
    assert "questions" in first["messages"][-1]["content"]
    second = (await client.post(f"{API}/tools/assistant/messages", json={"message": "Role: Backend Engineer; 5 years; cut costs by 20%"})).json()
    assert "Backend Engineer with 5+ years" in second["messages"][-1]["content"] and second["used"] == 2
    review = (await client.post(f"{API}/tools/assistant/messages", json={"message": "review my resume"})).json()
    assert "/100" in review["messages"][-1]["content"]
    assert (await client.delete(f"{API}/tools/assistant")).status_code == 204
    assert (await client.get(f"{API}/tools/assistant")).json()["messages"] == []


async def test_assistant_quota(client, user):
    async with async_session_factory() as db:
        from app.models import UsageEvent
        u = await db.scalar(select(User).where(User.email == user["email"]))
        db.add_all([UsageEvent(user_id=u.id, feature="chat") for _ in range(20)])
        await db.commit()
    assert (await client.post(f"{API}/tools/assistant/messages", json={"message": "hi"})).status_code == 402


async def _configure(monkeypatch):
    from app.database import settings
    monkeypatch.setattr(settings, "UPI_ID", "shop@upi")
    monkeypatch.setattr(settings, "PAYMENT_WEBHOOK_SECRET", "s3cret")


async def _pay(client, checkout, utr):
    hook = await client.post("/api/webhooks/payment-verify", headers={"X-Webhook-Secret": "s3cret"}, json={
        "text": f"Rs.{checkout['amount']} credited. UPI Ref {utr} {checkout['order']['order_ref']}",
    })
    assert hook.json()["matched"] is True, hook.text


async def test_elite_intro_price_then_full_price(client, user, monkeypatch):
    await _configure(monkeypatch)
    assert (await client.get(f"{API}/billing/me")).json()["elite_intro_eligible"] is True
    co = (await client.post(f"{API}/billing/orders", json={"plan": "elite", "cycle": "yearly"})).json()
    assert co["order"]["plan_id"] == "elite" and co["order"]["cycle"] == "yearly" and co["order"]["base_amount"] == 3999 * 100
    await _pay(client, co, "412345678901")
    me = (await client.get(f"{API}/billing/me")).json()
    assert me["plan"] == "elite" and me["elite_intro_eligible"] is False
    expiry = datetime.fromisoformat(me["plan_expires_at"].replace("Z", "+00:00")).replace(tzinfo=None)
    assert timedelta(days=364) < expiry - datetime.utcnow() <= timedelta(days=365)
    # renewal is full price and extends the current period
    again = (await client.post(f"{API}/billing/orders", json={"plan": "elite", "cycle": "monthly"})).json()
    assert again["order"]["base_amount"] == 999 * 100
    # Pro cannot be bought while Elite is active
    assert (await client.post(f"{API}/billing/orders", json={"plan": "pro", "cycle": "monthly"})).status_code == 409


async def test_switching_checkout_and_upgrade_keeps_paid_time(client, user, monkeypatch):
    await _configure(monkeypatch)
    pro = (await client.post(f"{API}/billing/orders", json={"plan": "pro", "cycle": "half_yearly"})).json()
    assert pro["order"]["base_amount"] == 2499 * 100
    await _pay(client, pro, "412345678911")
    assert (await client.get(f"{API}/billing/me")).json()["plan"] == "pro"
    first = (await client.post(f"{API}/billing/orders", json={"plan": "elite", "cycle": "monthly"})).json()
    second = (await client.post(f"{API}/billing/orders", json={"plan": "elite", "cycle": "half_yearly"})).json()
    assert second["order"]["id"] != first["order"]["id"]
    async with async_session_factory() as db:
        assert (await db.get(Order, first["order"]["id"])).status == "EXPIRED"
    await _pay(client, second, "412345678912")
    me = (await client.get(f"{API}/billing/me")).json()
    expiry = datetime.fromisoformat(me["plan_expires_at"].replace("Z", "+00:00")).replace(tzinfo=None)
    assert me["plan"] == "elite" and expiry - datetime.utcnow() > timedelta(days=182 + 180)
    invoice = await client.get(f"{API}/billing/orders/{second['order']['id']}/invoice")
    assert invoice.status_code == 200 and invoice.content.startswith(b"%PDF")
