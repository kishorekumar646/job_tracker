"""
Author: Kishore Kumar
Resume text parsing: sections, contact details, bullets, keywords and bullet rewriting.
"""

import re
from collections import Counter
from dataclasses import dataclass, field

from ..skills import extract_skills

SECTION_ALIASES: dict[str, tuple[str, ...]] = {
    "summary": ("summary", "professional summary", "profile", "about me", "about", "objective", "career objective",
                "professional profile", "career summary", "executive summary"),
    "experience": ("experience", "work experience", "professional experience", "employment history", "work history",
                   "employment", "relevant experience", "career history", "internships", "internship"),
    "education": ("education", "academic background", "qualifications", "academics", "academic qualifications",
                  "educational qualifications"),
    "skills": ("skills", "technical skills", "core competencies", "key skills", "skills & tools", "skills and tools",
               "technologies", "tech stack", "competencies", "areas of expertise", "tools"),
    "projects": ("projects", "personal projects", "key projects", "academic projects", "selected projects"),
    "certifications": ("certifications", "certificates", "licenses", "courses", "licenses & certifications",
                       "certifications & courses", "training"),
    "achievements": ("achievements", "awards", "honors", "honours", "accomplishments", "awards & achievements"),
    "languages": ("languages",),
    "interests": ("interests", "hobbies"),
}
SECTION_TITLES = {
    "summary": "Professional Summary", "experience": "Experience", "education": "Education", "skills": "Skills",
    "projects": "Projects", "certifications": "Certifications", "achievements": "Achievements",
    "languages": "Languages", "interests": "Interests",
}
_HEADING_TO_KEY = {alias: key for key, aliases in SECTION_ALIASES.items() for alias in aliases}

BULLET_CHARS = "-•*▪●◦‣–·»>"
_BULLET_RE = re.compile(r"^\s*[" + re.escape(BULLET_CHARS) + r"]\s*")

EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
PHONE_RE = re.compile(r"(?<![\w/])\+?\(?\d[\d\s().-]{7,16}\d(?![\w/])")
LINK_RE = re.compile(r"(linkedin\.com/\S+|github\.com/\S+|https?://\S+|www\.\S+)", re.IGNORECASE)
YEAR_RE = re.compile(r"\b(19|20)\d{2}\b")
METRIC_RE = re.compile(
    r"(\d+(\.\d+)?\s?%|[$₹€£]\s?\d|\b\d+(\.\d+)?\s?(k|m|x|mn|bn|million|billion|lakh|lakhs|crore|crores|hrs?|hours|"
    r"days|weeks|months|users|customers|clients|people|members|engineers|projects|percent|tickets|requests|transactions)\b"
    r"|\b\d{2,}\b|\b(doubled|tripled|halved)\b)",
    re.IGNORECASE,
)
PRONOUN_RE = re.compile(r"\b(I|me|my|myself)\b")

ACTION_VERBS = {
    "accelerated", "achieved", "administered", "analyzed", "analysed", "architected", "automated", "boosted", "built",
    "championed", "coached", "collaborated", "configured", "consolidated", "coordinated", "created", "cut", "debugged",
    "decreased", "defined", "delivered", "deployed", "designed", "developed", "devised", "diagnosed", "directed",
    "drove", "eliminated", "enabled", "engineered", "enhanced", "established", "evaluated", "executed", "expanded",
    "facilitated", "forecasted", "founded", "generated", "grew", "guided", "headed", "identified", "implemented",
    "improved", "increased", "initiated", "integrated", "introduced", "launched", "led", "managed", "mentored",
    "migrated", "modernized", "monitored", "negotiated", "optimized", "optimised", "orchestrated", "organized",
    "overhauled", "owned", "partnered", "pioneered", "planned", "presented", "prioritized", "produced", "programmed",
    "published", "raised", "redesigned", "reduced", "refactored", "resolved", "restructured", "revamped",
    "saved", "scaled", "secured", "shipped", "simplified", "spearheaded", "standardized", "streamlined",
    "strengthened", "supervised", "supported", "tested", "trained", "transformed", "troubleshot", "upgraded",
    "validated", "won", "wrote", "authored", "contributed", "conducted", "maintained", "prepared", "reviewed",
    "handled", "processed", "researched", "translated", "audited", "closed", "converted", "onboarded", "recruited",
}

# weak opener -> replacement verb (applied at the start of a bullet only)
WEAK_OPENERS: list[tuple[re.Pattern, str]] = [
    (re.compile(r"^(was\s+)?responsible\s+for\s+", re.I), ""),
    (re.compile(r"^(was\s+)?in\s+charge\s+of\s+", re.I), ""),
    (re.compile(r"^(was\s+)?tasked\s+with\s+", re.I), ""),
    (re.compile(r"^duties\s+included\s+", re.I), ""),
    (re.compile(r"^worked\s+on\s+", re.I), "Developed "),
    (re.compile(r"^worked\s+with\s+", re.I), "Collaborated with "),
    (re.compile(r"^helped\s+(to\s+)?", re.I), "Contributed to "),
    (re.compile(r"^assisted\s+(in|with)\s+", re.I), "Supported "),
    (re.compile(r"^assisted\s+", re.I), "Supported "),
    (re.compile(r"^(was\s+)?involved\s+in\s+", re.I), "Contributed to "),
    (re.compile(r"^participated\s+in\s+", re.I), "Contributed to "),
    (re.compile(r"^(was\s+)?part\s+of\s+", re.I), "Contributed to "),
    (re.compile(r"^did\s+", re.I), "Executed "),
    (re.compile(r"^made\s+", re.I), "Built "),
]
_GERUND_PAST = {
    "managing": "Managed", "developing": "Developed", "building": "Built", "leading": "Led", "creating": "Created",
    "maintaining": "Maintained", "designing": "Designed", "handling": "Handled", "testing": "Tested",
    "writing": "Wrote", "running": "Ran", "implementing": "Implemented", "coordinating": "Coordinated",
    "overseeing": "Oversaw", "supporting": "Supported", "analyzing": "Analyzed", "analysing": "Analysed",
    "preparing": "Prepared", "monitoring": "Monitored", "planning": "Planned", "training": "Trained",
    "reviewing": "Reviewed", "executing": "Executed", "delivering": "Delivered", "automating": "Automated",
    "improving": "Improved", "migrating": "Migrated", "deploying": "Deployed", "conducting": "Conducted",
    "ensuring": "Ensured", "providing": "Provided", "resolving": "Resolved", "driving": "Drove",
    "setting": "Set up", "owning": "Owned", "mentoring": "Mentored", "optimizing": "Optimized",
    "integrating": "Integrated", "documenting": "Documented", "debugging": "Debugged", "researching": "Researched",
    "organizing": "Organized", "processing": "Processed", "updating": "Updated", "tracking": "Tracked",
    "communicating": "Communicated", "collaborating": "Collaborated", "gathering": "Gathered", "defining": "Defined",
}
CLICHES = (
    "team player", "hard worker", "hardworking", "hard-working", "go-getter", "detail-oriented", "detail oriented",
    "self-starter", "self starter", "think outside the box", "synergy", "results-driven", "results driven",
    "dynamic", "passionate", "highly motivated", "excellent communication skills", "go-to person", "best of breed",
    "proven track record", "strategic thinker", "fast learner", "quick learner",
)

STOPWORDS = set("""
a about above after again against all also am an and any are as at be because been before being below between both
but by can could did do does doing down during each etc few for from further had has have having he her here hers
him his how i if in into is it its itself just like may me more most must my no nor not now of off on once only or
other our ours out over own per plus same she should so some such than that the their theirs them then there these
they this those through to too under until up upon us very via was we were what when where which while who whom why
will with within without would you your yours able across along already among around based best candidate candidates
company work working job role roles position team teams year years experience experienced strong good great excellent
ability skills skill knowledge understanding including include includes required requirements requirement preferred
plus bonus responsibilities responsible looking join new using use used well within opportunity environment
apply applicants etc e.g eg i.e ie day days week weeks month months must-have nice-to-have related relevant
across highly key multiple various within ensure ensuring help helping make making build building provide providing
support supporting other others own will shall want need needs we're you'll you're it's also our us high level
senior junior mid staff principal intern interns engineer engineers developer developers specialist associate
""".split())

_WORD_RE = re.compile(r"[A-Za-z][A-Za-z0-9+#./-]*[A-Za-z0-9+#]|[A-Za-z]")


@dataclass
class Section:
    key: str  # canonical key, or "other"
    heading: str
    lines: list[str] = field(default_factory=list)


@dataclass
class ParsedResume:
    name: str = ""
    header: list[str] = field(default_factory=list)  # contact lines under the name
    sections: list[Section] = field(default_factory=list)

    def get(self, key: str) -> Section | None:
        return next((s for s in self.sections if s.key == key), None)

    @property
    def keys(self) -> set[str]:
        return {s.key for s in self.sections}


def clean_lines(text: str) -> list[str]:
    return [re.sub(r"[ \t]+", " ", line).strip() for line in text.replace("\r", "").split("\n")]


def heading_key(line: str) -> str | None:
    """Canonical section key when ``line`` is a section heading."""
    raw = line.strip().strip(":").strip()
    if not raw or len(raw) > 45:
        return None
    norm = re.sub(r"\s+", " ", raw.lower())
    if norm in _HEADING_TO_KEY:
        return _HEADING_TO_KEY[norm]
    return None


def is_heading(line: str) -> bool:
    if heading_key(line):
        return True
    raw = line.strip().strip(":")
    return (2 < len(raw) <= 35 and raw.isupper() and len(raw.split()) <= 4
            and not re.search(r"[,|@/•]", raw) and not any(ch.isdigit() for ch in raw))


def parse(text: str) -> ParsedResume:
    resume = ParsedResume()
    lines = clean_lines(text)
    current: Section | None = None
    for line in lines:
        if not line:
            if current and current.lines and current.lines[-1] != "":
                current.lines.append("")
            continue
        if heading_key(line) or (resume.name and is_heading(line)):
            key = heading_key(line) or "other"
            current = Section(key=key, heading=line.strip().strip(":").strip())
            resume.sections.append(current)
            continue
        if current is None:
            if not resume.name and len(line) <= 60 and not EMAIL_RE.search(line) and not PHONE_RE.search(line):
                resume.name = line
            else:
                resume.header.append(line)
            continue
        current.lines.append(line)
    for s in resume.sections:
        while s.lines and s.lines[-1] == "":
            s.lines.pop()
    return resume


def is_bullet(line: str) -> bool:
    return bool(_BULLET_RE.match(line))


def strip_bullet(line: str) -> str:
    return _BULLET_RE.sub("", line, count=1).strip()


def bullets(resume: ParsedResume) -> list[str]:
    """Achievement lines from experience/projects/achievements: marked bullets or sentence-like lines."""
    out = []
    for s in resume.sections:
        if s.key not in {"experience", "projects", "achievements", "other"}:
            continue
        for line in s.lines:
            if not line:
                continue
            if is_bullet(line):
                out.append(strip_bullet(line))
            elif s.key != "other" and len(line.split()) >= 8 and not YEAR_RE.search(line[:40]):
                out.append(line)
    return [b for b in out if b]


def contact_info(text: str) -> dict[str, bool | str | None]:
    head = text[:1500]
    email = EMAIL_RE.search(head)
    phone = next((m.group(0).strip() for m in PHONE_RE.finditer(head) if 10 <= len(re.sub(r"\D", "", m.group(0))) <= 15), None)
    link = LINK_RE.search(text)
    return {"email": email.group(0) if email else None, "phone": phone, "link": link.group(0) if link else None}


def first_word(bullet: str) -> str:
    m = re.match(r"[A-Za-z]+", bullet)
    return m.group(0).lower() if m else ""


def starts_with_action_verb(bullet: str) -> bool:
    w = first_word(bullet)
    return w in ACTION_VERBS or (w.endswith("ed") and len(w) > 4 and w not in {"needed", "used", "required"})


def has_metric(text: str) -> bool:
    return bool(METRIC_RE.search(text))


def weak_opener(bullet: str) -> bool:
    return any(p.match(bullet) for p, _ in WEAK_OPENERS)


def improve_bullet(bullet: str) -> str:
    """Rewrite a weak opener with a strong past-tense verb; leaves facts untouched."""
    text = strip_bullet(bullet).strip()
    for pattern, replacement in WEAK_OPENERS:
        m = pattern.match(text)
        if not m:
            continue
        rest = text[m.end():]
        if replacement:
            text = replacement + rest
        else:
            gm = re.match(r"([A-Za-z]+ing)\b\s*", rest)
            if gm and gm.group(1).lower() in _GERUND_PAST:
                text = _GERUND_PAST[gm.group(1).lower()] + " " + rest[gm.end():]
            elif gm:
                text = "Owned " + rest
            else:
                text = "Owned " + rest
        break
    text = PRONOUN_RE.sub("", text) if PRONOUN_RE.match(text) else text
    text = re.sub(r"\s+", " ", text).strip()
    return text[:1].upper() + text[1:] if text else text


def words(text: str) -> list[str]:
    return _WORD_RE.findall(text)


def term_pattern(term: str) -> re.Pattern:
    return re.compile(r"(?<![A-Za-z0-9+#])" + re.escape(term) + r"(?![A-Za-z0-9+#])", re.IGNORECASE)


def contains(text: str, term: str) -> bool:
    return bool(term_pattern(term).search(text))


def jd_keywords(jd: str, limit: int = 25) -> list[str]:
    """Important terms from a job description: known skills first, then repeated phrases and terms."""
    found: dict[str, None] = {s: None for s in extract_skills(jd)}
    tokens = [w for w in words(jd)]
    lowered = [w.lower() for w in tokens]
    bigrams = Counter(
        f"{a} {b}" for a, b in zip(lowered, lowered[1:])
        if a not in STOPWORDS and b not in STOPWORDS and len(a) > 2 and len(b) > 2 and a.isalpha() and b.isalpha()
    )
    for phrase, n in bigrams.most_common(15):
        if n >= 2 and len(found) < limit and not any(phrase in k.lower() or k.lower() in phrase for k in found):
            found[phrase] = None
    counts = Counter(w for w in lowered if w not in STOPWORDS and len(w) > 3 and not w.isdigit())
    # Capitalised tools/proper nouns that appear mid-sentence (e.g. "Snowflake", "SAP") count even once.
    proper = Counter(
        t for i, t in enumerate(tokens)
        if i and (t[:1].isupper() or t.isupper()) and t.lower() not in STOPWORDS and len(t) > 1
        and not tokens[i - 1].endswith(".")
    )
    for word, n in counts.most_common(40):
        if len(found) >= limit:
            break
        if n >= 2 and not any(word in k.lower().split() for k in found):
            found[word] = None
    for word, n in proper.most_common(20):
        if len(found) >= limit:
            break
        if not any(word.lower() == k.lower() or word.lower() in k.lower().split() for k in found):
            found[word] = None
    return list(found)[:limit]


def match_keywords(resume_text: str, keywords: list[str]) -> tuple[list[str], list[str]]:
    matched = [k for k in keywords if contains(resume_text, k)]
    return matched, [k for k in keywords if k not in matched]


def experience_years(text: str) -> float | None:
    m = re.search(r"(\d+(?:\.\d+)?)\+?\s*(?:years|yrs)", text, re.I)
    if m:
        return float(m.group(1))
    years = sorted({int(y.group(0)) for y in YEAR_RE.finditer(text)})
    if len(years) >= 2:
        return float(min(years[-1], 2030) - years[0])
    return None


def render(resume: ParsedResume) -> str:
    """Plain-text resume with uppercase headings and bullet markers."""
    out: list[str] = []
    if resume.name:
        out.append(resume.name)
    out.extend(resume.header)
    for s in resume.sections:
        out.append("")
        out.append(s.heading.upper())
        out.extend(s.lines)
    return "\n".join(out).strip() + "\n"
