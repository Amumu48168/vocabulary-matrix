"""Local text reading and review. Positions are Unicode code points on the server."""
import base64
from hashlib import sha256
import json
from typing import Literal
from uuid import UUID

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text


class RangeGroup(BaseModel):
    model_config = ConfigDict(extra="forbid")
    term: str = Field(min_length=1,max_length=255)
    lemma: str = Field(min_length=1,max_length=255)
    spans: list[tuple[int,int]] = Field(min_length=1)


class ReadingFields(BaseModel):
    model_config = ConfigDict(extra="forbid")
    doc: UUID | None = None
    candidate: UUID | None = None
    title: str = Field(default="",max_length=255)
    content: str = Field(default="",max_length=100000)
    file: str = Field(default="",max_length=6990508)
    independent: bool = False
    scroll: int = Field(default=0,ge=0,le=2147483647)
    hits: list[RangeGroup] = Field(default_factory=list)
    lemma: str = Field(default="",max_length=255)
    review: Literal["edit","ignore","restore","include","link"] = "edit"


def check(condition,code=422):
    if not condition:
        raise HTTPException(code)


def read_input(cmd):
    check(bool(cmd.content) != bool(cmd.file))
    if cmd.file:
        try:
            raw=base64.b64decode(cmd.file,validate=True)
            check(len(raw)<=5*1024*1024 and cmd.title.lower().endswith(".txt"))
            check(not raw.startswith(b"%PDF-"))
            if raw.startswith((b"\xff\xfe",b"\xfe\xff")):
                return raw,raw.decode("utf-16"),"UTF-16"
            return raw,raw.decode("utf-8-sig"),"UTF-8"
        except ValueError:
            raise HTTPException(422) from None
    return cmd.content.encode(),cmd.content,"UTF-8"


def positions(body,group):
    spans=sorted(set(group.spans))
    term=" ".join(group.term.split()).casefold()
    check(term and group.lemma.strip())
    for start,end in spans:
        check(0<=start<end<=len(body) and end-start<=1024)
        check(" ".join(body[start:end].split()).casefold()==term)
    return spans


def act(db,actor,cmd,one,create_word):
    if cmd.action=="importText":
        raw,body,encoding=read_input(cmd)
        check(body.strip() and "\x00" not in body and cmd.title.strip())
        identity="sha256:"+sha256(raw).hexdigest()
        if not cmd.independent:
            check(not one(db,"SELECT id FROM lab.document WHERE identity=:h",h=identity),409)
        used=db.scalar(text("SELECT COALESCE(sum(octet_length(original)),0) FROM lab.document"))
        check(used+len(raw)<=1024**3,409)
        doc=one(db,"""INSERT INTO lab.document(actor,original_name,name,kind,original,identity,body,encoding)
            VALUES(:a,:n,:n,:k,:r,:h,:b,:e) RETURNING id""",a=actor,n=cmd.title.strip(),
            k="txt" if cmd.file else "paste",r=raw,h=identity,b=body,e=encoding).id
        groups=[dict(term=g.term,lemma=g.lemma,spans=positions(body,g)) for g in cmd.hits]
        if groups:
            db.execute(text("""INSERT INTO lab.candidate(actor,document,original,term,lemma,positions)
                SELECT :a,:d,g.term,g.term,g.lemma,g.spans FROM
                jsonb_to_recordset(CAST(:data AS jsonb)) AS g(term text,lemma text,spans jsonb)"""),
                dict(a=actor,d=doc,data=json.dumps(groups)))
        return {"id":str(doc)}

    doc=one(db,"SELECT id,name FROM lab.document WHERE id=:id",id=cmd.doc)
    check(doc,404)
    params=dict(id=doc.id)
    if cmd.action=="read":
        db.execute(text("UPDATE lab.document SET last_read=now() WHERE id=:id"),params)
    elif cmd.action=="position":
        db.execute(text("UPDATE lab.document SET scroll_top=:x WHERE id=:id"),dict(params,x=cmd.scroll))
    elif cmd.action=="favorite":
        db.execute(text("UPDATE lab.document SET favorite=NOT favorite WHERE id=:id"),params)
    elif cmd.action=="renameDoc":
        check(cmd.title.strip())
        db.execute(text("UPDATE lab.document SET name=:n WHERE id=:id"),dict(params,n=cmd.title.strip()))
    elif cmd.action=="docNote":
        db.execute(text("UPDATE lab.document SET note=:n,noted=now() WHERE id=:id"),dict(params,n=cmd.note))
    elif cmd.action=="manual":
        check(len(cmd.hits)==1)
        g=cmd.hits[0]
        body=one(db,"SELECT body FROM lab.document WHERE id=:id",**params).body
        spans=positions(body,g)
        existing=one(db,"""SELECT id,positions FROM lab.candidate
                         WHERE document=:id AND lower(original)=lower(:t) AND lower(lemma)=lower(:l)
                         ORDER BY created LIMIT 1""",**params,t=g.term,l=g.lemma)
        if existing:
            merged=sorted(set(map(tuple,existing.positions)).union(spans))
            db.execute(text("""UPDATE lab.candidate SET positions=CAST(:p AS jsonb),version=version+1,
                updated=now() WHERE id=:id"""),dict(p=json.dumps(merged),id=existing.id))
            return dict(id=str(existing.id))
        cid=one(db,"""INSERT INTO lab.candidate(actor,document,original,term,lemma,positions,manual)
               VALUES(:a,:id,:t,:t,:l,CAST(:p AS jsonb),true) RETURNING id""",
               **params,a=actor,t=g.term,l=g.lemma,p=json.dumps(spans)).id
        return dict(id=str(cid))
    else:
        c=one(db,"SELECT * FROM lab.candidate WHERE document=:d AND id=:id FOR UPDATE",
              d=doc.id,id=cmd.candidate)
        check(c,404)
        check(cmd.version==c.version and c.status in ("pending","ignored"),409)
        status=c.status
        if cmd.review=="edit":
            check(cmd.term.strip() and cmd.lemma.strip())
            db.execute(text("""UPDATE lab.candidate SET term=:t,lemma=:l,meaning=:m,pos=:p WHERE id=:i"""),
                       dict(t=cmd.term.strip(),l=cmd.lemma.strip(),m=cmd.meaning.strip(),p=cmd.pos.strip(),i=c.id))
        elif cmd.review in ("ignore","restore"):
            status="ignored" if cmd.review=="ignore" else "pending"
        else:
            check(c.status=="pending",409)
            if cmd.review=="link":
                word=one(db,"SELECT id FROM lab.word WHERE id=:i",i=cmd.word)
                check(word,404)
            else:
                word=one(db,"SELECT id FROM lab.word WHERE normalized IN (:l,:t) ORDER BY normalized=:l DESC",
                         l=c.lemma.casefold(),t=c.term.casefold())
            if word:
                wid=word.id
                status="linked"
            else:
                check(c.meaning or cmd.empty_confirmed)
                wid=UUID(create_word(c.lemma,c.meaning,c.pos,cmd.empty_confirmed)["id"])
                status="included"
            if cmd.book:
                db.execute(text("""INSERT INTO lab.membership(actor,book,word)
                    VALUES(:a,:b,:w) ON CONFLICT DO NOTHING"""),dict(a=actor,b=cmd.book,w=wid))
            body=one(db,"SELECT body FROM lab.document WHERE id=:id",id=doc.id).body
            anchors=[]
            cursor=units=0
            for start,end in c.positions:
                units+=len(body[cursor:start].encode("utf-16-le"))//2
                limit=units+len(body[start:end].encode("utf-16-le"))//2
                anchors.append([units,limit,body[max(0,start-50):end+50],start,end])
                cursor=start
            db.execute(text("""INSERT INTO lab.source(actor,candidate,word,title,positions)
                VALUES(:a,:c,:w,:t,CAST(:p AS jsonb))"""),
                dict(a=actor,c=c.id,w=wid,t=doc.name,p=json.dumps(anchors)))
        db.execute(text("UPDATE lab.candidate SET status=:s,version=version+1,updated=now() WHERE id=:id"),
                   dict(id=c.id,s=status))
    return {}


def snapshot(records):
    return dict(documents=records("""SELECT id,name,original_name,kind,identity,octet_length(original) AS size,encoding,
        created,last_read,favorite,scroll_top,noted FROM lab.document ORDER BY created DESC"""),
        candidates=records("""SELECT c.*,s.word,s.title AS source_title,s.positions AS source_positions
            FROM lab.candidate c LEFT JOIN lab.source s ON c.id=s.candidate AND s.actor=c.actor
            ORDER BY c.created,c.positions->0->0"""))
