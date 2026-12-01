"""
Author: Kishore Kumar
AI resume tools, mounted at ``/api/v1/tools``. Metered per plan each calendar month.

    GET    /tools/usage                     plan, this month's usage and limits
    GET    /tools/resume                    text extracted from the uploaded resume (to edit, analyze or re-template)
    POST   /tools/analyze                   ATS score, breakdown, keyword match, bullet feedback ("analysis" / "rescore")
    POST   /tools/ai/edit                   edit a resume from a plain-language instruction ("ai_edit")
    POST   /tools/tailor                    tailor a resume to a job description; saved as a document ("tailor")
    POST   /tools/cover-letters             generate and save a cover letter ("cover_letter")
    GET    /tools/documents[?kind=]         saved tailored resumes and cover letters
    POST   /tools/documents                 save a resume (copy of the base resume, library sample or your own edit)
    GET/PATCH/DELETE /tools/documents/{id}
    GET    /tools/templates                 ATS-friendly templates
    GET    /tools/library                   Resume Library: sample resumes by industry (previews)
    GET    /tools/library/{id}              one sample resume (full text + suggested template)
    POST   /tools/render                    download text as PDF / DOCX / TXT in a template
    GET    /tools/assistant                 chat history, suggestions and credits
    POST   /tools/assistant/messages        send a message to the resume assistant ("chat")
    DELETE /tools/assistant                 clear the conversation
"""

import re
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from ...database import get_async_db
from ...deps import get_current_user
from ...models import CareerDocument, ChatMessage, Job, User, UserProfile
from ...schemas import (
    AIEditRequest, AIEditResult, AnalyzeRequest, ChatIn, DocumentCreate, LibraryCatalog, LibraryResume, ChatMessageOut, ChatState, CoverLetterRequest, DocumentOut, DocumentUpdate, RenderRequest,
    TailorRequest, TailorResult, TemplateOut, ToolsUsage,
)
from ...services import resume_library
from ...services.ai import assistant, cover_letter, editor, llm
from ...services.ai import text as T
from ...services.ai.analysis import analyze as run_analysis
from ...services.ai.export import TEMPLATES, render as render_file
from ...services.ai.tailor import tailor as run_tailor
from ...services.plans import effective_plan, next_month_start, quota
from ...services.usage import record_use, require_quota, usage_summary, used_this_month

router = APIRouter(prefix="/tools", tags=["resume tools"])

MIN_JD = 80


async def _profile(db: AsyncSession, user: User) -> UserProfile | None:
    return await db.scalar(select(UserProfile).where(UserProfile.user_id == user.id))


async def _resume_text(db: AsyncSession, user: User, supplied: str | None) -> str:
    if supplied and supplied.strip():
        return supplied.strip()
    profile = await _profile(db, user)
    if profile and profile.resume_text:
        return profile.resume_text
    raise HTTPException(status.HTTP_400_BAD_REQUEST, "Upload your resume in Settings → Profile, or paste its text.")


async def _job(db: AsyncSession, user: User, job_id: int | None) -> Job | None:
    if job_id is None:
        return None
    job = await db.get(Job, job_id)
    if not job or (job.owner_id is not None and job.owner_id != user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Job not found")
    return job


def _jd(supplied: str | None, job: Job | None) -> str:
    jd = (supplied or "").strip() or (job.description or "" if job else "").strip()
    if len(jd) < MIN_JD:
        raise HTTPException(422, f"Paste the job description (at least {MIN_JD} characters).")
    return jd


async def _own_doc(db: AsyncSession, user: User, doc_id: int) -> CareerDocument:
    doc = await db.get(CareerDocument, doc_id)
    if not doc or doc.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Document not found")
    return doc


def _title(kind: str, job_title: str | None, company: str | None) -> str:
    base = "Resume" if kind == "resume" else "Cover letter"
    target = " at ".join(x for x in (job_title, company) if x)
    return f"{base} – {target}"[:200] if target else base


@router.get("/usage", response_model=ToolsUsage)
async def usage(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_async_db)):
    profile = await _profile(db, user)
    return ToolsUsage(plan=effective_plan(user), usage=await usage_summary(db, user), resets_at=next_month_start(),
                      has_resume=bool(profile and profile.resume_text), ai_model=llm.enabled(), ai_provider=llm.provider_name())


@router.get("/resume")
async def resume_text(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_async_db)) -> dict:
    profile = await _profile(db, user)
    return {"text": profile.resume_text if profile else None, "filename": profile.resume_filename if profile else None,
            "score": profile.resume_score if profile and profile.resume_text else None,
            "updated_at": profile.resume_uploaded_at if profile else None}


@router.post("/analyze")
async def analyze(body: AnalyzeRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_async_db)) -> dict:
    feature = "rescore" if body.rescore else "analysis"
    doc = await _own_doc(db, user, body.document_id) if body.document_id else None
    if doc and doc.kind != "resume":
        raise HTTPException(422, "Only resumes can be analysed.")
    text = (body.resume_text or "").strip() or (doc.content if doc else await _resume_text(db, user, None))
    await require_quota(db, user, feature)
    result = await run_in_threadpool(run_analysis, text, body.job_description)
    record_use(db, user, feature)
    # Remember the score: on the saved resume, or on the uploaded base resume when it was analysed as-is.
    if doc:
        doc.score = result["score"]
    elif not (body.resume_text or "").strip():
        profile = await _profile(db, user)
        if profile:
            profile.resume_score = result["score"]
    await db.commit()
    return result


@router.post("/ai/edit", response_model=AIEditResult)
async def ai_edit(body: AIEditRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_async_db)):
    """Edit a resume from a plain-language instruction. Only edits that change the text use an "ai_edit" credit."""
    doc = await _own_doc(db, user, body.document_id) if body.document_id else None
    text = (body.resume_text or "").strip() or (doc.content if doc else await _resume_text(db, user, None))
    await require_quota(db, user, "ai_edit")
    result = await editor.edit(text, body.instruction.strip(), body.job_description)
    if result["changed"]:
        record_use(db, user, "ai_edit")
        await db.commit()
    return AIEditResult(**result)


@router.post("/tailor", response_model=TailorResult)
async def tailor(body: TailorRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_async_db)):
    text = await _resume_text(db, user, body.resume_text)
    job = await _job(db, user, body.job_id)
    jd = _jd(body.job_description, job)
    job_title = (body.job_title or (job.title if job else "") or "").strip() or None
    company = (body.company or (job.company if job else "") or "").strip() or None
    await require_quota(db, user, "tailor")
    result = await run_tailor(text, jd, job_title, company, body.include_keywords)
    record_use(db, user, "tailor")
    doc = None
    if body.save:
        doc = CareerDocument(user_id=user.id, kind="resume", title=_title("resume", job_title, company), content=result["content"],
                             job_title=job_title, company=company, job_description=jd, job_id=job.id if job else None,
                             score=result["score_after"])
        db.add(doc)
    await db.commit()
    if doc:
        await db.refresh(doc)
    return TailorResult(**result, document=DocumentOut.model_validate(doc) if doc else None)


@router.post("/cover-letters", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
async def create_cover_letter(body: CoverLetterRequest, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_async_db)):
    source = await _own_doc(db, user, body.resume_document_id) if body.resume_document_id else None
    text = source.content if source else await _resume_text(db, user, None)
    job = await _job(db, user, body.job_id)
    jd = _jd(body.job_description or (source.job_description if source else None), job)
    job_title = (body.job_title or (job.title if job else "") or (source.job_title if source else "") or "").strip()
    company = (body.company or (job.company if job else "") or (source.company if source else "") or "").strip()
    if not job_title or not company:
        raise HTTPException(422, "Enter the job title and company.")
    await require_quota(db, user, "cover_letter")
    profile = await _profile(db, user)
    contact = T.contact_info(text)
    letter = await cover_letter.generate(
        text, user.name or "", contact["email"] or user.email, (profile.phone if profile else None) or contact["phone"],
        jd, job_title, company, body.tone, body.hiring_manager,
    )
    record_use(db, user, "cover_letter")
    doc = CareerDocument(user_id=user.id, kind="cover_letter", title=_title("cover_letter", job_title, company), content=letter,
                         job_title=job_title, company=company, job_description=jd, job_id=job.id if job else None)
    db.add(doc)
    await db.commit()
    await db.refresh(doc)
    return DocumentOut.model_validate(doc)


@router.get("/documents", response_model=list[DocumentOut])
async def documents(kind: Optional[Literal["resume", "cover_letter"]] = None, user: User = Depends(get_current_user),
                    db: AsyncSession = Depends(get_async_db)):
    q = select(CareerDocument).where(CareerDocument.user_id == user.id)
    if kind:
        q = q.where(CareerDocument.kind == kind)
    rows = (await db.scalars(q.order_by(CareerDocument.updated_at.desc(), CareerDocument.id.desc()).limit(200))).all()
    return [DocumentOut.model_validate(d) for d in rows]


MAX_DOCUMENTS = 100


@router.post("/documents", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
async def create_document(body: DocumentCreate, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_async_db)):
    """Save a resume you wrote or copied (e.g. an edited base resume or a library sample). Not metered."""
    if body.template not in TEMPLATES:
        raise HTTPException(422, "Unknown template")
    count = len((await db.scalars(select(CareerDocument.id).where(CareerDocument.user_id == user.id))).all())
    if count >= MAX_DOCUMENTS:
        raise HTTPException(status.HTTP_409_CONFLICT, f"You can keep up to {MAX_DOCUMENTS} documents. Delete some first.")
    doc = CareerDocument(user_id=user.id, kind="resume", title=body.title.strip(), content=body.content, template=body.template,
                         job_title=(body.job_title or None), company=(body.company or None))
    db.add(doc)
    await db.commit()
    await db.refresh(doc)
    return DocumentOut.model_validate(doc)


@router.get("/documents/{doc_id}", response_model=DocumentOut)
async def get_document(doc_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_async_db)):
    return DocumentOut.model_validate(await _own_doc(db, user, doc_id))


@router.patch("/documents/{doc_id}", response_model=DocumentOut)
async def update_document(doc_id: int, body: DocumentUpdate, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_async_db)):
    doc = await _own_doc(db, user, doc_id)
    if body.template is not None and body.template not in TEMPLATES:
        raise HTTPException(422, "Unknown template")
    if body.content is not None and body.content != doc.content:
        doc.score = None  # the stored ATS score described the old text; re-analyse to get a fresh one
    for field in ("title", "content", "template"):
        value = getattr(body, field)
        if value is not None:
            setattr(doc, field, value.strip() if field == "title" else value)
    await db.commit()
    await db.refresh(doc)
    return DocumentOut.model_validate(doc)


@router.delete("/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(doc_id: int, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_async_db)):
    await db.delete(await _own_doc(db, user, doc_id))
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/templates", response_model=list[TemplateOut])
async def templates():
    return [TemplateOut(id=t.id, name=t.name, description=t.description, accent=t.accent) for t in TEMPLATES.values()]


@router.get("/library", response_model=LibraryCatalog)
async def library(user: User = Depends(get_current_user)):
    cats = resume_library.catalog()
    return LibraryCatalog(total=sum(c["count"] for c in cats), categories=cats)


@router.get("/library/{item_id}", response_model=LibraryResume)
async def library_item(item_id: str, user: User = Depends(get_current_user)):
    item = resume_library.get(item_id)
    if not item:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Resume not found")
    return item


@router.post("/render")
async def render(body: RenderRequest, user: User = Depends(get_current_user)):
    if body.template not in TEMPLATES:
        raise HTTPException(422, "Unknown template")
    data, media = await run_in_threadpool(render_file, body.content, body.format, body.template, body.kind, body.title)
    name = re.sub(r"[^A-Za-z0-9._ -]+", "", body.title).strip().replace(" ", "_")[:80] or "document"
    return Response(data, media_type=media, headers={"Content-Disposition": f'attachment; filename="{name}.{body.format}"'})


async def _chat_state(db: AsyncSession, user: User) -> ChatState:
    rows = (await db.scalars(
        select(ChatMessage).where(ChatMessage.user_id == user.id).order_by(ChatMessage.id.desc()).limit(100)
    )).all()
    return ChatState(
        messages=[ChatMessageOut.model_validate(m) for m in reversed(rows)], suggestions=assistant.SUGGESTIONS,
        used=(await used_this_month(db, user.id))["chat"], limit=quota(user, "chat"), ai_model=llm.enabled(),
    )


@router.get("/assistant", response_model=ChatState)
async def chat_history(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_async_db)):
    return await _chat_state(db, user)


@router.post("/assistant/messages", response_model=ChatState)
async def chat(body: ChatIn, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_async_db)):
    message = body.message.strip()
    if not message:
        raise HTTPException(422, "Type a message")
    await require_quota(db, user, "chat")
    profile = await _profile(db, user)
    recent = (await db.scalars(
        select(ChatMessage).where(ChatMessage.user_id == user.id).order_by(ChatMessage.id.desc()).limit(12)
    )).all()[::-1]
    last_assistant = next((m for m in reversed(recent) if m.role == "assistant"), None)
    history = [{"role": m.role, "content": m.content} for m in recent]
    text, meta = await assistant.reply(message, history, (profile.resume_text if profile else "") or "",
                                       last_assistant.meta if last_assistant else None)
    db.add(ChatMessage(user_id=user.id, role="user", content=message))
    db.add(ChatMessage(user_id=user.id, role="assistant", content=text, meta=meta or None))
    record_use(db, user, "chat")
    await db.commit()
    return await _chat_state(db, user)


@router.delete("/assistant", status_code=status.HTTP_204_NO_CONTENT)
async def clear_chat(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_async_db)):
    await db.execute(delete(ChatMessage).where(ChatMessage.user_id == user.id))
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
