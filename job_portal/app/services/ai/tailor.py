"""
Author: Kishore Kumar
Tailor a resume to a job description without inventing facts:

- writes a targeted summary from the resume's own skills and strongest result,
- moves the skills the job asks for to the front of the skills section,
- orders bullets in each role so the most relevant ones come first,
- replaces weak openers ("responsible for", "worked on") with action verbs,
- adds only the missing keywords the user confirms they have (``include_keywords``).
"""

import re

from ..skills import extract_skills
from . import llm
from . import text as T
from .analysis import analyze

_SPLIT_RE = re.compile(r"\s*[,|;•·]\s*")


def _join(items: list[str]) -> str:
    items = [i for i in items if i]
    if len(items) <= 1:
        return "".join(items)
    return ", ".join(items[:-1]) + " and " + items[-1]


def best_result(bullets: list[str], keywords: list[str]) -> str | None:
    strong = [T.improve_bullet(b) for b in bullets if T.has_metric(b)]
    scored = sorted(
        (b for b in strong if T.starts_with_action_verb(b) and not b.startswith(("Contributed", "Owned", "Supported"))),
        key=lambda b: -(sum(T.contains(b, k) for k in keywords) + (2 if "%" in b else 0)),
    )
    return scored[0].rstrip(".") if scored else None


def rule_summary(resume_text: str, job_title: str | None, matched: list[str], bullets: list[str]) -> str:
    years = T.experience_years(resume_text)
    role = (job_title or "").strip() or "Professional"
    years_txt = f" with {int(years)}+ years of experience" if years and years >= 1 else ""
    skills = matched[:5] or extract_skills(resume_text)[:5]
    sentence = f"{role}{years_txt}"
    sentence += f", skilled in {_join(skills)}." if skills else "."
    result = best_result(bullets, matched)
    if result:
        sentence += f" Recent impact: {result[0].lower() + result[1:]}."
    sentence += " Focused on delivering measurable results and collaborating across teams."
    return sentence


async def write_summary(resume_text: str, jd: str, job_title: str | None, company: str | None,
                        matched: list[str], bullets: list[str]) -> str:
    fallback = rule_summary(resume_text, job_title, matched, bullets)
    if not llm.enabled():
        return fallback
    prompt = (
        f"Write a 2-3 sentence professional resume summary for the role '{job_title or 'the role'}'"
        f"{' at ' + company if company else ''}. Use ONLY facts present in the resume; never invent employers, "
        f"numbers or skills. Prefer these job keywords when the resume supports them: {', '.join(matched[:10])}. "
        "Return only the summary text, no heading or quotes.\n\nRESUME:\n" + resume_text[:6000]
        + "\n\nJOB DESCRIPTION:\n" + jd[:3000]
    )
    out = await llm.complete("You are an expert resume writer.", [{"role": "user", "content": prompt}], max_tokens=220)
    return out.strip().strip('"') if out and 40 <= len(out) <= 900 else fallback


def _reorder_skills(section: T.Section, keywords: list[str], include: list[str]) -> list[str]:
    """Matched skills first inside every line; confirmed new keywords appended as their own line."""
    def rank(item: str) -> int:
        return 0 if any(T.contains(item, k) or T.contains(k, item) for k in keywords) else 1

    lines = []
    for line in section.lines:
        if not line:
            lines.append(line)
            continue
        bullet = "• " if T.is_bullet(line) else ""
        body = T.strip_bullet(line) if bullet else line
        label, sep, items_txt = body.partition(":") if ":" in body[:40] else ("", "", body)
        items = [i for i in _SPLIT_RE.split(items_txt) if i.strip()]
        if len(items) > 1:
            items = sorted(items, key=rank)
            body = (label + sep + " " if sep else "") + ", ".join(i.strip() for i in items)
        lines.append(bullet + body.strip())
    existing = "\n".join(section.lines)
    extra = [k for k in include if not T.contains(existing, k)]
    if extra:
        lines.append("Additional: " + ", ".join(extra))
    return lines


def _reorder_bullets(section: T.Section, keywords: list[str]) -> tuple[list[str], int]:
    """Within each run of bullets, most relevant first; weak openers rewritten. Returns (lines, rewrites)."""
    out: list[str] = []
    run: list[str] = []
    rewrites = 0

    def flush():
        nonlocal rewrites
        if not run:
            return
        ranked = sorted(run, key=lambda b: -sum(T.contains(b, k) for k in keywords))
        for b in ranked:
            improved = T.improve_bullet(b)
            rewrites += improved != T.strip_bullet(b)
            out.append("• " + improved)
        run.clear()

    for line in section.lines:
        if line and T.is_bullet(line):
            run.append(line)
        else:
            flush()
            out.append(line)
    flush()
    return out, rewrites


async def tailor(resume_text: str, job_description: str, job_title: str | None = None, company: str | None = None,
                 include_keywords: list[str] | None = None) -> dict:
    include = [k.strip() for k in (include_keywords or []) if k and k.strip()][:30]
    before = analyze(resume_text, job_description)
    keywords = T.jd_keywords(job_description)
    matched, missing = T.match_keywords(resume_text, keywords)
    resume = T.parse(resume_text)
    all_bullets = T.bullets(resume)
    changes: list[str] = []

    summary = await write_summary(resume_text, job_description, job_title, company, matched + include, all_bullets)
    existing = resume.get("summary")
    if existing:
        existing.lines = [summary]
        changes.append("Rewrote the summary for this role.")
    else:
        resume.sections.insert(0, T.Section(key="summary", heading=T.SECTION_TITLES["summary"], lines=[summary]))
        changes.append("Added a targeted professional summary.")

    skills = resume.get("skills")
    if skills:
        skills.lines = _reorder_skills(skills, keywords, include)
        changes.append("Moved the skills this job asks for to the front of your skills section.")
    else:
        detected = extract_skills(resume_text)
        ordered = sorted(detected, key=lambda s: 0 if s in matched else 1) + [k for k in include if k not in detected]
        if ordered:
            pos = 1 if resume.sections and resume.sections[0].key == "summary" else 0
            resume.sections.insert(pos, T.Section(key="skills", heading="Skills", lines=[", ".join(ordered)]))
            changes.append("Added a skills section built from your resume.")
    if include:
        changes.append(f"Added confirmed keywords: {', '.join(include)}.")

    rewrites = 0
    for section in resume.sections:
        if section.key in {"experience", "projects"}:
            section.lines, n = _reorder_bullets(section, keywords)
            rewrites += n
    if rewrites:
        changes.append(f"Strengthened {rewrites} bullet{'s' if rewrites != 1 else ''} with action verbs.")
    changes.append("Ordered each role's bullets so the most relevant achievements come first.")

    content = T.render(resume)
    after = analyze(content, job_description)
    still_missing = [k for k in after["keywords"]["missing"]] if after["keywords"] else missing
    return {
        "content": content,
        "summary": summary,
        "changes": changes,
        "matched_keywords": after["keywords"]["matched"] if after["keywords"] else matched,
        "missing_keywords": still_missing,
        "score_before": before["score"],
        "score_after": after["score"],
        "analysis": after,
    }
