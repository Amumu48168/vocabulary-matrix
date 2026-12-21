import base64
import json
import os
from pathlib import Path
import subprocess
import sys
import threading

from fastapi import HTTPException

_slots=threading.BoundedSemaphore(2)


def run_pdf(data, mode):
    if not _slots.acquire(timeout=5):
        raise HTTPException(429)
    try:
        result=subprocess.run([sys.executable,"-I",str(Path(__file__).with_name("pdf_worker.py")),mode],
            input=data,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,timeout=30,
            env={k:os.environ[k] for k in ("SystemRoot","TEMP","TMP") if k in os.environ})
        if result.returncode or not result.stdout:
            raise HTTPException(422)
        return result.stdout
    except subprocess.TimeoutExpired:
        raise HTTPException(422) from None
    finally:
        _slots.release()


def parse(file):
    try:
        data=base64.b64decode(file,validate=True)
    except ValueError:
        raise HTTPException(422) from None
    pages=json.loads(run_pdf(data,"layout"))
    body="\f".join(p.pop("text") for p in pages)
    return data,body,pages
