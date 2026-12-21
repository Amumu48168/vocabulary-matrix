"""Temporary concurrency lab. No application tables or production grants."""
from concurrent.futures import ThreadPoolExecutor
from time import monotonic, sleep

import psycopg


def probe(dsn):
    if not __debug__:
        raise RuntimeError('Assertions must be enabled')
    with psycopg.connect(dsn, autocommit=True) as first, psycopg.connect(dsn, autocommit=True) as second:
        for conn in (first, second):
            conn.execute("SET statement_timeout = '8s'")
        # Both connections are local to the disposable rebuild database.
        first.execute("CREATE SCHEMA fence_probe")
        first.execute("""
            CREATE TABLE fence_probe.operation (
                id integer PRIMARY KEY,
                epoch integer NOT NULL,
                decision text CHECK (decision IN ('commit','abort'))
            )
        """)
        old = """UPDATE fence_probe.operation SET decision='commit'
                 WHERE id=1 AND epoch=1 AND decision IS NULL"""
        fence = """UPDATE fence_probe.operation SET epoch=2
                   WHERE id=1 AND epoch=1 AND decision IS NULL"""
        abort = """UPDATE fence_probe.operation SET decision='abort'
                   WHERE id=1 AND epoch=2 AND decision IS NULL"""
        with ThreadPoolExecutor(max_workers=1) as pool:
            for leader, follower, expected in [(fence,old,'abort'),(old,fence,'commit')]:
                first.execute("INSERT INTO fence_probe.operation VALUES (1,1,NULL) "
                              "ON CONFLICT (id) DO UPDATE SET epoch=1,decision=NULL")
                # The old executor has observed epoch 1 before either write.
                assert second.execute("SELECT epoch FROM fence_probe.operation").fetchone()==(1,)
                with first.transaction():
                    assert first.execute(leader).rowcount==1
                    pending = pool.submit(second.execute, follower)
                    deadline = monotonic()+4
                    while not first.execute(
                        "SELECT pg_backend_pid()=ANY(pg_blocking_pids(%s))",
                        (second.info.backend_pid,),
                    ).fetchone()[0]:
                        if monotonic() >= deadline:
                            raise RuntimeError("No evidence of real lock contention")
                        sleep(.01)
                assert pending.result().rowcount==0
                assert second.execute(abort).rowcount==int(expected=='abort')
                for replay in (old,abort):
                    assert first.execute(replay).rowcount==0
                result = first.execute("SELECT decision FROM fence_probe.operation").fetchone()
                assert result==(expected,)
                print("PG16 concurrent lock and replay verified:",expected,flush=True)
        # The test cluster is discarded on exit. Never run against a configured service.
