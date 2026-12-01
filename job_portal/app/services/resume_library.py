"""
Author: Kishore Kumar
Resume Library: role-based sample resumes. Every entry is hand-written, fictional sample content stored as JSON in
``app/data/resume_library/<category>.json`` (one file per industry) and rendered to the same plain-text format the
analyser, tailor and PDF/DOCX exporters already read.
"""

import json
import re
from functools import lru_cache
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data" / "resume_library"

# Display order of the industries (matches the filter chips in the app).
CATEGORIES: list[tuple[str, str]] = [
    ("education", "Education"), ("engineering", "Engineering"), ("government", "Government"),
    ("human-resource", "Human Resource"), ("information-technology", "Information Technology"), ("retail", "Retail"),
    ("legal", "Legal"), ("maintenance-repair", "Maintenance & Repair"), ("real-estate", "Real Estate"),
    ("healthcare", "Healthcare"), ("finance-accounting", "Finance & Accounting"), ("sales", "Sales"),
    ("marketing", "Marketing"), ("hospitality", "Hospitality"), ("construction", "Construction"),
    ("customer-service", "Customer Service"),
]
TEMPLATE_IDS = ("classic", "modern", "compact", "executive")
DEFAULT_SECTIONS = ("summary", "skills", "experience", "education", "certifications")
HEADINGS = {
    "summary": "PROFESSIONAL SUMMARY", "skills": "SKILLS", "experience": "EXPERIENCE", "education": "EDUCATION",
    "certifications": "CERTIFICATIONS", "achievements": "ACHIEVEMENTS",
}
PREVIEW_CHARS = 1500


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def render(e: dict) -> str:
    """Plain-text resume: name, title, contact line, then uppercase section headings with '- ' bullets."""
    out: list[str] = [e["name"], e.get("headline") or e["role"]]
    contact = [x for x in (e.get("location"), e.get("email"), e.get("phone"), *e.get("links", [])) if x]
    if contact:
        out.append(" | ".join(contact))
    wanted = [s for s in e.get("sections", DEFAULT_SECTIONS) if s in HEADINGS]
    for key in DEFAULT_SECTIONS:  # never silently drop a populated core section
        if key not in wanted and e.get(key) and key != "certifications":
            wanted.append(key)
    for key in wanted:
        block: list[str] = []
        if key == "summary" and e.get("summary"):
            block = [e["summary"]]
        elif key == "skills":
            block = list(e.get("skills", []))
        elif key == "experience":
            for i, job in enumerate(e.get("experience", [])):
                if i:
                    block.append("")
                where = ", ".join(x for x in (job.get("title"), job.get("company"), job.get("location")) if x)
                block.append(f"{where} ({job['period']})" if job.get("period") else where)
                block += [f"- {b}" for b in job.get("bullets", [])]
        elif key == "education":
            block = [", ".join(x for x in (d.get("degree"), d.get("school"), d.get("year")) if x) for d in e.get("education", [])]
        elif key in ("certifications", "achievements"):
            block = [f"- {x}" for x in e.get(key, [])]
        if block:
            out += ["", HEADINGS[key], *block]
    return "\n".join(out).strip() + "\n"


@lru_cache(maxsize=1)
def _load() -> tuple[dict, ...]:
    items: list[dict] = []
    for cat_id, cat_name in CATEGORIES:
        path = DATA_DIR / f"{cat_id}.json"
        if not path.exists():
            continue
        for e in json.loads(path.read_text(encoding="utf-8")):
            template = e.get("template") if e.get("template") in TEMPLATE_IDS else "classic"
            content = render(e)
            items.append({
                "id": f"{cat_id}--{slug(e['role'])}", "category_id": cat_id, "category": cat_name, "role": e["role"],
                "name": e["name"], "template": template, "content": content, "preview": content[:PREVIEW_CHARS],
            })
    return tuple(items)


def catalog() -> list[dict]:
    """Industries in display order, each with its templates (preview text only)."""
    items = _load()
    out = []
    for cat_id, cat_name in CATEGORIES:
        rows = [{k: v for k, v in i.items() if k != "content"} for i in items if i["category_id"] == cat_id]
        if rows:
            out.append({"id": cat_id, "name": cat_name, "count": len(rows), "items": rows})
    return out


def get(item_id: str) -> dict | None:
    return next((i for i in _load() if i["id"] == item_id), None)
