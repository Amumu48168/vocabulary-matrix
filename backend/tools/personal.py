"""Windows single-user integration cluster. Never reuse a temporary or external database."""
import argparse
from contextlib import contextmanager
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile

from local_pg import clean_env, configure, free_port, run, serve


def protect(value, decrypt=False):
    # Windows DPAPI CurrentUser. The protected text is passed on stdin, never argv.
    mode = "Unprotect" if decrypt else "Protect"
    script = f"""
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Security
$inputBytes=[Console]::OpenStandardInput()
$stream=New-Object System.IO.MemoryStream
$inputBytes.CopyTo($stream)
$out=[Security.Cryptography.ProtectedData]::{mode}($stream.ToArray(),$null,'CurrentUser')
[Console]::OpenStandardOutput().Write($out,0,$out.Length)
"""
    shell = Path(os.environ["SystemRoot"])/"System32/WindowsPowerShell/v1.0/powershell.exe"
    return run(shell,"-NoProfile","-NonInteractive","-Command",script,
               input=value,stdout=subprocess.PIPE,env=clean_env()).stdout


@contextmanager
def exclusive(root):
    import msvcrt
    with (root/"instance.lock").open("a+b") as lock:
        lock.seek(0)
        msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
        yield


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--bin",type=Path,required=True)
    parser.add_argument("--port",type=int,default=15892)
    parser.add_argument("--profile",choices=("personal","verify","review"),default="personal")
    parser.add_argument("--init",action="store_true")
    parser.add_argument("--stop-file",type=Path)
    args=parser.parse_args()
    if os.name!="nt" or not 1024<=args.port<=65535:
        parser.error("Requires Windows and an unprivileged loopback port")
    if args.stop_file and args.stop_file.exists():
        parser.error("Choose an unused stop file")
    root=Path(os.environ["LOCALAPPDATA"])/"VocabularyMatrix"/("pg16-"+args.profile)
    data=root/"data"
    vault=root/"connections.dpapi"
    bin=args.bin.resolve()
    env=clean_env()
    if b"PostgreSQL) 16." not in run(bin/"postgres","--version",env=env,capture_output=True).stdout:
        raise RuntimeError("PostgreSQL 16 required")
    if args.init:
        root.mkdir(parents=True,exist_ok=False)
        # Only the launching Windows identity can traverse this directory.
        sid=run("whoami","/user","/fo","csv","/nh",capture_output=True).stdout.split(b',')[-1].strip().strip(b'"').decode()
        run("icacls",root,"/inheritance:r","/grant:r",f"*{sid}:(OI)(CI)F",capture_output=True)
        if protect(protect(b"check"),True)!=b"check":
            raise RuntimeError("DPAPI check failed")
        password=secrets.token_hex(32)
        with tempfile.NamedTemporaryFile(dir=root,delete_on_close=False) as pw:
            pw.write(password.encode()+b"\n")
            pw.close()
            run(bin/"initdb","-D",data,"-U","vm_bootstrap","--encoding=UTF8","--locale=C",
                "--auth=scram-sha-256","--data-checksums","--pwfile="+pw.name,env=env)
    else:
        meta=json.loads(protect(vault.read_bytes(),True))
        if meta["port"]!=args.port or meta["profile"]!=args.profile:
            raise RuntimeError("Wrong instance or port")
    with exclusive(root):
        launch(root,data,vault,bin,env,args,password if args.init else None,None if args.init else meta)


def launch(root,data,vault,bin,env,args,password,meta):
    ctl=(bin/"pg_ctl","-D",data,"-w")
    port=free_port()
    run(*ctl,"-l",root/"server.log","-o",
        f"-h 127.0.0.1 -p {port} -c timezone=UTC -c log_statement=none -c log_min_error_statement=panic",
        "start",env=env)
    try:
        if args.init:
            accounts={name:secrets.token_hex(24) for name in ("migrator","reader","worker","lab_api")}
            tickets={k:secrets.token_urlsafe(32) for k in "AB"}
            meta=dict(accounts=accounts,admin=password,port=args.port,profile=args.profile)
            with vault.open("xb") as out:
                out.write(protect(json.dumps(meta).encode()))
            configure(port,password,tickets,accounts)
            for alias,value in tickets.items():
                link=f"http://127.0.0.1:{args.port}/#{alias}.{value}"
                with (root/(alias+".html")).open("x",encoding="utf8") as out:
                    out.write(f'<meta name="referrer" content="no-referrer"><a href="{link}">Open local {alias}</a>')
        def url(role):
            return f"postgresql+psycopg://{role}:{meta['accounts'][role]}@127.0.0.1:{port}/vm_first"
        serve(url("lab_api"),url("worker"),args.port,args.stop_file,True,True,persistent=True)
    finally:
        run(*ctl,"-m","fast","stop",env=env)


if __name__=="__main__":
    main()
