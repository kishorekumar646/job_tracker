"""
Author: Kishore Kumar
Plan catalogue and rules: Free / Pro / Elite, billed monthly, every 6 months or yearly.

A paid plan only counts while it has not expired. Monthly AI-tool quotas reset on the
1st of each calendar month (UTC); ``None`` means unlimited.
"""

from datetime import datetime, timedelta

from ..database import settings
from ..models import User

PAID_PLANS = ("pro", "elite")
PLAN_RANK = {"free": 0, "pro": 1, "elite": 2}

# cycle -> (days, label)
CYCLES: dict[str, tuple[int, str]] = {
    "monthly": (30, "month"),
    "half_yearly": (182, "6 months"),
    "yearly": (365, "year"),
}

# INR list prices per billing cycle.
PRICES: dict[str, dict[str, int]] = {
    "pro": {"monthly": 499, "half_yearly": 2499, "yearly": 3999},
    "elite": {"monthly": 999, "half_yearly": 4999, "yearly": 7999},
}

PLAN_NAMES = {"free": "Free", "pro": "Pro", "elite": "Elite"}
PLAN_TAGLINES = {
    "free": "Best for students, early job seekers and casual users.",
    "pro": "Everything you need to get hired.",
    "elite": "Advanced tools for serious job seekers.",
}

# Monthly AI-tool quotas. Feature keys are the ones recorded in UsageEvent.feature.
FEATURES = ("analysis", "rescore", "tailor", "cover_letter", "chat", "ai_edit")
FEATURE_LABELS = {
    "analysis": "Resume analyses",
    "rescore": "Rescores",
    "tailor": "Tailorings",
    "cover_letter": "Cover letters",
    "chat": "AI chat messages",
    "ai_edit": "AI resume edits",
}
QUOTAS: dict[str, dict[str, int | None]] = {
    "free": {"analysis": 3, "rescore": 5, "tailor": 3, "cover_letter": 3, "chat": 20, "ai_edit": 10},
    "pro": {"analysis": 100, "rescore": None, "tailor": 100, "cover_letter": 100, "chat": 500, "ai_edit": 300},
    "elite": {"analysis": None, "rescore": None, "tailor": None, "cover_letter": None, "chat": None, "ai_edit": None},
}


def effective_plan(user: User) -> str:
    if user.plan in PAID_PLANS and user.plan_expires_at and user.plan_expires_at > datetime.utcnow():
        return user.plan
    return "free"


def is_paid(user: User) -> bool:
    return effective_plan(user) != "free"


def quota(user: User, feature: str) -> int | None:
    return QUOTAS[effective_plan(user)][feature]


def daily_apply_cap(user: User) -> int:
    return settings.PRO_DAILY_APPLY_LIMIT


def lifetime_apply_cap(user: User) -> int | None:
    """Free accounts get a fixed number of auto-applies in total; paid plans are limited per day only."""
    return None if is_paid(user) else settings.FREE_TOTAL_APPLY_LIMIT


def list_price(plan: str, cycle: str) -> int:
    return PRICES[plan][cycle]


def intro_price(plan: str, cycle: str) -> int | None:
    """First-period promotional price (Elite only), or None when no promotion is running."""
    pct = settings.ELITE_INTRO_DISCOUNT_PERCENT
    if plan != "elite" or not 0 < pct < 100:
        return None
    return PRICES[plan][cycle] * (100 - pct) // 100  # 50% of 999 -> 499, matching the advertised price


def per_day(amount_inr: int, cycle: str) -> int:
    return max(1, round(amount_inr / CYCLES[cycle][0]))


def savings(plan: str, cycle: str) -> int:
    """How much a longer cycle saves against paying monthly for the same period."""
    months = {"monthly": 1, "half_yearly": 6, "yearly": 12}[cycle]
    return max(0, PRICES[plan]["monthly"] * months - PRICES[plan][cycle])


def month_start(now: datetime | None = None) -> datetime:
    now = now or datetime.utcnow()
    return now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def next_month_start(now: datetime | None = None) -> datetime:
    start = month_start(now)
    return (start + timedelta(days=32)).replace(day=1)


def grant_plan(user: User, plan: str, days: int) -> datetime:
    """Activate or extend ``plan`` for ``days``; returns when the new period starts.

    Renewing the same plan extends its expiry. Upgrading Pro -> Elite starts Elite now and carries the
    remaining Pro time over to the end, so no paid time is lost.
    """
    now = datetime.utcnow()
    current = effective_plan(user)
    remaining = (user.plan_expires_at - now) if current != "free" else timedelta()
    if current == "free":
        user.pro_welcome_pending = True
    if current == plan:
        start = user.plan_expires_at
        user.plan_expires_at = user.plan_expires_at + timedelta(days=days)
    else:
        start = now
        user.plan_expires_at = now + timedelta(days=days) + remaining
    user.plan = plan
    return start


def grant_pro(user: User) -> None:
    """Admin grant: extend whichever paid plan is active, otherwise start Pro."""
    plan = effective_plan(user)
    grant_plan(user, plan if plan != "free" else "pro", settings.PRO_DAYS)
