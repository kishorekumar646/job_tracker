"""
Author: Kishore Kumar
Resume Library: every industry is fully populated, every sample is unique, parses and exports.
"""

import re

import pytest
from helpers import register

from app.services import resume_library as lib
from app.services.ai import text as T

API = "/api/v1/tools/library"
EXPECTED = {
    "education": 32, "engineering": 32, "government": 10, "human-resource": 10, "information-technology": 15,
    "retail": 10, "legal": 10, "maintenance-repair": 10, "real-estate": 10, "healthcare": 10,
    "finance-accounting": 10, "sales": 10, "marketing": 10, "hospitality": 10, "construction": 10, "customer-service": 10,
}


def test_every_industry_is_complete():
    counts = {c["id"]: c["count"] for c in lib.catalog()}
    assert counts == EXPECTED
    assert sum(counts.values()) == 209


def test_samples_are_unique_not_one_template():
    items = lib._load()
    assert len({i["id"] for i in items}) == len(items)
    assert len({i["name"] for i in items}) == len(items), "every sample needs its own person"
    assert len({i["content"] for i in items}) == len(items)
    bullets = [l for i in items for l in i["content"].splitlines() if l.startswith("- ")]
    assert len(set(bullets)) / len(bullets) > 0.97, "bullets must not be copy-pasted between resumes"
    summaries = {i["content"].split("PROFESSIONAL SUMMARY\n")[1].split("\n")[0] for i in items if "PROFESSIONAL SUMMARY" in i["content"]}
    assert len(summaries) == len(items)
    assert {i["template"] for i in items} == set(lib.TEMPLATE_IDS)


def test_every_sample_is_realistic_and_parses():
    for i in lib._load():
        c = i["content"]
        assert not re.search(r"[\[\]]|lorem|TBD|\bX years\b", c, re.I), i["id"]
        assert i["name"] in c.splitlines()[0]
        parsed = T.parse(c)
        keys = {T.heading_key(s.heading) for s in parsed.sections}
        assert {"summary", "skills", "experience", "education"} <= keys, (i["id"], keys)
        assert len(T.bullets(parsed)) >= 3, i["id"]
        assert len(c) < 6500, f"{i['id']} should fit about one page"


@pytest.mark.asyncio
async def test_library_requires_login(client):
    assert (await client.get(API)).status_code == 401


@pytest.mark.asyncio
async def test_library_endpoints_and_export(client):
    await register(client)
    cat = (await client.get(API)).json()
    assert cat["total"] == 209
    assert [c["id"] for c in cat["categories"]][:2] == ["education", "engineering"]
    first = cat["categories"][0]["items"][0]
    assert "content" not in first and first["preview"]
    full = (await client.get(f"{API}/{first['id']}")).json()
    assert full["content"].startswith(full["name"]) and full["template"] in lib.TEMPLATE_IDS
    assert (await client.get(f"{API}/nope--nothing")).status_code == 404
    pdf = await client.post("/api/v1/tools/render", json={"content": full["content"], "format": "pdf", "template": full["template"], "kind": "resume", "title": full["role"]})
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
