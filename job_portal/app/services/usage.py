"""
Author: Kishore Kumar
Monthly quota metering for the AI resume tools.
"""

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..models import UsageEvent, User
from .plans import FEATURE_LABELS, FEATURES, PLAN_NAMES, effective_plan, month_start, next_month_start, quota


async def used_this_month(db: AsyncSession, user_id: int) -> dict[str, int]:
    rows = await db.execute(
        select(UsageEvent.feature, func.count()).where(
            UsageEvent.user_id == user_id, UsageEvent.created_at >= month_start(),
        ).group_by(UsageEvent.feature)
    )
    counts = {feature: 0 for feature in FEATURES}
    counts.update({feature: n for feature, n in rows.all()})
    return counts


async def usage_summary(db: AsyncSession, user: User) -> list[dict]:
    used = await used_this_month(db, user.id)
    return [
        {"feature": f, "label": FEATURE_LABELS[f], "used": used[f], "limit": quota(user, f)}
        for f in FEATURES
    ]


async def require_quota(db: AsyncSession, user: User, feature: str) -> None:
    """Raise 402 when the user's plan has no ``feature`` uses left this month."""
    limit = quota(user, feature)
    if limit is None:
        return
    used = (await used_this_month(db, user.id))[feature]
    if used >= limit:
        plan = PLAN_NAMES[effective_plan(user)]
        raise HTTPException(
            status.HTTP_402_PAYMENT_REQUIRED,
            f"You have used all {limit} {FEATURE_LABELS[feature].lower()} on the {plan} plan this month. "
            f"Upgrade for more, or wait until {next_month_start():%d %b}.",
        )


def record_use(db: AsyncSession, user: User, feature: str) -> None:
    """Add a usage row; the caller commits it together with the result."""
    db.add(UsageEvent(user_id=user.id, feature=feature))
