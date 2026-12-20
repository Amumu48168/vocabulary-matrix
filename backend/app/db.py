import os

from sqlalchemy import DateTime, String, create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, mapped_column

REVISION = "0004_documents"


class Base(DeclarativeBase):
    pass


class Heartbeat(Base):
    __tablename__ = "worker_heartbeat"
    name = mapped_column(String(64), primary_key=True)
    seen_at = mapped_column(DateTime(timezone=True), nullable=False)


def engine_for(*, migration=False):
    key = "VM_MIGRATION_URL" if migration else "VM_DATABASE_URL"
    raw = os.getenv(key)
    if not raw:
        raise RuntimeError(f"{key} required")
    try:
        url = make_url(raw)
    except Exception:
        raise RuntimeError("Invalid PostgreSQL configuration") from None
    if (url.drivername != "postgresql+psycopg" or not url.database
            or not url.username or not url.host or not url.password):
        raise RuntimeError("Explicit PostgreSQL connection required")
    return create_engine(url, pool_pre_ping=True, pool_size=3, max_overflow=2,
                         pool_timeout=3, hide_parameters=True,
                         connect_args={"connect_timeout": 3, "options": "-c timezone=UTC -c statement_timeout=4000"})


def verify(engine, *, writer=False):
    with engine.connect() as conn:
        row = conn.execute(text("""
            SELECT version_num, current_setting('server_version_num')::int / 10000,
                   rolsuper OR rolcreatedb OR rolcreaterole OR rolbypassrls
                   OR has_schema_privilege(current_user, 'public', 'CREATE')
                   OR has_table_privilege(current_user, 'alembic_version', 'UPDATE')
                   OR has_table_privilege(current_user, 'worker_heartbeat', 'DELETE'),
                   has_table_privilege(current_user, 'worker_heartbeat', 'INSERT'),
                   has_table_privilege(current_user, 'worker_heartbeat', 'UPDATE')
              FROM alembic_version CROSS JOIN pg_roles
             WHERE rolname=current_user
        """)).one()
        if tuple(row) != (REVISION, 16, False, writer, writer):
            raise RuntimeError("Database version, role or migration mismatch")
