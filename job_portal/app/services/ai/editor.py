"""
Author: Kishore Kumar
Edit a resume from a plain-language instruction ("make my summary shorter", "remove Java from skills").

With a free AI engine configured (see ``llm``) the model rewrites the resume, but its answer is only accepted when it
adds no new numbers (so it cannot invent results). Without an engine, or when the answer is rejected, a small set of
deterministic commands handles the common requests, and anything else is answered honestly instead of faked.
"""

import json
import re

from . import llm
from . import text as T
from .tailor import rule_summary

_NUM_RE = re.compile(r"\d[\d,.]*")
_SYSTEM = (
    "You are a careful resume editor. Apply the user's instruction to the resume and reply with ONLY a JSON object: "
    '{"resume": "<the full edited resume as plain text>", "explanation": "<one or two sentences on what you changed>"}. '
    "Rules: change only what was asked; keep the same plain-text format (name, contact line, UPPERCASE section headings, "
    "'- ' bullets); never invent employers, dates, degrees, skills, numbers or results; if the instruction needs facts "
    "you do not have, leave the resume unchanged and ask for those facts in the explanation."
)

HELP = ("I can make these edits without an AI model: rewrite the summary, strengthen weak bullets, shorten bullets, "
        "add or remove skills (\"add Docker to skills\", \"remove Java from skills\"), and delete a section "
        "(\"remove the interests section\"). For open-ended edits, an admin can connect a free AI model.")


def _numbers(text: str) -> set[str]:
    return {n.strip(",.") for n in _NUM_RE.findall(text)}


def _safe(old: str, new: str, instruction: str) -> bool:
    """Reject model output that is empty, wildly different in size, or introduces numbers nobody supplied."""
    if not new.strip() or not 0.5 <= len(new) / max(1, len(old)) <= 1.7:
        return False
    return _numbers(new) <= (_numbers(old) | _numbers(instruction))


def _json(raw: str) -> dict | None:
    raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw.strip())
    try:
        data = json.loads(raw)
        return data if isinstance(data, dict) else None
    except ValueError:
        m = re.search(r"\{.*\}", raw, re.S)
        try:
            return json.loads(m.group(0)) if m else None
        except ValueError:
            return None


def _split_items(line: str) -> tuple[str, list[str]]:
    label, sep, rest = line.partition(":") if ":" in line[:40] else ("", "", line)
    return (label + sep).strip(), [i.strip() for i in re.split(r"\s*[,;|•·]\s*", rest) if i.strip()]


def _rules(resume_text: str, instruction: str, job_description: str | None) -> tuple[str, str]:
    """Return (new_text, explanation); new_text equals the input when nothing could be done."""
    msg = instruction.lower().strip()
    resume = T.parse(resume_text)
    skills = resume.get("skills")
    summary = resume.get("summary")

    drop = re.search(r"\b(?:remove|delete|drop)\b.*\b(summary|objective|interests|hobbies|languages|projects|achievements|awards|certifications)\b(?:\s+section)?", msg)
    if drop:
        key = {"objective": "summary", "hobbies": "interests", "awards": "achievements"}.get(drop.group(1), drop.group(1))
        sec = resume.get(key)
        if sec:
            resume.sections.remove(sec)
            return T.render(resume), f"Removed the {sec.heading.title()} section."

    m = re.search(r"\b(?:remove|delete|drop)\s+(.+?)\s+(?:from|in)\s+(?:my\s+|the\s+)?(?:skills?|skill list)\b", msg)
    if m and skills:
        targets = {t.strip().lower() for t in re.split(r",| and ", m.group(1)) if t.strip()}
        removed: list[str] = []
        lines = []
        for line in skills.lines:
            label, items = _split_items(line) if line.strip() else ("", [])
            kept = [i for i in items if i.lower() not in targets]
            removed += [i for i in items if i.lower() in targets]
            lines.append(line if len(kept) == len(items) else (f"{label} {', '.join(kept)}".strip() if kept else ""))
        if removed:
            skills.lines = [l for l in lines if l.strip()]
            return T.render(resume), f"Removed {', '.join(removed)} from your skills."
        return resume_text, "I could not find that skill in your skills section."

    m = re.search(r"\badd\s+(.+?)\s+to\s+(?:my\s+|the\s+)?skills?\b", msg)
    if m:
        wanted = [t.strip() for t in re.split(r",| and ", instruction[m.start(1):m.end(1)]) if t.strip()]
        if skills:
            existing = "\n".join(skills.lines)
            new = [w for w in wanted if not T.contains(existing, w)]
            if not new:
                return resume_text, "Those skills are already listed."
            skills.lines = [*skills.lines, "Additional: " + ", ".join(new)]
        else:
            new = wanted
            resume.sections.append(T.Section(key="skills", heading=T.SECTION_TITLES["skills"], lines=[", ".join(wanted)]))
        return T.render(resume), f"Added {', '.join(new)} to your skills. Only keep skills you can speak to in an interview."

    if re.search(r"\b(improve|strengthen|fix|polish|rewrite|upgrade)\b.*\b(bullets?|achievements?|experience)\b|\baction verbs?\b", msg):
        changed = 0
        for sec in resume.sections:
            if sec.key not in {"experience", "projects"}:
                continue
            for i, line in enumerate(sec.lines):
                if line and T.is_bullet(line):
                    better = T.improve_bullet(line)
                    if better != T.strip_bullet(line):
                        sec.lines[i] = "- " + better
                        changed += 1
        if changed:
            return T.render(resume), f"Rewrote {changed} bullet{'s' if changed != 1 else ''} with stronger action verbs. Facts and numbers are unchanged."
        return resume_text, "Your bullets already open with strong verbs. To add results, tell me the real numbers (for example \"the dashboard served 40 managers\")."

    if re.search(r"\b(shorten|shorter|trim|condense|concise|one page|1 page)\b", msg):
        cut = 0
        for sec in resume.sections:
            if sec.key not in {"experience", "projects"}:
                continue
            kept, run = [], 0
            for line in sec.lines:
                if line and T.is_bullet(line):
                    run += 1
                    if run > 4:
                        cut += 1
                        continue
                else:
                    run = 0
                kept.append(line)
            sec.lines = kept
        if cut:
            return T.render(resume), f"Trimmed {cut} lower-priority bullet{'s' if cut != 1 else ''}, keeping the first four per role."
        return resume_text, "Each role already has four bullets or fewer."

    if "summary" in msg or "objective" in msg or "profile" in msg:
        bullets = T.bullets(resume)
        title = (resume.header[0] if resume.header else "").strip() if resume.header else ""
        text = rule_summary(resume_text, title if len(title) < 60 and "@" not in title else None, T.match_keywords(resume_text, T.jd_keywords(job_description or ""))[0] if job_description else [], bullets)
        if summary:
            summary.lines = [text]
        else:
            resume.sections.insert(0, T.Section(key="summary", heading=T.SECTION_TITLES["summary"], lines=[text]))
        return T.render(resume), "Rewrote your summary from the skills and results already in your resume."

    return resume_text, HELP


async def edit(resume_text: str, instruction: str, job_description: str | None = None) -> dict:
    """{content, explanation, changed, engine}. ``engine`` is "ai" when the model's answer was used, else "rules"."""
    if llm.enabled():
        prompt = f"INSTRUCTION:\n{instruction}\n\n" + (f"TARGET JOB (context only):\n{job_description[:2500]}\n\n" if job_description else "") + f"RESUME:\n{resume_text}"
        raw = await llm.complete(_SYSTEM, [{"role": "user", "content": prompt}], max_tokens=2200, temperature=0.2)
        data = _json(raw) if raw else None
        new = str(data.get("resume", "")).strip() if data else ""
        if data and _safe(resume_text, new, instruction):
            new += "\n"
            return {"content": new, "explanation": str(data.get("explanation") or "Updated your resume.")[:600], "changed": new.strip() != resume_text.strip(), "engine": "ai"}
    content, explanation = _rules(resume_text, instruction, job_description)
    return {"content": content, "explanation": explanation, "changed": content.strip() != resume_text.strip(), "engine": "rules"}

