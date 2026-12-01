"""
Author: Kishore Kumar
Resume editor: saved ATS scores, ranked suggestions with points, and saving a copy of a resume.
"""

import pytest
from test_resume_tools import API, RESUME, _store_resume
from helpers import register


@pytest.mark.asyncio
async def test_analysis_returns_ranked_suggestions_with_points(client, user):
    res = (await client.post(f"{API}/tools/analyze", json={"resume_text": RESUME})).json()
    sug = res["suggestions"]
    assert sug and res["points_to_80"] == max(0, 80 - res["score"])
    assert {s["priority"] for s in sug} <= {"important", "recommended"}
    assert all(s["points"] >= 1 and s["title"] and s["what"] for s in sug)
    area = [s for s in sug if s["area"] != "bullet"]
    assert [s["priority"] for s in area] == sorted((s["priority"] for s in area), key=lambda p: p != "important")
    bullets = [s for s in sug if s["fix"]]
    assert bullets and bullets[0]["fix"]["type"] == "bullet" and bullets[0]["fix"]["replacement"] != bullets[0]["fix"]["original"]


@pytest.mark.asyncio
async def test_document_score_is_saved_and_cleared_on_edit(client, user):
    doc = (await client.post(f"{API}/tools/documents", json={"title": "My copy", "content": RESUME})).json()
    assert doc["score"] is None and doc["kind"] == "resume"
    res = (await client.post(f"{API}/tools/analyze", json={"document_id": doc["id"]})).json()
    got = (await client.get(f"{API}/tools/documents/{doc['id']}")).json()
    assert got["score"] == res["score"]
    edited = (await client.patch(f"{API}/tools/documents/{doc['id']}", json={"content": RESUME + "\n- Built a dashboard used by 40 managers\n"})).json()
    assert edited["score"] is None, "stale score must not survive an edit"
    renamed = (await client.patch(f"{API}/tools/documents/{doc['id']}", json={"title": "Renamed"})).json()
    assert renamed["title"] == "Renamed"


@pytest.mark.asyncio
async def test_base_resume_score_is_saved(client, user):
    await _store_resume("asha@gmail.com")
    assert (await client.get(f"{API}/tools/resume")).json()["score"] is None
    res = (await client.post(f"{API}/tools/analyze", json={})).json()
    assert (await client.get(f"{API}/tools/resume")).json()["score"] == res["score"]


@pytest.mark.asyncio
async def test_document_analysis_is_private(client, user):
    doc = (await client.post(f"{API}/tools/documents", json={"title": "Mine", "content": RESUME})).json()
    await client.post("/api/v1/auth/logout")
    await register(client, email="other@gmail.com", name="Other Person")
    assert (await client.post(f"{API}/tools/analyze", json={"document_id": doc["id"]})).status_code == 404


@pytest.mark.asyncio
async def test_create_document_validates(client, user):
    assert (await client.post(f"{API}/tools/documents", json={"title": "x", "content": RESUME, "template": "nope"})).status_code == 422
    assert (await client.post(f"{API}/tools/documents", json={"title": "x", "content": ""})).status_code == 422
