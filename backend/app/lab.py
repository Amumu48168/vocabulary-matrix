"""Local integration routes. Only mounted by the disposable lab launcher."""
from hashlib import sha256
from pathlib import Path
import json
import os
import secrets
import unicodedata
from uuid import UUID
from typing import Literal

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from .schedule import grade, effective

COOKIE = "__Host-vm_lab"
hasher = PasswordHasher()


def digest(value):
    return sha256(value.encode()).hexdigest()


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Access(Input):
    alias: Literal["A","B"]
    password: SecretStr
    invite: SecretStr = SecretStr("")


class Command(Input):
    request: UUID
    action: Literal["word","book","link","unlink","start","reveal","know","unknown","skip","end","takeover"]
    term: str = Field(default="",max_length=255)
    pos: str = Field(default='',max_length=80)
    meaning: str = Field(default="",max_length=4096)
    name: str = Field(default="",max_length=80)
    word: UUID | None = None
    book: UUID | None = None
    study: UUID | None = None
    version: int | None = None
    mode: Literal["new","due","free"] = "free"
    quantity: int = Field(default=20,ge=1,le=50000)


def require(ok, code=422):
    if not ok:
        raise HTTPException(code)


def one(db, statement, **params):
    return db.execute(text(statement),params).mappings().first()


def authorize(db, req):
    token = req.cookies.get(COOKIE,"")
    user = one(db, """SELECT a.id, a.alias, s.context FROM lab.session s JOIN lab.actor a ON a.id=s.actor
                    WHERE digest=:key AND NOT revoked AND expires>clock_timestamp() FOR UPDATE OF a,s""",key=digest(token))
    require(user,401)
    csrf = digest("csrf/"+token)
    if req.method=="POST":
        require(req.headers.get("X-VM-Context")==str(user.context)
                and req.headers.get("X-CSRF-Token")==csrf,403)
    db.execute(text("SELECT set_config('vm.actor',:id,true)"),{"id":str(user.id)})
    return user,csrf


def execute(db, user, cmd):
    actor = user.id
    if cmd.book:
        require(one(db,"SELECT id FROM lab.book WHERE id=:id",id=cmd.book),404)
    if cmd.action=="book":
        require(cmd.name.strip())
        return dict(id=str(one(db,"INSERT INTO lab.book(actor,name) VALUES(:a,:n) RETURNING id",
                               a=actor,n=cmd.name.strip()).id))
    if cmd.action in ("word","link","unlink"):
        if cmd.action=="word":
            term=" ".join(unicodedata.normalize("NFC",cmd.term).split())
            require(term and cmd.meaning.strip())
            wid=one(db,"""INSERT INTO lab.word(actor,term,normalized,meaning,pos)
                    VALUES(:a,:t,:n,:m,:p) RETURNING id""",a=actor,t=term,n=term.casefold(),p=cmd.pos.strip(),m=cmd.meaning.strip()).id
        else:
            require(cmd.book and one(db,"SELECT id FROM lab.word WHERE id=:id",id=cmd.word),404)
            wid=cmd.word
        if cmd.book:
            query=("DELETE FROM lab.membership WHERE actor=:a AND book=:b AND word=:w"
                   if cmd.action=="unlink" else "INSERT INTO lab.membership VALUES(:a,:b,:w)")
            require(db.execute(text(query),dict(a=actor,b=cmd.book,w=wid)).rowcount==1,404)
        return dict(id=str(wid))

    active=one(db,"SELECT * FROM lab.study WHERE NOT finished FOR UPDATE")
    if cmd.action=="start":
        require(not active,409)
        ids=db.scalars(text("""SELECT id FROM lab.word w
            WHERE (CAST(:book AS uuid) IS NULL OR EXISTS
            (SELECT 1 FROM lab.membership WHERE book=:book AND word=w.id))
            AND (:mode='free' OR (:mode='new' AND attempts=0)
              OR (:mode='due' AND due<=now() AND NOT mastered))
            ORDER BY CASE WHEN :mode='due' THEN due END, random() LIMIT :q"""),
            dict(book=cmd.book,mode=cmd.mode,q=cmd.quantity)).all()
        require(ids,409)
        state=dict(queue=list(map(str,ids)),retry=[],review=False,revealed=False,
                   done=0,total=len(ids),skipped=0,mode=cmd.mode)
        row=one(db,"INSERT INTO lab.study(actor,owner,state) VALUES(:a,:o,CAST(:s AS jsonb)) RETURNING id",
                a=actor,o=user.context,s=json.dumps(state))
        return dict(id=str(row.id))
    require(active and active.id==cmd.study and active.version==cmd.version,409)
    if cmd.action=="takeover":
        db.execute(text("UPDATE lab.study SET owner=:o,version=version+1 WHERE id=:id"),
                   dict(o=user.context,id=active.id))
        return {}
    require(active.owner==user.context,403)
    state=active.state
    require(str(cmd.word)==state["queue"][0],409)
    if cmd.action=="reveal":
        state["revealed"]=True
    elif cmd.action!="end":
        if cmd.action=="skip":
            if state["review"]:
                state["skipped"]+=1
            else:
                state["retry"].append(str(cmd.word))
        else:
            require(state["revealed"],409)
            word=one(db,"SELECT * FROM lab.word WHERE id=:w FOR UPDATE",w=cmd.word)
            values=grade(word,db.scalar(text("SELECT now()")),cmd.action=="know")
            db.execute(text("""UPDATE lab.word SET score=:score,stage=:stage,streak=:streak,
                due=:due,mastered=:mastered,attempts=attempts+1 WHERE id=:w"""),dict(values,w=cmd.word))
            db.execute(text("""INSERT INTO lab.event(actor,study,word,request,result,before_score,after_score)
                VALUES(:a,:s,:w,:r,:result,:before,:score)"""),
                dict(values,a=actor,s=cmd.study,w=cmd.word,r=cmd.request,result=cmd.action))
            state["done"]+=1
        state["queue"].pop(0)
        state["revealed"]=False
        if not state["queue"] and state["retry"]:
            state.update(queue=state["retry"],retry=[],review=True)
    finished=cmd.action=="end" or not state["queue"]
    db.execute(text("UPDATE lab.study SET state=CAST(:s AS jsonb),version=version+1,finished=:f WHERE id=:id"),
               dict(s=json.dumps(state),f=finished,id=active.id))
    return dict(finished=finished,done=state["done"],skipped=state["skipped"])


def mount(app,engine):
    origin="http://127.0.0.1:"+str(int(os.environ["VM_LAB_PORT"]))
    web=Path(__file__).resolve().parents[1]/"lab-dist"

    @app.middleware("http")
    async def guard(req, call_next):
        if req.headers.get("host")!=origin.split("//")[1] or (
            req.method=="POST" and (req.headers.get("origin")!=origin or
            req.headers.get("content-type","").split(";")[0]!="application/json")):
            return Response(status_code=403)
        resp=await call_next(req)
        resp.headers.update({"Cache-Control":"no-store","Referrer-Policy":"no-referrer",
            "Content-Security-Policy":"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"})
        return resp

    @app.exception_handler(RequestValidationError)
    async def invalid(req,exc):
        return JSONResponse({"detail":"invalid input"},status_code=422)

    @app.post("/lab/access")
    def access(body: Access, response: Response, request: Request):
        password=body.password.get_secret_value()
        require(15<=len(password)<=128)
        with engine.begin() as db:
            row=one(db,"SELECT *,locked_until>now() AS locked FROM lab.actor WHERE alias=:n FOR UPDATE",n=body.alias)
            require(row and not row.locked,429)
            if row.invite_hash:
                valid=secrets.compare_digest(digest(body.invite.get_secret_value()),row.invite_hash)
                if valid:
                    db.execute(text("UPDATE lab.actor SET invite_hash=NULL,pass_hash=:h WHERE id=:id"),
                               dict(h=hasher.hash(password),id=row.id))
            else:
                try:
                    valid=hasher.verify(row.pass_hash,password) and not body.invite.get_secret_value()
                except VerifyMismatchError:
                    valid=False
            if not valid:
                db.execute(text("""UPDATE lab.actor SET failures=failures+1,
                    locked_until=CASE WHEN failures>=4 THEN now()+interval '1 minute' END WHERE id=:id"""),dict(id=row.id))
                return JSONResponse({"detail":"access denied"},status_code=401)
            db.execute(text("UPDATE lab.actor SET failures=0,locked_until=NULL WHERE id=:id"),dict(id=row.id))
            db.execute(text("UPDATE lab.session SET revoked=true WHERE digest=:d"),dict(d=digest(request.cookies.get(COOKIE,""))))
            token=secrets.token_urlsafe(32)
            db.execute(text("INSERT INTO lab.session(digest,actor,expires) VALUES(:d,:a,now()+interval '8 hours')"),
                       dict(d=digest(token),a=row.id))
        response.set_cookie(COOKIE,token,httponly=True,secure=True,samesite="strict",path="/")
        return {"ok":True}

    @app.post("/lab/logout")
    def logout(request:Request,response:Response):
        with engine.begin() as db:
            user,_=authorize(db,request)
            db.execute(text("UPDATE lab.session SET revoked=true WHERE context=:c"),dict(c=user.context))
        response.delete_cookie(COOKIE,path="/",secure=True,httponly=True,samesite="strict")
        return {"ok":True}

    @app.get("/lab/state")
    def state(request:Request):
        with engine.begin() as db:
            user,csrf=authorize(db,request)
            now=db.scalar(text("SELECT now()"))
            words=[dict(w,score=effective(w,now)) for w in db.execute(text("""
                SELECT w.*,ARRAY(SELECT book FROM lab.membership WHERE word=w.id) AS books
                FROM lab.word w ORDER BY created DESC""")).mappings()]
            books=[dict(b) for b in db.execute(text("SELECT id,name FROM lab.book ORDER BY name")).mappings()]
            active=one(db,"SELECT * FROM lab.study WHERE NOT finished")
            card=None
            if active:
                st=active.state
                card=dict(st,id=active.id,version=active.version,owner=active.owner==user.context,word=st["queue"][0])
                del card["queue"],card["retry"]
            return dict(alias=user.alias,context=user.context,csrf=csrf,words=words,books=books,card=card,
                        events=db.scalar(text("SELECT count(*) FROM lab.event")))

    @app.post("/lab/command")
    def command(body:Command,request:Request):
        signature=digest(body.model_dump_json())
        try:
            with engine.begin() as db:
                user,_=authorize(db,request)
                old=one(db,"SELECT * FROM lab.receipt WHERE request=:r",r=body.request)
                if old:
                    require(old.digest==signature,409)
                    return old.result
                result=execute(db,user,body)
                db.execute(text("INSERT INTO lab.receipt VALUES(:a,:r,:h,CAST(:v AS jsonb))"),
                           dict(a=user.id,r=body.request,h=signature,v=json.dumps(result)))
                return result
        except IntegrityError:
            raise HTTPException(409) from None

    if web.is_dir():
        app.mount("/assets",StaticFiles(directory=web/"assets"),name="assets")

        @app.get("/")
        def index():
            return FileResponse(web/"index.html")
