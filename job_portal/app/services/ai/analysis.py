"""
Author: Kishore Kumar
Resume analysis: ATS score out of 100 with a per-area breakdown, keyword match against an
optional job description, ATS checks and bullet-by-bullet feedback.
"""

from ..skills import extract_skills
from . import text as T


def _grade(score: int) -> str:
    if score >= 85:
        return "Excellent"
    if score >= 70:
        return "Good"
    if score >= 50:
        return "Fair"
    return "Needs work"


def bullet_issues(b: str) -> list[str]:
    issues = []
    n = len(b.split())
    if T.weak_opener(b):
        issues.append("Starts with a weak phrase; lead with a strong action verb.")
    elif not T.starts_with_action_verb(b):
        issues.append("Does not start with an action verb.")
    if not T.has_metric(b):
        issues.append("No measurable result; add a number, % or scale.")
    if n > 32:
        issues.append(f"Long ({n} words); keep bullets under 30 words.")
    elif n < 6:
        issues.append("Very short; explain what you did and the outcome.")
    if T.PRONOUN_RE.search(b):
        issues.append("Avoid first-person pronouns (I, my, me).")
    return issues


WHY = {
    "contact": "Recruiters and ATS parsers look for contact details first; missing ones can get a resume skipped or unreachable.",
    "sections": "Standard headings let applicant tracking systems file your experience, education and skills correctly.",
    "length": "One to two pages (about 350-900 words) is long enough to show impact and short enough to be read in full.",
    "action_verbs": "Bullets that open with strong action verbs show ownership and read faster than passive phrases.",
    "impact": "Numbers, percentages and scale make achievements believable and let a recruiter compare you with other candidates.",
    "keywords": "ATS and recruiters filter on role keywords; matching the job's wording raises your chance of being shortlisted.",
    "writing": "Clear, concise, first-person-free sentences are easier to scan and sound more professional.",
}


TITLES = {
    "contact": "Complete your contact details", "sections": "Add the standard resume sections", "length": "Adjust the resume length",
    "action_verbs": "Start bullets with strong action verbs", "impact": "Quantify your impact with numbers",
    "keywords": "Add relevant keywords and skills", "writing": "Tighten your writing",
}


def build_suggestions(breakdown: list[dict], feedback: list[dict]) -> list[dict]:
    """Turn the score breakdown and bullet feedback into ranked suggestions, each worth some points."""
    out: list[dict] = []
    for b in breakdown:
        lost = b["max"] - b["score"]
        if lost <= 0 or not b["tips"]:
            continue
        out.append({
            "id": f"area-{b['key']}", "priority": "important" if lost >= 5 else "recommended", "points": lost, "area": b["key"],
            "title": TITLES.get(b["key"], b["label"]), "what": " ".join(b["tips"][:3]), "why": WHY.get(b["key"], ""), "fix": None,
        })
    out.sort(key=lambda s: (s["priority"] != "important", -s["points"]))
    for i, f in enumerate([f for f in feedback if f.get("suggestion")][:8]):
        out.append({
            "id": f"bullet-{i}", "priority": "recommended", "points": 1, "area": "bullet",
            "title": "Strengthen this bullet", "what": f"\u201c{f['text']}\u201d  " + " ".join(f["issues"][:2]),
            "why": WHY["action_verbs"], "fix": {"type": "bullet", "original": f["text"], "replacement": f["suggestion"]},
        })
    return out


def analyze(resume_text: str, job_description: str | None = None) -> dict:
    resume = T.parse(resume_text)
    keys = resume.keys
    all_bullets = T.bullets(resume)
    word_count = len(resume_text.split())
    contact = T.contact_info(resume_text)
    lower = resume_text.lower()
    breakdown = []

    # 1. Contact details (10)
    c = (4 if contact["email"] else 0) + (3 if contact["phone"] else 0) + (3 if contact["link"] else 0)
    tips = []
    if not contact["email"]:
        tips.append("Add a professional email address at the top.")
    if not contact["phone"]:
        tips.append("Add a phone number with country code.")
    if not contact["link"]:
        tips.append("Add a LinkedIn, GitHub or portfolio link.")
    breakdown.append({"key": "contact", "label": "Contact details", "score": c, "max": 10, "tips": tips})

    # 2. Sections (15)
    weights = {"experience": 5, "education": 4, "skills": 4, "summary": 2}
    s = sum(w for k, w in weights.items() if k in keys)
    missing_sections = [T.SECTION_TITLES[k] for k in weights if k not in keys]
    tips = [f"Add a clearly labelled '{m}' section." for m in missing_sections]
    if "other" in keys:
        tips.append("Use standard headings (Experience, Education, Skills) so ATS parsers recognise every section.")
    breakdown.append({"key": "sections", "label": "Standard sections", "score": s, "max": 15, "tips": tips})

    # 3. Length (10)
    if 350 <= word_count <= 900:
        ln, tip = 10, []
    elif 250 <= word_count < 350:
        ln, tip = 6, ["A little short; add achievements, projects or skills to reach 350-900 words."]
    elif 900 < word_count <= 1200:
        ln, tip = 6, ["A little long; trim older or less relevant points to stay within 1-2 pages."]
    elif word_count < 150:
        ln, tip = 1, ["Very short; most strong resumes have 350-900 words."]
    else:
        ln, tip = 3, ["Length is outside the 350-900 word range recruiters scan comfortably."]
    breakdown.append({"key": "length", "label": "Length", "score": ln, "max": 10, "tips": tip})

    # 4. Action verbs (15)
    if all_bullets:
        strong = sum(1 for b in all_bullets if T.starts_with_action_verb(b) and not T.weak_opener(b))
        ratio = strong / len(all_bullets)
        av = round(15 * ratio)
        tip = [] if ratio >= 0.8 else [f"{len(all_bullets) - strong} of {len(all_bullets)} bullets don't open with a strong action verb (e.g. Led, Built, Reduced)."]
    else:
        av, tip = 3, ["Write your experience as bullet points that start with action verbs."]
    breakdown.append({"key": "action_verbs", "label": "Action verbs", "score": av, "max": 15, "tips": tip})

    # 5. Quantified impact (15)
    if all_bullets:
        quantified = sum(1 for b in all_bullets if T.has_metric(b))
        ratio = quantified / len(all_bullets)
        im = round(15 * min(1.0, ratio / 0.4))
        tip = [] if ratio >= 0.4 else [f"Only {quantified} of {len(all_bullets)} bullets show a measurable result. Aim for at least 40%."]
    else:
        im, tip = 2, ["Show impact with numbers: % improvement, time or money saved, users served."]
    breakdown.append({"key": "impact", "label": "Quantified impact", "score": im, "max": 15, "tips": tip})

    # 6. Keywords (20)
    keywords = None
    skills = extract_skills(resume_text)
    if job_description and job_description.strip():
        wanted = T.jd_keywords(job_description)
        matched, missing = T.match_keywords(resume_text, wanted)
        kw = round(20 * len(matched) / len(wanted)) if wanted else 10
        keywords = {"matched": matched, "missing": missing, "match_percent": round(100 * len(matched) / len(wanted)) if wanted else 0}
        tip = [f"Add missing keywords you genuinely have: {', '.join(missing[:6])}."] if missing else []
        label = "Job keyword match"
    else:
        kw = min(20, len(skills) * 2)
        tip = [] if len(skills) >= 8 else ["List more relevant hard skills, tools and technologies."]
        label = "Skills & keywords"
    breakdown.append({"key": "keywords", "label": label, "score": kw, "max": 20, "tips": tip})

    # 7. Writing quality (15)
    wq, tip = 15, []
    cliches = [c for c in T.CLICHES if c in lower]
    if cliches:
        wq -= min(6, 3 * len(cliches))
        tip.append(f"Replace clichés with evidence: {', '.join(cliches[:4])}.")
    if T.PRONOUN_RE.search(" ".join(all_bullets)):
        wq -= 3
        tip.append("Remove first-person pronouns from bullet points.")
    long_bullets = sum(1 for b in all_bullets if len(b.split()) > 32)
    if all_bullets and long_bullets / len(all_bullets) > 0.25:
        wq -= 3
        tip.append("Several bullets are over 30 words; split or tighten them.")
    weak = sum(1 for b in all_bullets if T.weak_opener(b))
    if weak >= 2:
        wq -= 3
        tip.append(f"{weak} bullets use weak phrases like 'responsible for' or 'worked on'.")
    breakdown.append({"key": "writing", "label": "Writing quality", "score": max(0, wq), "max": 15, "tips": tip})

    score = sum(b["score"] for b in breakdown)

    checks = [
        {"label": "Readable text (not a scanned image)", "passed": word_count >= 50},
        {"label": "Email address present", "passed": bool(contact["email"])},
        {"label": "Phone number present", "passed": bool(contact["phone"])},
        {"label": "Standard section headings", "passed": {"experience", "education", "skills"} <= keys},
        {"label": "Dates on experience and education", "passed": len(T.YEAR_RE.findall(resume_text)) >= 2},
        {"label": "Bullet points used for achievements", "passed": len(all_bullets) >= 3},
        {"label": "Length 350-900 words", "passed": 350 <= word_count <= 900},
    ]

    feedback = []
    for b in all_bullets:
        issues = bullet_issues(b)
        if issues:
            improved = T.improve_bullet(b)
            feedback.append({"text": b, "issues": issues, "suggestion": improved if improved != b else None})
        if len(feedback) >= 15:
            break

    strengths = [f"{b['label']}: {b['score']}/{b['max']}" for b in breakdown if b["score"] >= 0.8 * b["max"]]
    top_fixes = [t for b in sorted(breakdown, key=lambda x: x["score"] / x["max"]) for t in b["tips"]][:5]

    return {
        "score": score,
        "grade": _grade(score),
        "breakdown": breakdown,
        "checks": checks,
        "keywords": keywords,
        "skills": skills,
        "sections": [s.heading for s in resume.sections],
        "missing_sections": missing_sections,
        "word_count": word_count,
        "bullet_count": len(all_bullets),
        "bullet_feedback": feedback,
        "strengths": strengths,
        "top_fixes": top_fixes,
        "suggestions": build_suggestions(breakdown, feedback),
        "points_to_80": max(0, 80 - score),
    }
