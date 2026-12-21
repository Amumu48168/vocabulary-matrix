"""Create an isolated PostgreSQL cluster, never operate on an existing cluster."""
import argparse
import os
from pathlib import Path
import secrets
import socket
import subprocess as sp
import sys
import tempfile
import time

import psycopg
from psycopg import sql

ROOT = Path(__file__).resolve().parents[1]


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def run(*args, **kw):
    return sp.run(args, check=True, cwd=ROOT, **kw)


def clean_env():
    return {k: v for k, v in os.environ.items() if not k.startswith(("PG", "VM_"))}


def configure(port, password, tickets=None, accounts=None):
    def connect(db):
        return psycopg.connect(dbname=db, host="127.0.0.1", port=port,
                               user="vm_bootstrap", password=password, autocommit=True)

    accounts = accounts or {name: secrets.token_hex(24) for name in ("migrator", "reader", "worker", "lab_api")}
    with connect("postgres") as admin:
        print("Database", admin.execute("SHOW server_version").fetchone()[0], flush=True)
        for name, secret in accounts.items():
            admin.execute(sql.SQL("CREATE ROLE {} LOGIN PASSWORD {}").format(
                sql.Identifier(name), sql.Literal(secret)))
        for db in ("vm_first", "vm_rebuild"):
            admin.execute(sql.SQL("CREATE DATABASE {} OWNER migrator").format(sql.Identifier(db)))
            admin.execute(sql.SQL("REVOKE ALL ON DATABASE {} FROM PUBLIC").format(sql.Identifier(db)))
            admin.execute(sql.SQL("GRANT CONNECT ON DATABASE {} TO reader, worker").format(sql.Identifier(db)))

    def url(user, db="vm_first"):
        return f"postgresql+psycopg://{user}:{accounts[user]}@127.0.0.1:{port}/{db}"

    schemas = []
    for db in ("vm_first", "vm_rebuild"):
        env = dict(clean_env(), VM_MIGRATION_URL=url("migrator", db))
        for command in (("upgrade","head"), ("upgrade","head"), ("check",)):
            run(sys.executable, "-m", "alembic", *command, env=env)
        with connect(db) as admin:
            admin.execute("GRANT SELECT ON alembic_version,worker_heartbeat TO reader, worker")
            admin.execute("GRANT INSERT, UPDATE ON worker_heartbeat TO worker")
            if tickets and db == "vm_first":
                from hashlib import sha256
                admin.execute("GRANT CONNECT ON DATABASE vm_first TO lab_api")
                admin.execute("GRANT SELECT ON alembic_version,worker_heartbeat TO lab_api")
                admin.execute("GRANT USAGE ON SCHEMA lab TO lab_api")
                admin.execute("GRANT SELECT ON ALL TABLES IN SCHEMA lab TO lab_api")
                admin.execute("GRANT UPDATE ON lab.book,lab.actor,lab.session,lab.word,lab.study TO lab_api")
                admin.execute("GRANT INSERT ON lab.session,lab.word,lab.book,lab.membership,lab.study,lab.receipt,lab.event TO lab_api")
                admin.execute("GRANT DELETE ON lab.membership TO lab_api")
                admin.execute("GRANT INSERT ON lab.document,lab.candidate,lab.source TO lab_api")
                admin.execute("GRANT UPDATE(name,last_read,scroll_top,page_index,bookmarks,favorite,note,noted) ON lab.document TO lab_api")
                admin.execute("GRANT UPDATE(term,lemma,pos,meaning,status,updated,version,positions) ON lab.candidate TO lab_api")
                for alias,ticket in tickets.items():
                    admin.execute("INSERT INTO lab.actor(alias,invite_hash) VALUES(%s,%s)",
                                  (alias,sha256(ticket.encode()).hexdigest()))
            schemas.append(admin.execute("""
                SELECT table_schema,table_name,column_name,data_type,is_nullable,column_default,character_maximum_length
                FROM information_schema.columns WHERE table_schema IN ('public','lab')
                ORDER BY table_schema,table_name,ordinal_position
            """).fetchall())
    if not schemas[0] or schemas[0] != schemas[1]:
        raise RuntimeError("Schema rebuild mismatch")
    print("Two fresh databases: matching column metadata", flush=True)
    from fence_probe import probe
    probe(url("migrator","vm_rebuild").replace("postgresql+psycopg:", "postgresql:", 1))
    return url("reader"), url("worker"), url("lab_api")


def serve(api, worker, port, stop_file, lab=False, a514=False, persistent=False):
    children = []
    try:
        for url, args in [(worker, ["app.worker"]), (api, ["uvicorn", "app.main:create_app",
                           "--factory","--host","127.0.0.1","--port",str(port)])]:
            children.append(sp.Popen([sys.executable,"-m",*args], cwd=ROOT,
                                     env=dict(clean_env(), VM_DATABASE_URL=url, **({"VM_PERSISTENT":"1" if persistent else "0","VM_LAB_PORT":str(port),"VM_A514":"1" if a514 else "0"} if lab and url==api else {}))))
        while all(c.poll() is None for c in children):
            if stop_file and stop_file.is_file():
                return
            time.sleep(1)
        raise RuntimeError("Child process exited")
    except KeyboardInterrupt:
        pass
    finally:
        for child in children:
            if child.poll() is None:
                child.terminate()
            child.wait(timeout=10)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--bin", type=Path, required=True)
    parser.add_argument("--serve", action="store_true")
    parser.add_argument("--port", type=int, default=15876)
    parser.add_argument("--stop-file", type=Path, help="Stop the local lab when this file appears")
    parser.add_argument("--a514", action="store_true", help="Use the original UI with --lab")
    parser.add_argument("--lab", type=Path, help="Create local one-time invitations in a new directory")
    args = parser.parse_args()
    if args.stop_file and args.stop_file.exists():
        parser.error("Choose a new stop-file path")
    bindir = args.bin.resolve()
    env = clean_env()
    version = run(bindir/"postgres", "--version", capture_output=True, env=env).stdout
    if b"PostgreSQL) 16." not in version:
        raise RuntimeError("PostgreSQL 16 required")
    port = free_port()
    password = secrets.token_hex(32)
    with tempfile.TemporaryDirectory(prefix="vm_m4_") as tmp:
        data = Path(tmp)/"data"
        with tempfile.NamedTemporaryFile(dir=tmp, delete_on_close=False) as pw:
            pw.write(password.encode()+b"\n")
            pw.close()
            run(bindir/"initdb", "-D", data, "-U", "vm_bootstrap", "--encoding=UTF8",
                "--locale=C", "--auth=scram-sha-256", "--data-checksums",
                "--pwfile="+pw.name, env=env)
        ctl = (bindir/"pg_ctl", "-D", data, "-w")
        run(*ctl, "-l", Path(tmp)/"server.log", "-o",
            f"-h 127.0.0.1 -p {port} -c timezone=UTC", "start", env=env)
        try:
            tickets = {k:secrets.token_urlsafe(32) for k in "AB"} if args.lab or not args.serve else None
            api, worker, lab_api = configure(port,password,tickets)
            if args.lab:
                if not args.serve:
                    parser.error("--lab needs --serve")
                args.lab.mkdir(mode=0o700)
                for alias, value in tickets.items():
                    link = f"http://127.0.0.1:{args.port}/#{alias}.{value}"
                    (args.lab / (alias+".html")).write_text(
                        f'<meta name="referrer" content="no-referrer"><a href="{link}">Open local lab {alias}</a>',"utf8")
            if args.serve:
                serve(lab_api if args.lab else api,worker,args.port,args.stop_file,bool(args.lab),args.a514)
            else:
                run(sys.executable, "-m", "pytest", "-q", "tests",
                    env=dict(env,VM_TEST_API=api,VM_TEST_WORKER=worker,VM_TEST_LAB=lab_api,VM_TEST_A=tickets["A"],VM_TEST_B=tickets["B"]))
        finally:
            run(*ctl, "-m", "fast", "stop", env=env)


if __name__ == "__main__":
    main()
