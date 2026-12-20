import signal
from threading import Event

from sqlalchemy import func
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .db import Heartbeat, engine_for, verify


def heartbeat(engine):
    statement = insert(Heartbeat).values(name="default", seen_at=func.now())
    with Session(engine) as session, session.begin():
        session.execute(statement.on_conflict_do_update(
            index_elements=[Heartbeat.name], set_={"seen_at": func.now()}))


def main():
    stop = Event()
    for sig in (signal.SIGINT, signal.SIGTERM):
        signal.signal(sig, lambda *_: stop.set())
    engine = engine_for()
    try:
        verify(engine, writer=True)
        while not stop.is_set():
            heartbeat(engine)
            stop.wait(3)
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
