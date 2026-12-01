"""
Author: Kishore Kumar
Resume assistant: a career-counsellor style chat. Before drafting (summary, bullet rewrites) it asks
short clarifying questions, then uses the answers together with the user's resume.

``reply`` returns (text, meta). ``meta["awaiting"]`` remembers which question is open so the next
user message is read as the answer.
"""

import re

from ..skills import extract_skills
from . import llm
from . import text as T
from .analysis import analyze, bullet_issues

SUGGESTIONS = [
    "Review my resume and give me an ATS score",
    "Help me write a professional summary",
    "Improve this bullet: Responsible for managing the release process",
    "Which keywords am I missing for this job? (paste the job description)",
    "How do I prepare for interviews?",
]

MENU = (
    "I can help you with:\n"
    "• **Resume review** – ATS score and the top fixes (\"review my resume\")\n"
    "• **Professional summary** – I'll ask 3 quick questions, then draft one\n"
    "• **Bullet rewrites** – paste a bullet after \"improve this bullet:\"\n"
    "• **Keyword gaps** – paste a job description\n"
    "• **Cover letters, skills, length & format, interviews**\n"
    "What would you like to work on?"
)

_SYSTEM = (
    "You are JobPilot's resume assistant, a friendly, direct career counsellor. Give specific, practical advice "
    "about the user's resume, job search, cover letters and interviews. Before writing new content, ask up to 3 "
    "short clarifying questions if key facts are missing. Never invent employers, dates, numbers or skills. Use "
    "short paragraphs and bullet points. Keep replies under 250 words."
)


def _has(msg: str, *words: str) -> bool:
    return any(w in msg for w in words)


def _summary_from_answers(answers: str, resume_text: str) -> str:
    role_m = re.search(r"(?:role|position|title)\s*(?:is|:)?\s*([^\n,.;]+)", answers, re.I)
    role = (role_m.group(1).strip() if role_m else answers.split("\n")[0].split(",")[0]).strip()[:60]
    years = T.experience_years(answers) or T.experience_years(resume_text)
    skills = extract_skills(answers + "\n" + resume_text)[:5]
    ach_line = next((line for line in re.split(r"[\n;]", answers) if T.has_metric(line) and not re.search(r"\byears?\b", line, re.I)), None)
    out = f"{role[:1].upper() + role[1:] if role else 'Professional'}"
    if years:
        out += f" with {int(years)}+ years of experience"
    if skills:
        out += f" in {', '.join(skills[:-1]) + ' and ' + skills[-1] if len(skills) > 1 else skills[0]}"
    out += "."
    if ach_line:
        a = T.improve_bullet(ach_line.strip(" -•.")).rstrip(".")
        out += f" {a}."
    out += " Known for delivering reliable results and working well across teams."
    return out


def _review(resume_text: str) -> str:
    a = analyze(resume_text)
    lines = [f"Your resume scores **{a['score']}/100** ({a['grade']}) on our ATS check.", ""]
    weakest = sorted(a["breakdown"], key=lambda b: b["score"] / b["max"])[:3]
    lines.append("Biggest opportunities:")
    for b in weakest:
        tip = b["tips"][0] if b["tips"] else "Looks good."
        lines.append(f"• **{b['label']}** ({b['score']}/{b['max']}): {tip}")
    if a["bullet_feedback"]:
        fb = a["bullet_feedback"][0]
        lines += ["", f"Example bullet to fix: \"{fb['text'][:140]}\"", f"→ {fb['issues'][0]}"]
        if fb["suggestion"]:
            lines.append(f"Try: \"{fb['suggestion'][:160]}\"")
    lines += ["", "Want me to help with any of these? You can also run a full analysis in Resume Studio."]
    return "\n".join(lines)


def _bullet_reply(bullet: str) -> tuple[str, dict]:
    improved = T.improve_bullet(bullet)
    issues = bullet_issues(improved)
    text = [f"Here's a stronger version:\n\n**{improved}**"]
    if improved == T.strip_bullet(bullet):
        text = [f"The opening is already solid:\n\n**{improved}**"]
    others = [i for i in issues if "measurable" not in i]
    if others:
        text.append("\nAlso consider:\n" + "\n".join(f"• {i}" for i in others))
    if not T.has_metric(improved):
        text.append("\nIt has no measurable result yet. **What changed because of this work?** "
                    "For example: time saved, % improvement, money, users or team size. Reply with the number and I'll add it.")
        return "\n".join(text), {"awaiting": "metric", "bullet": improved}
    return "\n".join(text), {}


def _add_metric(bullet: str, answer: str) -> str:
    result = answer.strip().rstrip(".")
    result = re.sub(r"^(it|we|i|that)\s+", "", result, flags=re.I)
    first, _, rest = result.partition(" ")
    verb = first.lower()
    irregular = {"cut": "cutting", "grew": "growing", "won": "winning", "drove": "driving", "led": "leading", "saved": "saving"}
    if verb in irregular:
        result = f"{irregular[verb]} {rest}".strip()
    elif verb.endswith("ed") and len(verb) > 4:
        result = f"{verb[:-2]}ing {rest}".strip()
    elif not verb.endswith("ing"):
        result = "resulting in " + result[0].lower() + result[1:]
    return f"{bullet.rstrip('.')}, {result}."


def _keyword_reply(resume_text: str, jd: str) -> str:
    kws = T.jd_keywords(jd)
    matched, missing = T.match_keywords(resume_text, kws)
    pct = round(100 * len(matched) / len(kws)) if kws else 0
    out = [f"Your resume covers **{len(matched)} of {len(kws)}** key terms from this job ({pct}%)."]
    if matched:
        out.append("\n✅ Already there: " + ", ".join(matched[:12]))
    if missing:
        out.append("\n⚠️ Missing: " + ", ".join(missing[:12]))
        out.append("\nOnly add the ones you genuinely have, ideally inside a bullet that shows how you used them. "
                   "The **Tailor** tab in Resume Studio can reorder your resume for this job and add the keywords you confirm.")
    return "\n".join(out)


def _interview_reply(resume_text: str) -> str:
    skills = extract_skills(resume_text)[:3]
    qs = ["Tell me about yourself.", "Describe a project you're proud of and your exact contribution.",
          "Tell me about a time you handled a conflict or a tight deadline."]
    qs += [f"How have you used {s} in a real project?" for s in skills]
    return ("Use the **STAR** method for behavioural answers: Situation → Task → Action → Result (with a number).\n\n"
            "Likely questions based on your resume:\n" + "\n".join(f"• {q}" for q in qs[:6])
            + "\n\nWant to practise? Send me your answer to one of these and I'll give feedback.")


def rule_reply(message: str, resume_text: str, awaiting: dict | None) -> tuple[str, dict]:
    msg = message.strip()
    low = msg.lower()
    awaiting = awaiting or {}

    if awaiting.get("awaiting") == "summary" and len(msg) > 3:
        draft = _summary_from_answers(msg, resume_text)
        return (f"Thanks! Here's a draft summary:\n\n**{draft}**\n\nTweak the wording so it sounds like you, "
                "and keep it to 2-3 sentences. Want a version aimed at a specific company?"), {}
    if awaiting.get("awaiting") == "metric" and (T.has_metric(msg) or re.search(r"\d", msg)):
        return f"Updated bullet:\n\n**{_add_metric(awaiting.get('bullet', ''), msg)}**\n\nPaste another bullet whenever you're ready.", {}

    bullet_m = re.search(r"(?:improve|rewrite|fix|better)\s+(?:this|my)?\s*(?:bullet|line|point)?\s*[:\-]\s*(.+)", msg, re.I | re.S)
    if bullet_m and len(bullet_m.group(1).split()) >= 3:
        return _bullet_reply(bullet_m.group(1).strip().strip('"'))
    if len(msg) > 300 and _has(low, "responsib", "requirement", "qualification", "you will", "we are looking", "experience with"):
        if not resume_text:
            return "Upload your resume in Settings → Profile first, then paste the job description again and I'll compare them.", {}
        return _keyword_reply(resume_text, msg), {}
    if _has(low, "summary", "objective", "about me", "profile statement"):
        return ("Happy to help. A few quick questions first so the summary is specific to you:\n\n"
                "1. What role (job title) are you targeting?\n"
                "2. How many years of relevant experience do you have?\n"
                "3. What's one achievement you're proud of, with a number if possible?\n\n"
                "Answer in one message, e.g. \"Role: Data Analyst; 4 years; cut reporting time by 30%\"."), {"awaiting": "summary"}
    if _has(low, "review", "score", "ats", "analy", "feedback on my resume", "check my resume", "rate my resume"):
        if not resume_text:
            return "Upload your resume first (Settings → Profile, or the Analyze tab in Resume Studio) and I'll review it.", {}
        return _review(resume_text), {}
    if _has(low, "keyword", "job description", " jd", "tailor", "match"):
        return ("Paste the full job description here and I'll show which keywords you already cover and which are missing. "
                "For a complete tailored version, use the **Tailor** tab in Resume Studio."), {}
    if _has(low, "bullet", "achievement", "experience section", "rewrite"):
        return ("Paste a bullet like this: \"improve this bullet: Responsible for handling customer tickets\".\n\n"
                "Strong bullets = **action verb + what you did + measurable result**, e.g. "
                "\"Resolved 40+ customer tickets a day, raising CSAT from 82% to 94%.\""), {}
    if _has(low, "skill"):
        skills = extract_skills(resume_text) if resume_text else []
        found = f"I found these skills in your resume: {', '.join(skills[:20])}.\n\n" if skills else ""
        return (found + "Tips:\n• Group skills (Languages, Frameworks, Tools, Cloud).\n• Put the ones the job asks for first.\n"
                "• Back key skills with a bullet that shows how you used them.\n• Drop outdated or generic items (MS Word, Internet)."), {}
    if _has(low, "cover letter", "coverletter"):
        return ("Open **Cover letters** in the sidebar, paste the job description, pick a tone and I'll draft one from your resume.\n\n"
                "Good cover letters: name the role, connect 2-3 of the job's needs to your results, and close with a clear call to action. Keep it under 350 words."), {}
    if _has(low, "interview"):
        return _interview_reply(resume_text), {}
    if _has(low, "length", "page", "long", "short", "format", "template", "font", "layout"):
        wc = len(resume_text.split()) if resume_text else 0
        now = f"Your resume is about {wc} words. " if wc else ""
        return (now + "Aim for 1 page (under 5 years' experience) or 2 pages (more). Use a single column, standard headings, "
                "10-12pt fonts and no tables, text boxes or images so ATS software can read it. Download an ATS-friendly "
                "template from Resume Studio → Templates."), {}
    if re.search(r"\b(hi|hello|hey|help)\b|what can you", low):
        return "Hi! " + MENU, {}
    if T.starts_with_action_verb(msg) or T.weak_opener(msg):
        return _bullet_reply(msg)
    return "I'm not sure I follow yet. " + MENU, {}


async def reply(message: str, history: list[dict], resume_text: str, awaiting: dict | None) -> tuple[str, dict]:
    """``history``: previous messages as {"role", "content"} (oldest first)."""
    text, meta = rule_reply(message, resume_text, awaiting)
    if not llm.enabled():
        return text, meta
    context = f"USER RESUME (may be empty):\n{resume_text[:5000]}" if resume_text else "The user has not uploaded a resume yet."
    out = await llm.complete(_SYSTEM + "\n\n" + context, [*history[-10:], {"role": "user", "content": message}], max_tokens=600)
    return (out, {}) if out else (text, meta)
