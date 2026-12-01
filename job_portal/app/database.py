"""Author: Kishore Kumar. Database configuration with async SQLAlchemy."""

from pathlib import Path
from typing import AsyncGenerator
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base
from sqlalchemy.engine import URL, make_url
from pydantic_settings import BaseSettings
from pydantic import Field, model_validator


_BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    DATABASE_URL: str = f"sqlite+aiosqlite:///{_BASE_DIR / 'job_tracker.db'}"
    UPLOAD_DIR: str = str(_BASE_DIR / "uploads")
    MAX_RESUME_MB: int = 5
    # Minutes between scheduled auto-apply sweeps; 0 disables the scheduler.
    AUTO_APPLY_INTERVAL_MINUTES: int = 30
    # For hosts that sleep (Render Free): an outside scheduler (GitHub Actions, cron-job.org...) calls
    # POST /api/v1/auto-apply/sweep with header X-Cron-Secret. Empty CRON_SECRET disables that endpoint.
    CRON_SECRET: str = ""
    AUTO_APPLY_EXTERNAL_MINUTES: int = 4320  # roughly how often that outside scheduler runs (3 days); shown on the Auto-apply page
    AUTO_APPLY_CRON: str = "0 0 */3 * *"      # the schedule in .github/workflows/auto-apply.yml (UTC); used to show the next check time
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:5174"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = Field(default=30, gt=0)
    REFRESH_TOKEN_EXPIRE_MINUTES: int = Field(default=60 * 24 * 7, gt=0)
    COOKIE_SECURE: bool = False
    FRONTEND_DIST: str = ""
    WEBAUTHN_ORIGIN: str = ""
    WEBAUTHN_RP_ID: str = ""
    RENDER_EXTERNAL_URL: str = ""

    # Auth settings from .env
    JWT_SECRET_KEY: str  # required: set in .env
    JWT_ALGORITHM: str = "HS256"
    REFRESH_TOKEN_EXPIRE_DAYS: int = Field(default=7, gt=0)
    REDIS_URL: str = "redis://localhost:6379/0"

    # HTTPS email works on Render Free; SMTP remains available for other hosts.
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = ""
    BREVO_API_KEY: str = ""
    BREVO_SENDER_EMAIL: str = ""
    BREVO_SENDER_NAME: str = "JobPilot"
    # Optional: read bank credit-alert emails straight from a mailbox (Gmail app password) instead of a forwarder.
    IMAP_HOST: str = ""
    IMAP_PORT: int = 993
    IMAP_USER: str = ""
    IMAP_PASSWORD: str = ""
    IMAP_FROM: str = ""  # only read mail whose sender contains this, e.g. "sbi.co.in"
    IMAP_POLL_SECONDS: int = 20

    # Optional live job feed (https://developer.adzuna.com); without keys only sample/own jobs are shown.
    ADZUNA_APP_ID: str = ""
    ADZUNA_APP_KEY: str = ""
    ADZUNA_COUNTRY: str = "in"

    # UPI "scan to pay" billing. Payments are confirmed manually by an admin from the bank statement.
    UPI_ID: str = ""
    UPI_PAYEE_NAME: str = "JobPilot"
    # Plan prices live in services/plans.py. First-period discount on Elite (0 disables the promotion).
    ELITE_INTRO_DISCOUNT_PERCENT: int = 50
    PRO_DAYS: int = 30  # days granted when an admin grants or extends a plan
    PAYMENT_WEBHOOK_SECRET: str = ""
    ORDER_MINUTES: int = 15
    # Optional bank transfer details shown on checkout next to the UPI QR.
    BANK_ACCOUNT_NAME: str = ""
    BANK_ACCOUNT_NUMBER: str = ""
    BANK_IFSC: str = ""
    BANK_NAME: str = ""
    INVOICE_SELLER_NAME: str = "JobPilot"
    INVOICE_SELLER_ADDRESS: str = ""
    FREE_TOTAL_APPLY_LIMIT: int = 5  # lifetime, per account
    PRO_DAILY_APPLY_LIMIT: int = 50

    # Optional free AI engine: any OpenAI-compatible chat endpoint, e.g. a local Ollama
    # (AI_BASE_URL=http://localhost:11434/v1, AI_MODEL=llama3.1) or a free-tier hosted model.
    # Without it, the built-in rule-based engine handles analysis, tailoring, cover letters and chat.
    # AI_PROVIDER picks a preset (ollama | groq | openrouter | gemini) so only a key is needed; AI_BASE_URL and
    # AI_MODEL override the preset. See app/services/ai/llm.py for the preset values.
    AI_PROVIDER: str = ""
    AI_BASE_URL: str = ""
    AI_API_KEY: str = ""
    AI_MODEL: str = ""
    AI_TIMEOUT_SECONDS: float = 45.0

    model_config = {"env_file": str(_BASE_DIR / ".env"), "env_file_encoding": "utf-8", "extra": "ignore"}

    @model_validator(mode="after")
    def refresh_duration(self) -> "Settings":
        if "REFRESH_TOKEN_EXPIRE_MINUTES" not in self.model_fields_set:
            self.REFRESH_TOKEN_EXPIRE_MINUTES = self.REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60
        return self


settings = Settings()


def database_url(raw: str) -> URL:
    url = make_url(raw)
    if url.drivername in {"postgres", "postgresql"}:
        url = url.set(drivername="postgresql+psycopg")
    if url.drivername == "postgresql+psycopg" and "sslmode" not in url.query:
        url = url.update_query_dict({"sslmode": "require"})
    return url


_url = database_url(settings.DATABASE_URL)
async_engine = create_async_engine(
    _url,
    echo=False,
    pool_pre_ping=True,
    **({"connect_args": {"check_same_thread": False}} if _url.get_backend_name() == "sqlite"
       else {"pool_size": 3, "max_overflow": 2}),
)

async_session_factory = async_sessionmaker(
    bind=async_engine,
    class_=AsyncSession,
    expire_on_commit=False,
)

Base = declarative_base()


async def get_async_db() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_factory() as session:
        yield session