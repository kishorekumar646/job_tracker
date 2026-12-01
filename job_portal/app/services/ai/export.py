"""
Author: Kishore Kumar
Render resume / cover letter text into ATS-friendly PDF, DOCX or TXT using one of the templates.
All templates are single-column with standard fonts and no tables or images, so ATS parsers read them cleanly.
"""

import io
from dataclasses import dataclass
from xml.sax.saxutils import escape

from . import text as T


@dataclass(frozen=True)
class Template:
    id: str
    name: str
    description: str
    font: str
    bold: str
    size: float
    name_size: float
    accent: str
    centered: bool
    docx_font: str


TEMPLATES = {
    t.id: t for t in (
        Template("classic", "Classic", "Timeless serif layout with centred header. Safe for every ATS and industry.",
                 "Times-Roman", "Times-Bold", 10.5, 18, "#000000", True, "Times New Roman"),
        Template("modern", "Modern", "Clean sans-serif with a navy accent. Great for tech, product and business roles.",
                 "Helvetica", "Helvetica-Bold", 10, 20, "#1f4e79", False, "Calibri"),
        Template("compact", "Compact", "Tighter spacing that fits more experience on one page.",
                 "Helvetica", "Helvetica-Bold", 9, 15, "#333333", False, "Arial"),
        Template("executive", "Executive", "Spacious serif layout with a deep green accent for senior roles.",
                 "Times-Roman", "Times-Bold", 11, 20, "#14532d", True, "Georgia"),
    )
}

FORMATS = {"pdf": "application/pdf",
           "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
           "txt": "text/plain; charset=utf-8"}


def _latin(s: str) -> str:
    """Built-in PDF fonts are Latin-1; swap common symbols they cannot draw."""
    s = s.replace("₹", "Rs. ").replace("–", "-").replace("—", "-").replace("’", "'").replace("‘", "'")
    s = s.replace("“", '"').replace("”", '"').replace("…", "...")
    return s.encode("latin-1", "replace").decode("latin-1")


def _blocks(content: str, kind: str):
    """Yield (type, text) with type in name|contact|heading|bullet|para|blank."""
    lines = T.clean_lines(content)
    seen_text = False
    for i, line in enumerate(lines):
        if not line:
            yield "blank", ""
            continue
        if kind == "resume" and not seen_text:
            seen_text = True
            yield "name", line
            continue
        seen_text = True
        if kind == "resume" and (T.heading_key(line) or T.is_heading(line)):
            yield "heading", line.strip(":")
        elif T.is_bullet(line):
            yield "bullet", T.strip_bullet(line)
        elif kind == "resume" and i < 6 and (T.EMAIL_RE.search(line) or T.PHONE_RE.search(line) or T.LINK_RE.search(line)):
            yield "contact", line
        else:
            yield "para", line


def to_pdf(content: str, template: Template, kind: str, title: str) -> bytes:
    from reportlab.lib.colors import HexColor
    from reportlab.lib.enums import TA_CENTER, TA_LEFT
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer

    accent = HexColor(template.accent)
    align = TA_CENTER if template.centered else TA_LEFT
    lead = template.size * 1.35
    styles = {
        "name": ParagraphStyle("name", fontName=template.bold, fontSize=template.name_size, leading=template.name_size * 1.2,
                               alignment=align, textColor=accent, spaceAfter=2),
        "contact": ParagraphStyle("contact", fontName=template.font, fontSize=template.size - 0.5, leading=lead, alignment=align),
        "heading": ParagraphStyle("heading", fontName=template.bold, fontSize=template.size + 1.5, leading=lead + 2,
                                  textColor=accent, spaceBefore=6 if template.id != "compact" else 3, spaceAfter=1),
        "bullet": ParagraphStyle("bullet", fontName=template.font, fontSize=template.size, leading=lead, leftIndent=12,
                                 bulletIndent=2, spaceAfter=1),
        "para": ParagraphStyle("para", fontName=template.font, fontSize=template.size, leading=lead, spaceAfter=2),
    }
    margin = 14 * mm if template.id == "compact" else 18 * mm
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=margin, rightMargin=margin, topMargin=margin, bottomMargin=margin,
                            title=_latin(title), author="JobPilot")
    story = []
    for kind_, text in _blocks(content, kind):
        if kind_ == "blank":
            story.append(Spacer(1, lead * (0.3 if template.id == "compact" else 0.5)))
            continue
        safe = escape(_latin(text))
        if kind_ == "heading":
            story.append(Paragraph(safe.upper(), styles["heading"]))
            story.append(HRFlowable(width="100%", thickness=0.6, color=accent, spaceBefore=0, spaceAfter=3))
        elif kind_ == "bullet":
            story.append(Paragraph(safe, styles["bullet"], bulletText="•"))
        else:
            story.append(Paragraph(safe, styles[kind_]))
    doc.build(story)
    return buf.getvalue()


def to_docx(content: str, template: Template, kind: str) -> bytes:
    from docx import Document
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.shared import Pt, RGBColor

    doc = Document()
    normal = doc.styles["Normal"]
    normal.font.name = template.docx_font
    normal.font.size = Pt(template.size + 0.5)
    rgb = RGBColor.from_string(template.accent.lstrip("#").upper())
    for section in doc.sections:
        section.left_margin = section.right_margin = Pt(50)
        section.top_margin = section.bottom_margin = Pt(45)
    for kind_, text in _blocks(content, kind):
        if kind_ == "blank":
            continue
        if kind_ == "bullet":
            p = doc.add_paragraph(text, style="List Bullet")
        else:
            p = doc.add_paragraph()
            run = p.add_run(text.upper() if kind_ == "heading" else text)
            if kind_ in {"name", "heading"}:
                run.bold = True
                run.font.color.rgb = rgb
                run.font.size = Pt(template.name_size if kind_ == "name" else template.size + 2)
            if kind_ in {"name", "contact"} and template.centered:
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(2)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def render(content: str, fmt: str, template_id: str, kind: str, title: str) -> tuple[bytes, str]:
    template = TEMPLATES.get(template_id, TEMPLATES["classic"])
    if fmt == "pdf":
        return to_pdf(content, template, kind, title), FORMATS["pdf"]
    if fmt == "docx":
        return to_docx(content, template, kind), FORMATS["docx"]
    return content.encode("utf-8"), FORMATS["txt"]
