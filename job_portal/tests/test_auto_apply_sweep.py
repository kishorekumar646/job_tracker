"""
Author: Kishore Kumar
Scheduled sweep endpoint used by an outside scheduler when the host sleeps.
"""

import pytest

from app.database import settings

URL = "/api/v1/auto-apply/sweep"


@pytest.mark.asyncio
async def test_sweep_is_disabled_without_a_secret(client, monkeypatch):
    monkeypatch.setattr(settings, "CRON_SECRET", "")
    assert (await client.post(URL, headers={"X-Cron-Secret": "anything"})).status_code == 404


@pytest.mark.asyncio
async def test_sweep_rejects_wrong_or_missing_secret(client, monkeypatch):
    monkeypatch.setattr(settings, "CRON_SECRET", "s3cret-value")
    assert (await client.post(URL)).status_code == 401
    assert (await client.post(URL, headers={"X-Cron-Secret": "wrong"})).status_code == 401
    assert (await client.get(URL, headers={"X-Cron-Secret": "s3cret-value"})).status_code == 405


@pytest.mark.asyncio
async def test_sweep_runs_without_a_login_and_updates_schedule_status(client, user, monkeypatch):
    monkeypatch.setattr(settings, "CRON_SECRET", "s3cret-value")
    monkeypatch.setattr(settings, "AUTO_APPLY_EXTERNAL_MINUTES", 60)
    monkeypatch.setattr(settings, "AUTO_APPLY_INTERVAL_MINUTES", 0)
    res = await client.post(URL, headers={"X-Cron-Secret": "s3cret-value"})
    assert res.status_code == 200 and res.json() == {"status": "done", "applied": 0}
    status = (await client.get("/api/v1/auto-apply/status")).json()
    assert status["schedule_interval_minutes"] == 60, "the page must not claim scheduling is off"
    assert status["next_scheduled_at"] and not status["scheduled_sweep_running"]


@pytest.mark.asyncio
async def test_sweep_applies_for_a_ready_user_without_their_session(client, user, monkeypatch):
    monkeypatch.setattr(settings, "CRON_SECRET", "s3cret-value")
    assert (await client.put("/api/v1/profile", json={"skills": ["Python", "SQL", "AWS", "Docker", "React"], "headline": "Developer"})).status_code == 200
    assert (await client.put("/api/v1/preferences", json={"job_titles": ["Software Engineer", "Backend Developer", "Data Engineer"], "min_match_score": 0, "auto_apply_enabled": True, "daily_limit": 5})).status_code == 200
    assert (await client.put("/api/v1/connections/linkedin", json={"handle": "asha"})).status_code == 200
    await client.post("/api/v1/auth/logout")  # the scheduler has no user session
    res = await client.post(URL, headers={"X-Cron-Secret": "s3cret-value"})
    assert res.status_code == 200 and res.json()["applied"] > 0, res.text


@pytest.mark.asyncio
async def test_next_check_time_survives_a_server_restart(client, user, monkeypatch):
    monkeypatch.setattr(settings, "CRON_SECRET", "s3cret-value")
    monkeypatch.setattr(settings, "AUTO_APPLY_EXTERNAL_MINUTES", 60)
    monkeypatch.setattr(settings, "AUTO_APPLY_INTERVAL_MINUTES", 0)
    # a user who is not ready still gets a "scheduled" run row, which is what remembers when the sweep last ran
    await client.put("/api/v1/preferences", json={"auto_apply_enabled": True})
    from app.main import app
    from sqlalchemy import update
    from app.database import async_session_factory
    from app.models import User
    async with async_session_factory() as db:
        await db.execute(update(User).values(email_verified=True))
        await db.commit()
    await client.post(URL, headers={"X-Cron-Secret": "s3cret-value"})
    app.state.auto_apply_next_check_at = None  # simulate the process having been asleep and restarted
    status = (await client.get("/api/v1/auto-apply/status")).json()
    assert status["next_scheduled_at"], "next check must be derived from the last scheduled sweep"
