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

from . import documents, entries
from .schedule import grade, effective

A514 = os.getenv("VM_A514") == "1"
COOKIE = "__Host-vm_a514" if A514 else "__Host-vm_lab"
if os.getenv("VM_PERSISTENT")=="1":
    COOKIE="__Host-vm_personal_"+os.environ["VM_LAB_PORT"]
hasher = PasswordHasher()


def digest(value):
    return sha256(value.encode()).hexdigest()


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Access(Input):
    alias: Literal["A","B"]
    password: SecretStr
    invite: SecretStr = SecretStr("")


class Definition(Input):
    text: str = Field(min_length=1,max_length=4096)
    pos: str = Field(default="",max_length=80)


class Command(documents.ReadingFields):
    entry: entries.Entry | None = None
    empty_confirmed: bool = False
    definitions: list[Definition] = Field(default_factory=list,max_length=100)
    phrase: str = Field(default="",max_length=4096)
    example: str = Field(default="",max_length=4096)
    note: str = Field(default="",max_length=4096)
    description: str = Field(default="",max_length=2048)
    icon: Literal["Collection","Notebook","Reading","Document","FolderOpened"] = "Collection"
    color: str = Field(default="#DBEAFE",pattern=r"^#[0-9a-fA-F]{6}$")
    goal: int = Field(default=20,ge=1,le=999)
    enabled: bool = True
    request: UUID
    action: Literal["entry","importText","read","position","favorite","renameDoc","docNote","bookmark","renameBookmark","removeBookmark","manual","review","prefs","editBook","visit","word","book","link","unlink","start","reveal","know","unknown","skip","end","takeover"]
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
    if cmd.action=="entry":
        return entries.change(db,cmd)
    if cmd.action in ("importText","read","position","favorite","renameDoc","docNote","bookmark","renameBookmark","removeBookmark","manual","review"):
        def create_word(term,meaning,pos,empty):
            return execute(db,user,Command(request=cmd.request,action="word",term=term,
                                           meaning=meaning,pos=pos,empty_confirmed=empty))
        return documents.act(db,actor,cmd,one,create_word)
    if cmd.action=="prefs":
        prefs=dict(dailyGoal=cmd.goal,dailyGoalEnabled=cmd.enabled,defaultQuantity=cmd.quantity)
        db.execute(text("UPDATE lab.actor SET preferences=CAST(:p AS jsonb) WHERE id=:a"),
                   dict(a=actor,p=json.dumps(prefs)))
        return {}
    if cmd.action=="visit":
        require(cmd.book)
        db.execute(text("UPDATE lab.book SET visited=now() WHERE id=:id"),dict(id=cmd.book))
        return {}
    if cmd.action in ("book","editBook"):
        require(cmd.name.strip() and (cmd.action=="book" or cmd.book))
        sql=("INSERT INTO lab.book(actor,name,description,color,icon) VALUES(:a,:n,:d,:c,:i)"
             if cmd.action=="book" else
             "UPDATE lab.book SET name=:n,description=:d,color=:c,icon=:i,updated=now() WHERE id=:b")
        return dict(id=str(one(db,sql+" RETURNING id",a=actor,n=cmd.name.strip(),d=cmd.description,
                               c=cmd.color,i=cmd.icon,b=cmd.book).id))
    if cmd.action in ("word","link","unlink"):
        if cmd.action=="word":
            term=" ".join(unicodedata.normalize("NFC",cmd.term).split())
            defs=cmd.definitions
            if not defs and cmd.meaning:
                defs=[Definition(text=cmd.meaning,pos=cmd.pos)]
            require(term and (defs or cmd.empty_confirmed) and all(d.text.strip() for d in defs))
            details=dict(definitions=[dict(text=d.text.strip(),pos=d.pos.strip()) for d in defs],
                         note=cmd.note.strip(),phrase=cmd.phrase.strip(),example=cmd.example.strip())
            wid=one(db,"""INSERT INTO lab.word(actor,term,normalized,meaning,pos,details,empty_confirmed)
                    VALUES(:a,:t,:n,:m,:p,CAST(:d AS jsonb),:empty) RETURNING id""",
                    a=actor,t=term,n=term.casefold(),p=defs[0].pos.strip() if defs else "",
                    m=defs[0].text.strip() if defs else "",empty=not defs,d=json.dumps(details)).id
        else:
            require(cmd.book and one(db,"SELECT id FROM lab.word WHERE id=:id",id=cmd.word),404)
            wid=cmd.word
        if cmd.book:
            query=("DELETE FROM lab.membership WHERE actor=:a AND book=:b AND word=:w"
                   if cmd.action=="unlink" else "INSERT INTO lab.membership(actor,book,word) VALUES(:a,:b,:w)")
            require(db.execute(text(query),dict(a=actor,b=cmd.book,w=wid)).rowcount==1,404)
        return dict(id=str(wid))

    active=one(db,"SELECT * FROM lab.study WHERE NOT finished FOR UPDATE")
    if cmd.action=="start":
        require(not active,409)
        rows=db.execute(text("""SELECT w.id,w.term,ARRAY(SELECT b.name FROM lab.membership m JOIN lab.book b
            ON b.id=m.book WHERE m.word=w.id ORDER BY b.name) AS names FROM lab.word w
            WHERE NOT w.empty_confirmed AND (CAST(:book AS uuid) IS NULL OR EXISTS
            (SELECT 1 FROM lab.membership WHERE book=:book AND word=w.id))
            AND (:mode='free' OR (:mode='new' AND attempts=0)
              OR (:mode='due' AND due<=now() AND NOT mastered))
            ORDER BY CASE WHEN :mode='due' THEN due END, random() LIMIT :q"""),
            dict(book=cmd.book,mode=cmd.mode,q=cmd.quantity)).all()
        ids=[str(r.id) for r in rows]
        require(ids,409)
        state=dict(queue=ids,original=[dict(wordId=str(r.id),termSnapshot=r.term,
                   notebookNamesSnapshot=r.names) for r in rows],book=str(cmd.book) if cmd.book else None,
                   bookName=one(db,"SELECT name FROM lab.book WHERE id=:id",id=cmd.book).name if cmd.book else None,
                   started=db.scalar(text("SELECT now()")).isoformat(),requested=cmd.quantity,
                   skippedIds=[],still=[],retry=[],review=False,revealed=False,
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
                state["still"].append(str(cmd.word))
            else:
                state["skippedIds"].append(str(cmd.word))
                state["retry"].append(str(cmd.word))
        else:
            require(state["revealed"],409)
            word=one(db,"SELECT * FROM lab.word WHERE id=:w FOR UPDATE",w=cmd.word)
            values=grade(word,db.scalar(text("SELECT now()")),cmd.action=="know")
            db.execute(text("""UPDATE lab.word SET score=:score,stage=:stage,streak=:streak,
                due=:due,mastered=:mastered,attempts=attempts+1 WHERE id=:w"""),dict(values,w=cmd.word))
            snap=dict(stageBefore=word.stage,stageAfter=values["stage"],masteredBefore=word.mastered,
                      masteredAfter=values["mastered"],feedbackCount=word.attempts+1,
                      dueAtAfter=values["due"].isoformat() if values["due"] else None,
                      day=db.scalar(text("SELECT (now() AT TIME ZONE 'Asia/Shanghai')::date")).isoformat())
            db.execute(text("""INSERT INTO lab.event(actor,study,word,request,result,before_score,after_score,snapshot)
                VALUES(:a,:s,:w,:r,:result,:before,:score,CAST(:snap AS jsonb))"""),
                dict(values,snap=json.dumps(snap),a=actor,s=cmd.study,w=cmd.word,r=cmd.request,result=cmd.action))
            state["done"]+=1
        state["queue"].pop(0)
        state["revealed"]=False
        if not state["queue"] and state["retry"]:
            state.update(queue=state["retry"],retry=[],review=True)
    finished=cmd.action=="end" or not state["queue"]
    if finished:
        state["ended"]=db.scalar(text("SELECT now()")).isoformat()
        state["early"]=cmd.action=="end"
    db.execute(text("UPDATE lab.study SET state=CAST(:s AS jsonb),version=version+1,finished=:f WHERE id=:id"),
               dict(s=json.dumps(state),f=finished,id=active.id))
    return dict(finished=finished,done=state["done"],skipped=state["skipped"])


def mount(app,engine):
    origin="http://127.0.0.1:"+str(int(os.environ["VM_LAB_PORT"]))
    web=Path(__file__).resolve().parents[1]/("a514-dist" if A514 else "lab-dist")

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

    @app.get("/lab/session")
    def session(request: Request):
        with engine.begin() as db:
            user,_=authorize(db, request)
            return {"context":user.context}

    @app.get("/lab/original/{document}")
    def download(document:UUID,request:Request):
        with engine.begin() as db:
            user,_=authorize(db,request)
            require(request.headers.get("X-VM-Context")==str(user.context),403)
            row=one(db,"SELECT original FROM lab.document WHERE id=:d",d=document)
            require(row,404)
            return Response(bytes(row.original),media_type="application/octet-stream",
                            headers={"Content-Disposition":"attachment","X-Content-Type-Options":"nosniff"})

    @app.post("/lab/pdf")
    def preview(body:documents.ReadingFields,request:Request):
        with engine.begin() as db:
            authorize(db,request)
        _,content,_=documents.pdf.parse(body.file)
        return {"body":content}

    @app.get("/lab/page/{document}/{index}")
    def page(document:UUID,index:int,request:Request):
        with engine.begin() as db:
            user,_=authorize(db,request)
            row=one(db,"""SELECT original FROM lab.document WHERE id=:d AND kind='pdf'
                    AND :i BETWEEN 0 AND jsonb_array_length(layout)-1""",d=document,i=index)
            require(row,404)
        png=documents.pdf.run_pdf(bytes(row.original),str(index))
        with engine.begin() as db:
            current,_=authorize(db,request)
            require(current.context==user.context,403)
        return Response(png,media_type="image/png",headers={"X-Content-Type-Options":"nosniff"})

    @app.get("/lab/text/{document}")
    def read_text(document:UUID,request:Request):
        with engine.begin() as db:
            user,_=authorize(db,request)
            row=one(db,"SELECT id,body,note,layout FROM lab.document WHERE id=:d",d=document)
            require(row,404)
            return dict(row,context=user.context)

    @app.get("/lab/state")
    def state(request:Request):
        with engine.begin() as db:
            user,csrf=authorize(db,request)
            now=db.scalar(text("SELECT now()"))
            words=[dict(w,score=effective(w,now)) for w in db.execute(text("""
                SELECT w.*,ARRAY(SELECT book FROM lab.membership WHERE word=w.id) AS books
                FROM lab.word w ORDER BY created DESC""")).mappings()]
            books=[dict(b) for b in db.execute(text("SELECT id,name,description,color,icon,created,updated,visited FROM lab.book ORDER BY name,created,id")).mappings()]
            active=one(db,"SELECT * FROM lab.study WHERE NOT finished")
            card=None
            if active:
                st=active.state
                card=dict(st,id=active.id,version=active.version,owner=active.owner==user.context,word=st["queue"][0])
                del card["queue"],card["retry"]
            extra={}
            if A514 or os.getenv("VM_TEST_LAB"):
                def records(sql):
                    return [dict(r) for r in db.execute(text(sql)).mappings()]
                extra=dict(**documents.snapshot(records),studies=records("SELECT id,state,finished FROM lab.study ORDER BY state->>'started' DESC"),
                           links=records("SELECT word,book,added FROM lab.membership ORDER BY added"),
                           feedback=records("SELECT * FROM lab.event ORDER BY created"),
                           preferences=one(db,"SELECT preferences FROM lab.actor WHERE id=:id",id=user.id).preferences)
            return dict(**extra,alias=user.alias,context=user.context,csrf=csrf,words=words,books=books,card=card,
                        events=db.scalar(text("SELECT count(*) FROM lab.event")))

    @app.post("/lab/command")
    def command(body:Command,request:Request):
        signature=digest(body.model_dump_json(exclude={k for k in ("page","bookmark") if getattr(body,k) is None}))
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

        if A514:
            app.add_api_route("/v1/{path:path}",index,methods=["GET"],include_in_schema=False)
