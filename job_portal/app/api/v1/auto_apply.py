"""
Author: Kishore Kumar
Auto-apply routes, mounted at ``/api/v1/auto-apply``.

    GET  /auto-apply/status   readiness, schedule, today's usage and last run
    POST /auto-apply/run      run a sweep now
    POST /auto-apply/sweep    scheduled sweep for ALL users, called by an outside scheduler (X-Cron-Secret)
    GET  /auto-apply/runs     run history
    GET  /auto-apply/runs/{id} job details captured by a run
"""

import asyncio
import hmac
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from ...database import get_async_db, settings
from ...deps import get_current_user
from ...models import Application, AutoApplyRun, JobPreference, User
from ...schemas import AutoApplyRunApplicationOut, AutoApplyRunDetail, AutoApplyRunOut, AutoApplyStatus
from ...services.plans import lifetime_apply_cap
from ...services.auto_apply import applied_today, auto_applied_total, readiness_blockers, run_auto_apply, sweep_all_users

router = APIRouter(prefix="/auto-apply", tags=["auto-apply"])


async def _last_run(db: AsyncSession, user_id: int):
    return await db.scalar(
        select(AutoApplyRun).where(AutoApplyRun.user_id == user_id).order_by(AutoApplyRun.id.desc()).limit(1)
    )


@router.get("/status", response_model=AutoApplyStatus)
async def auto_apply_status(request: Request, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_async_db)):
    prefs = await db.scalar(select(JobPreference).where(JobPreference.user_id == user.id))
    blockers, platforms = await readiness_blockers(db, user.id)
    last = await _last_run(db, user.id)
    interval = settings.AUTO_APPLY_INTERVAL_MINUTES or (settings.AUTO_APPLY_EXTERNAL_MINUTES if settings.CRON_SECRET else 0)
    running = getattr(request.app.state, "auto_apply_sweep_running", False)
    next_check = getattr(request.app.state, "auto_apply_next_check_at", None)
    if next_check is None and interval and not running:
        # The server may have just woken up (Render Free): work the next check out from the last scheduled sweep.
        started = await db.scalar(select(AutoApplyRun.started_at).where(AutoApplyRun.trigger == "scheduled").order_by(AutoApplyRun.id.desc()).limit(1))
        if started:
            next_check = started.replace(tzinfo=timezone.utc) + timedelta(minutes=interval)
    return AutoApplyStatus(
        enabled=bool(prefs and prefs.auto_apply_enabled),
        ready=not blockers, blockers=blockers, connected_platforms=platforms,
        applied_today=await applied_today(db, user.id),
        daily_limit=prefs.daily_limit if prefs else 10,
        lifetime_used=await auto_applied_total(db, user.id),
        lifetime_limit=lifetime_apply_cap(user),
        schedule_interval_minutes=interval,
        next_scheduled_at=next_check,
        scheduled_sweep_running=running,
        last_run=AutoApplyRunOut.model_validate(last, from_attributes=True) if last else None,
    )


_sweep_lock = asyncio.Lock()


@router.post("/sweep")
async def scheduled_sweep(request: Request, x_cron_secret: str = Header("", alias="X-Cron-Secret")) -> dict:
    """Run auto-apply for every user who switched it on. Built for hosts that sleep: an outside scheduler's request
    wakes the server and starts the sweep. Safe to call often (daily limits and "already applied" checks apply)."""
    if not settings.CRON_SECRET:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found")
    if not hmac.compare_digest(x_cron_secret.encode(), settings.CRON_SECRET.encode()):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid cron secret")
    if _sweep_lock.locked():
        return {"status": "busy", "applied": 0}
    async with _sweep_lock:
        state = request.app.state
        state.auto_apply_sweep_running, state.auto_apply_next_check_at = True, None
        try:
            applied = await sweep_all_users()
        finally:
            state.auto_apply_sweep_running = False
            state.auto_apply_next_check_at = datetime.now(timezone.utc) + timedelta(minutes=settings.AUTO_APPLY_EXTERNAL_MINUTES)
    return {"status": "done", "applied": applied}


@router.post("/run", response_model=AutoApplyRunOut)
async def trigger_run(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_async_db)):
    blockers, _ = await readiness_blockers(db, user.id)
    if blockers:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "; ".join(blockers))
    run = await run_auto_apply(db, user, trigger="manual")
    return AutoApplyRunOut.model_validate(run, from_attributes=True)


@router.get("/runs", response_model=list[AutoApplyRunOut])
async def list_runs(
    limit: int = Query(20, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_async_db),
):
    runs = (
        await db.scalars(
            select(AutoApplyRun).where(AutoApplyRun.user_id == user.id).order_by(AutoApplyRun.id.desc()).limit(limit)
        )
    ).all()
    return [AutoApplyRunOut.model_validate(r, from_attributes=True) for r in runs]


@router.get("/runs/{run_id}", response_model=AutoApplyRunDetail)
async def run_details(
    run_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_async_db),
):
    run = await db.scalar(
        select(AutoApplyRun).where(AutoApplyRun.id == run_id, AutoApplyRun.user_id == user.id)
        .options(selectinload(AutoApplyRun.jobs))
    )
    if not run:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Run not found")
    detail = AutoApplyRunDetail.model_validate(run)
    if detail.jobs:
        applications = (await db.scalars(
            select(Application).where(
                Application.user_id == user.id,
                Application.auto_apply_run_job_id.in_([job.id for job in detail.jobs]),
            )
        )).all()
        by_snapshot = {
            application.auto_apply_run_job_id: AutoApplyRunApplicationOut.model_validate(application)
            for application in applications
        }
        for job in detail.jobs:
            job.application = by_snapshot.get(job.id)
    return detail
