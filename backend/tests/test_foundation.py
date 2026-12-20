import os
import subprocess
import sys
import time

import httpx
import pytest
from sqlalchemy import text
from sqlalchemy.exc import ProgrammingError

from app.db import engine_for, verify
from app.main import create_app
from app.worker import heartbeat
from tools.local_pg import clean_env, free_port


@pytest.mark.parametrize("url", ["", "sqlite:///x", "postgresql+psycopg://localhost/test"])
def test_unconfigured(monkeypatch, url):
    monkeypatch.setenv("VM_DATABASE_URL", url)
    with pytest.raises(RuntimeError):
        create_app()


@pytest.mark.parametrize("role", ["VM_TEST_API", "VM_TEST_WORKER"])
def test_runtime_cannot_migrate(monkeypatch,role):
    monkeypatch.setenv("VM_DATABASE_URL",os.environ[role])
    engine = engine_for()
    try:
        verify(engine,writer=role=="VM_TEST_WORKER")
        with pytest.raises(RuntimeError, match="role"):
            verify(engine,writer=role!="VM_TEST_WORKER")
        with engine.connect() as conn:
            assert conn.scalar(text("show timezone")) == "UTC"
            assert not conn.scalar(text("SELECT has_schema_privilege(current_user,'public','CREATE')"))
            assert not conn.scalar(text("SELECT has_table_privilege(current_user,'alembic_version','UPDATE')"))
            assert not conn.scalar(text("SELECT has_table_privilege(current_user,'worker_heartbeat','DELETE')"))
        if role == "VM_TEST_API":
            with pytest.raises(ProgrammingError) as error:
                heartbeat(engine)
            assert error.value.orig.sqlstate == "42501"
    finally:
        engine.dispose()


def test_real_http_and_worker(monkeypatch):
    monkeypatch.setenv("VM_DATABASE_URL",os.environ["VM_TEST_WORKER"])
    engine = engine_for()
    with engine.begin() as conn:
        conn.execute(text("UPDATE worker_heartbeat SET seen_at=now()-interval '1 minute'"))
    port = free_port()
    def launch(key, *args):
        return subprocess.Popen([sys.executable,"-m",*args],
            env=dict(clean_env(),VM_DATABASE_URL=os.environ[key]))

    def wait_for(client, status):
        for _ in range(100):
            try:
                resp = client.get("/ready")
                if resp.status_code == status:
                    assert resp.headers["cache-control"]=="no-store"
                    assert resp.json()=={"database":True,"worker":status==200}
                    return
            except httpx.ConnectError:
                pass
            time.sleep(.15)
        pytest.fail(f"Readiness never reached {status}")

    api = launch("VM_TEST_API","uvicorn","app.main:create_app","--factory",
                 "--host","127.0.0.1","--port",str(port))
    try:
        with httpx.Client(base_url=f"http://127.0.0.1:{port}/api/v1/health",trust_env=False) as client:
            wait_for(client,503)
            assert client.get("/live").json()=={"live":True}
            worker = launch("VM_TEST_WORKER","app.worker")
            try:
                wait_for(client,200)
                assert worker.poll() is None
            finally:
                worker.terminate()
                worker.wait(timeout=10)
            with engine.begin() as conn:
                conn.execute(text("UPDATE worker_heartbeat SET seen_at=now()-interval '16 seconds'"))
            wait_for(client,503)
    finally:
        api.terminate()
        api.wait(timeout=10)
        engine.dispose()
