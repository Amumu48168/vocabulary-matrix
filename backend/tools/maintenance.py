"""Stopped Windows PG16 only. Restore to quarantine, never to a serving profile."""
import argparse
from datetime import datetime, timezone
from hashlib import file_digest
import json
import os
from pathlib import Path
import re
import shutil
import sys
from uuid import uuid4

import psycopg
from psycopg import sql

from local_pg import clean_env, free_port, run
from personal import exclusive, protect


def require(ok):
    if not ok:
        raise RuntimeError("Maintenance precondition or integrity check failed")


def inventory(root):
    require(not root.is_symlink() and not root.is_junction())
    data=root/"data"
    vault=root/"connections.dpapi"
    require(not vault.is_symlink() and vault.is_file())
    require(not data.is_symlink() and not data.is_junction() and data.is_dir())
    require(not (data/"postmaster.pid").exists())
    result={}
    def record(path):
        key=path.relative_to(root).as_posix()
        require(not path.is_symlink() and not path.is_junction())
        if path.is_dir():
            result[key]=None
        else:
            require(path.is_file() and path.stat().st_nlink==1)
            with path.open("rb") as stream:
                result[key]=[path.stat().st_size,file_digest(stream,"sha256").hexdigest()]
    record(vault)
    record(data)
    def fail(exc):
        raise exc
    for parent,dirs,files in data.walk(on_error=fail):
        for name in dirs+files:
            record(parent/name)
    require((data/"PG_VERSION").read_text().strip()=="16" and not any((data/"pg_tblspc").iterdir()))
    return result


def clone(src,dst,expected):
    require(inventory(src)==expected)
    dst.mkdir(exist_ok=False)
    shutil.copytree(src/"data",dst/"data")
    shutil.copyfile(src/"connections.dpapi",dst/"connections.dpapi")
    require(inventory(dst)==expected and inventory(src)==expected)


def maintain(root,profile,bin,restore):
    meta=json.loads(protect((root/"connections.dpapi").read_bytes(),True))
    require(meta["profile"]==profile)
    port=free_port()
    ctl=(bin/"pg_ctl","-D",root/"data","-w")
    run(*ctl,"-l",root/"maintenance.log","-o",
        f"-h 127.0.0.1 -p {port} -c timezone=UTC -c log_statement=none -c log_min_error_statement=panic",
        "start",env=clean_env())
    try:
        for name in ("vm_rebuild","vm_first"):
            with psycopg.connect(dbname=name,host="127.0.0.1",port=port,user="vm_bootstrap",
                                 password=meta["admin"],autocommit=True) as db:
                require(db.execute("SHOW data_checksums").fetchone()==("on",))
                def version():
                    return db.execute("SELECT version_num FROM alembic_version").fetchone()[0]
                def counts():
                    return {t:db.execute(sql.SQL("SELECT count(*) FROM lab.{}").format(sql.Identifier(t))).fetchone()[0]
                            for t in ("actor","book","word","membership","study","event","document","candidate","source","receipt")}
                old=version()
                require(old in ("0004_documents","0005_pdf","0006_bookmarks"))
                before=counts()
                url=f"postgresql+psycopg://migrator:{meta['accounts']['migrator']}@127.0.0.1:{port}/{name}"
                for cmd in (("upgrade","head"),("check",)):
                    run(sys.executable,"-m","alembic",*cmd,env=dict(clean_env(),VM_MIGRATION_URL=url))
                require(version()=="0006_bookmarks" and counts()==before)
                if name=="vm_first":
                    db.execute("GRANT UPDATE(page_index,bookmarks) ON lab.document TO lab_api")
                    if restore:
                        db.execute("UPDATE lab.session SET revoked=true")
                        db.execute("REVOKE CONNECT ON DATABASE vm_first FROM lab_api")
                    require(db.execute("""SELECT count(*) FROM lab.document
                        WHERE identity <> 'sha256:'||encode(sha256(original),'hex')""").fetchone()==(0,))
                print(name,old,"->",version(),"counts preserved, checksums on")
    finally:
        run(*ctl,"-m","fast","stop",env=clean_env())


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("action",choices=["backup","migrate","restore"])
    parser.add_argument("--bin",required=True,type=Path)
    parser.add_argument("--profile",choices=["personal","review","verify"],required=True)
    parser.add_argument("--snapshot")
    args=parser.parse_args()
    root=Path(os.environ["LOCALAPPDATA"])/"VocabularyMatrix"/("pg16-"+args.profile)
    bin=args.bin.resolve()
    require(b"PostgreSQL) 16." in run(bin/"postgres","--version",capture_output=True).stdout)
    with exclusive(root):
        backups=root/"backups"
        backups.mkdir(exist_ok=True)
        require(not backups.is_symlink() and not backups.is_junction())
        require(not (root/"data/postmaster.pid").exists())
        if args.action=="restore":
            require(re.fullmatch(r"\d{8}T\d{6}Z-[0-9a-f]{32}",args.snapshot or ""))
            src=backups/args.snapshot
            require(not src.is_symlink() and not src.is_junction())
            manifest=json.loads(protect((src/"manifest.dpapi").read_bytes(),True))
            require(manifest["profile"]==args.profile and manifest["id"]==args.snapshot)
            dst=root/("quarantine-"+uuid4().hex)
            clone(src,dst,manifest["files"])
            maintain(dst,args.profile,bin,True)
            print("Verified offline recovery, no application access:",dst.name)
        else:
            require(not args.snapshot)
            key=datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ-")+uuid4().hex
            dst=backups/key
            files=inventory(root)
            clone(root,dst,files)
            with (dst/"manifest.dpapi").open("xb") as stream:
                stream.write(protect(json.dumps(dict(id=key,profile=args.profile,files=files)).encode()))
                stream.flush()
                os.fsync(stream.fileno())
            print("Backup verified:",key,flush=True)
            if args.action=="migrate":
                maintain(root,args.profile,bin,False)


if __name__=="__main__":
    main()
