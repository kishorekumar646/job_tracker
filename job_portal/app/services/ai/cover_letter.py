"""
Author: Kishore Kumar
Cover letter generator: role-specific letter built from the resume's own skills and results.
"""

from datetime import date

from ..skills import extract_skills
from . import llm
from . import text as T

TONES = ("professional", "enthusiastic", "concise")


def _join(items: list[str]) -> str:
    items = [i for i in items if i]
    if len(items) <= 1:
        return "".join(items)
    return ", ".join(items[:-1]) + " and " + items[-1]


def _as_sentence(bullet: str) -> str:
    b = T.improve_bullet(bullet).rstrip(".")
    return "I " + b[0].lower() + b[1:] + "." if b else ""


def rule_letter(resume_text: str, name: str, email: str | None, phone: str | None, job_description: str,
                job_title: str, company: str, tone: str, hiring_manager: str | None) -> str:
    keywords = T.jd_keywords(job_description) if job_description else []
    matched, _ = T.match_keywords(resume_text, keywords)
    skills = matched[:4] or extract_skills(resume_text)[:4]
    years = T.experience_years(resume_text)
    years_txt = f"{int(years)}+ years of experience" if years and years >= 1 else "hands-on experience"
    bullets = T.bullets(T.parse(resume_text))
    results = sorted(
        (b for b in bullets if T.has_metric(b)),
        key=lambda b: -sum(T.contains(b, k) for k in keywords),
    )[: (1 if tone == "concise" else 2)]
    company = company or "your company"
    role = job_title or "this role"

    greeting = f"Dear {hiring_manager.strip()}," if hiring_manager and hiring_manager.strip() else "Dear Hiring Manager,"
    if tone == "enthusiastic":
        opening = (f"I was excited to see the {role} opening at {company}. With {years_txt}"
                   f"{' in ' + _join(skills) if skills else ''}, I would love to bring my energy and skills to your team.")
    elif tone == "concise":
        opening = f"Please consider my application for the {role} position at {company}. I bring {years_txt}{' in ' + _join(skills) if skills else ''}."
    else:
        opening = (f"I am writing to apply for the {role} position at {company}. With {years_txt}"
                   f"{' in ' + _join(skills) if skills else ''}, I am confident I can contribute from day one.")

    paragraphs = [greeting, opening]
    if matched and tone != "concise":
        paragraphs.append(
            f"Your job description emphasises {_join(matched[:4])}. These are areas I work in every day, "
            "and I focus on turning them into dependable, measurable outcomes for the business."
        )
    if results:
        lead = "For example, " if tone != "concise" else ""
        paragraphs.append(lead + " ".join(_as_sentence(r) for r in results))
    if tone == "enthusiastic":
        closing = (f"I would be thrilled to discuss how I can help {company} reach its goals. "
                   "Thank you for your time and consideration. I look forward to hearing from you!")
    elif tone == "concise":
        closing = "I would welcome a conversation about how I can help. Thank you for your consideration."
    else:
        closing = (f"I would welcome the opportunity to discuss how my background can support {company}'s goals. "
                   "Thank you for your time and consideration.")
    paragraphs.append(closing)
    contact = " | ".join(x for x in (email, phone) if x)
    paragraphs.append("Sincerely,\n" + (name or "") + ("\n" + contact if contact else ""))
    return f"{date.today():%d %B %Y}\n\n" + "\n\n".join(paragraphs) + "\n"


async def generate(resume_text: str, name: str, email: str | None, phone: str | None, job_description: str,
                   job_title: str, company: str, tone: str = "professional", hiring_manager: str | None = None) -> str:
    tone = tone if tone in TONES else "professional"
    fallback = rule_letter(resume_text, name, email, phone, job_description, job_title, company, tone, hiring_manager)
    if not llm.enabled():
        return fallback
    prompt = (
        f"Write a {tone} cover letter (250-350 words, 3-4 paragraphs) for {name or 'the candidate'} applying to the "
        f"'{job_title}' role at {company or 'the company'}. Address it to {hiring_manager or 'Hiring Manager'}. "
        "Use ONLY facts from the resume; never invent employers, numbers, degrees or skills. "
        "End with 'Sincerely,' and the candidate's name. Return only the letter.\n\nRESUME:\n"
        + resume_text[:6000] + "\n\nJOB DESCRIPTION:\n" + job_description[:3500]
    )
    out = await llm.complete("You are an expert career coach and cover letter writer.", [{"role": "user", "content": prompt}], max_tokens=700)
    return out.strip() + "\n" if out and len(out) >= 200 else fallback
