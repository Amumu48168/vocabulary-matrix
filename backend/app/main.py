from contextlib import asynccontextmanager

from fastapi import FastAPI, Response
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from .db import engine_for, verify


class Readiness(BaseModel):
    database: bool
    worker: bool


def create_app():
    engine = engine_for()

    @asynccontextmanager
    async def lifespan(app):
        try:
            verify(engine)
            yield
        finally:
            engine.dispose()

    app = FastAPI(title="Vocabulary Matrix", lifespan=lifespan, docs_url=None,
                  openapi_url=None, redoc_url=None)

    @app.get("/api/v1/health/live")
    def live():
        return {"live": True}

    @app.get("/api/v1/health/ready")
    def ready(response: Response) -> Readiness:
        response.headers["Cache-Control"] = "no-store"
        try:
            with Session(engine) as session:
                fresh = session.scalar(text("""
                    SELECT EXISTS (
                        SELECT 1 FROM worker_heartbeat
                         WHERE name='default' AND seen_at BETWEEN
                         now() - interval '15 seconds' AND now()
                    )
                """))
            status = Readiness(database=True, worker=fresh)
        except SQLAlchemyError:
            status = Readiness(database=False, worker=False)
        if not status.worker:
            response.status_code = 503
        return status

    import os
    if os.environ.get("VM_LAB_PORT"):
        from .lab import mount
        mount(app,engine)
    return app
