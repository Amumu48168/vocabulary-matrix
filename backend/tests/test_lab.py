import asyncio
import base64
import os
import secrets
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import httpx
from sqlalchemy import text

from app.db import engine_for
from app.main import create_app
from app.schedule import grade,effective


def sample_pdf():
    # Build two text pages with rotated media plus a blank page without external files.
    stream=b"BT /F1 14 Tf 10 30 Td (orbit) Tj ET"
    objects=[b"<< /Type /Catalog /Pages 2 0 R >>",
             b"<< /Type /Pages /Count 3 /Kids [3 0 R 4 0 R 5 0 R] >>"]
    for rotate in (0,90,None):
        extra=b"" if rotate is None else b"/Rotate %d /Contents 7 0 R"%rotate
        objects.append(b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] "
                       b"/Resources << /Font << /F1 6 0 R >> >> "+extra+b" >>")
    objects.extend([b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
                    b"<< /Length %d >>\nstream\n"%len(stream)+stream+b"\nendstream"])
    data=b"%PDF-1.4\n"
    table=b"xref\n0 8\n0000000000 65535 f \n"
    for i,obj in enumerate(objects,1):
        table+=b"%010d 00000 n \n"%len(data)
        data+=b"%d 0 obj\n"%i+obj+b"\nendobj\n"
    return data+table+b"trailer\n<< /Root 1 0 R /Size 8 >>\nstartxref\n%d\n"%len(data)+b"%%EOF\n"


def test_schedule():
    now=datetime.now(timezone.utc)
    w=dict(score=95,stage=4,streak=4,mastered=False,attempts=7,due=now)
    assert grade(w,now,True)["mastered"]
    assert grade(w,now,False)["score"]==80
    assert effective(w,now+timedelta(days=14))==94
    assert effective(w,now+timedelta(days=21))==93
    assert grade(w,now-timedelta(seconds=1),True)["due"]==now
    assert grade(w,now,False)["due"]==now+timedelta(days=1)


def test_default_app_closed(monkeypatch):
    monkeypatch.setenv("VM_DATABASE_URL",os.environ["VM_TEST_API"])
    assert not any(r.path.startswith("/lab") for r in create_app().routes)


def test_accounts(monkeypatch):
    monkeypatch.setenv("VM_DATABASE_URL",os.environ["VM_TEST_LAB"])
    monkeypatch.setenv("VM_LAB_PORT","15880")
    app=create_app()
    async def run():
        opts=dict(transport=httpx.ASGITransport(app=app),base_url="http://127.0.0.1:15880",
                  headers={"origin":"http://127.0.0.1:15880"})
        async with httpx.AsyncClient(**opts) as a, httpx.AsyncClient(**opts) as b:
            async def state(c):
                r=await c.get("/lab/state")
                assert r.status_code==200
                return r.json()
            async def send(c,action,code=200,**kw):
                r=await c.post("/lab/command",json=dict({"request":str(uuid4()),"action":action},**kw))
                assert r.status_code==code,(action,r.status_code)
                return r.json()
            for client,name in [(a,"A"),(b,"B")]:
                login=dict(alias=name,invite=os.environ["VM_TEST_"+name],password=secrets.token_hex(16))
                if name=="A":
                    pass_a=login["password"]
                r=await client.post("/lab/access",json=login)
                assert r.status_code==200
                assert (await client.post("/lab/access",json=login)).status_code==401
                token=r.cookies.get("__Host-vm_lab")
                assert all(k in r.headers["set-cookie"].lower() for k in ["secure","httponly","samesite=strict"])
                client.headers["cookie"]="__Host-vm_lab="+token
                data=await state(client)
                assert data["words"]==[]
                await send(client,"book",403,name="blocked")
                client.headers.update({"X-CSRF-Token":data["csrf"],"X-VM-Context":data["context"]})
            book=(await send(a,"book",name="Reading"))["id"]
            word=(await send(a,"word",book=book,term="Orbit",meaning="轨道"))["id"]
            await send(a,"word",409,term=" orbit ",meaning="重复")
            assert not (await state(b))["words"]
            await send(b,"word",404,book=book,term="example",meaning="例子")
            other=(await send(b,"book",name="Reading"))["id"]
            await send(b,"link",404,book=other,word=word)
            await send(b,"word",term="orbit",meaning="绕行")
            await send(a,"unlink",book=book,word=word)
            await send(a,"start",409,book=book)
            await send(a,"link",book=book,word=word)
            await send(a,"word",422,term="blank")
            await send(a,"word",term="blank",empty_confirmed=True)
            await send(a,"editBook",book=book,name="Edited",description="Synthetic")
            await send(a,"prefs",goal=14,quantity=10)
            assert (await state(a))["books"][0]["description"]=="Synthetic"
            assert (await state(a))["preferences"]["dailyGoal"]==14
            assert not (await state(b))["preferences"]
            await send(a,"start",book=book)
            card=(await state(a))["card"]
            args=dict(study=card["id"],word=word,version=card["version"])
            await send(a,"know",409,**args)
            await send(a,"reveal",**args)
            args.update(version=2,request=str(uuid4()))
            r1,r2=await asyncio.gather(send(a,"know",**args),send(a,"know",**args))
            assert r1==r2 and r1["finished"]
            await send(a,"unknown",409,**args)
            assert (await state(a))["events"]==1 and (await state(a))["words"][-1]["score"]==10
            assert (await state(b))["events"]==0
            assert not (await state(b))["studies"]
            assert (await state(a))["feedback"][0]["snapshot"]["stageAfter"]==0
            await send(a,"start")
            assert (await state(a))["card"]["total"]==1
            card=(await state(a))["card"]
            await send(a,"skip",study=card["id"],word=word,version=1)
            assert (await state(a))["card"]["review"]
            await send(a,"skip",study=card["id"],word=word,version=2)
            assert (await state(a))["events"]==1
            await send(b,"start",mode="new")
            foreign=(await state(b))["card"]
            await send(a,"reveal",409,study=foreign["id"],word=foreign["word"],version=1)
            await send(a,"start",mode="free")
            first=(await state(a))["card"]
            async with httpx.AsyncClient(**opts) as second:
                auth=await second.post("/lab/access",json=dict(alias="A",password=pass_a))
                second.headers["cookie"]="__Host-vm_lab="+auth.cookies.get("__Host-vm_lab")
                snapshot=await state(second)
                assert not snapshot["card"]["owner"]
                second.headers.update({"X-CSRF-Token":snapshot["csrf"],"X-VM-Context":snapshot["context"]})
                fields=dict(study=first["id"],word=first["word"],version=1)
                await send(second,"reveal",403,**fields)
                await send(second,"takeover",**fields)
                await send(a,"reveal",409,**fields)
                fields["version"]=2
                await send(a,"reveal",403,**fields)
                await send(second,"reveal",**fields)
                fields["version"]=3
                await send(second,"unknown",**fields)
                assert (await state(a))["words"][-1]["score"]==0
                await send(second,"start",409,mode="due")
            twin=(await send(a,"book",name="Edited"))["id"]
            assert twin!=book and len((await state(a))["books"])==2
            await send(a,"editBook",book=twin,name="Edited")
            await send(a,"book",422,name=" ")
            await send(a,"link",book=twin,word=word)
            await send(a,"link",409,book=twin,word=word)
            await send(a,"unlink",book=twin,word=word)
            assert (await state(a))["words"][-1]["books"]==[book]
            text_data="🌍 orbit orbit learn"
            hits=[dict(term="orbit",lemma="orbit",spans=[[2,7],[8,13]]),
                  dict(term="learn",lemma="learn",spans=[[14,19]])]
            await send(a,"importText",422,title="bad",content=text_data,hits=[dict(hits[0],spans=[[3,8]])])
            doc=(await send(a,"importText",title="Reader",content=text_data,hits=hits))["id"]
            await send(a,"importText",409,title="Renamed",content=text_data)
            await send(a,"importText",422,title="bad.txt",file="JVBERi0=")
            assert (await a.get("/lab/text/"+doc)).json()["body"]==text_data
            assert (await b.get("/lab/text/"+doc)).status_code==404
            assert (await a.get("/lab/original/"+doc)).content==text_data.encode()
            assert (await b.get("/lab/original/"+doc)).status_code==404
            await send(b,"docNote",404,doc=doc,note="denied")
            await send(a,"position",doc=doc,scroll=42)
            await send(a,"docNote",doc=doc,note="summary")
            await send(a,"manual",doc=doc,hits=[hits[0]])
            snap=await state(a)
            assert len(snap["documents"])==1 and snap["documents"][0]["scroll_top"]==42
            assert (await a.get("/lab/text/"+doc)).json()["note"]=="summary"
            assert len(snap["candidates"])==2 and not (await state(b))["candidates"]
            orig,new=snap["candidates"]
            await send(a,"review",doc=doc,candidate=orig["id"],version=orig["version"],review="include",book=twin)
            assert (await state(a))["words"][-1]["meaning"]=="轨道"
            await send(a,"review",doc=doc,candidate=new["id"],version=1,review="edit",
                       term="learn",lemma="learn",pos="v.",meaning="学习")
            await send(a,"review",409,doc=doc,candidate=new["id"],version=1,review="include")
            await send(a,"review",doc=doc,candidate=new["id"],version=2,review="include",book=twin)
            snap=await state(a)
            assert snap["candidates"][0]["word"]==word and len(snap["candidates"][0]["source_positions"])==2
            assert snap["candidates"][1]["word"]==snap["words"][0]["id"]
            blank=next(w for w in snap["words"] if w["term"]=="blank")["id"]
            item=dict(kind="definitions",value="空白",extra="n.")
            await send(b,"entry",404,word=blank,version=1,entry=item)
            await send(a,"entry",word=blank,version=1,entry=item)
            await send(a,"entry",409,word=blank,version=1,entry=item)
            for i,category in enumerate(["用法","辨析","记忆","来源"]):
                await send(a,"entry",word=blank,version=i+2,entry=dict(kind="notes",value="test",extra=category))
            edited=next(w for w in (await state(a))["words"] if w["id"]==blank)
            assert not edited["empty_confirmed"] and len(edited["details"]["notes"])==4
            file=base64.b64encode(sample_pdf()).decode()
            await send(a,"importText",422,title="bad.pdf",file="JVBERi0=")
            preview=await a.post("/lab/pdf",json=dict(file=file))
            assert preview.json()["body"]=="orbit\forbit\f"
            pid=(await send(a,"importText",title="real.pdf",file=file,
                 hits=[dict(term="orbit",lemma="orbit",spans=[[0,5],[6,11]])]))["id"]
            await send(a,"importText",409,title="copy.pdf",file=file)
            pages=(await a.get("/lab/text/"+pid)).json()["layout"]
            assert [len(p["boxes"]) for p in pages]==[5,5,0]
            assert [p["boxes"][0][-1] for p in pages[:2]]==[0,90]
            png="/lab/page/"+pid+"/"
            assert (await a.get(png+"1")).content.startswith(b"\x89PNG")
            assert (await a.get(png+"3")).status_code==404
            assert (await b.get(png+"1")).status_code==404
            assert (await a.get("/lab/original/"+pid)).content==sample_pdf()
            await send(a,"position",422,doc=pid,page=3)
            await send(a,"position",doc=pid,page=1,scroll=120)
            await send(a,"bookmark",doc=pid,page=1,title="Page two")
            await send(a,"bookmark",409,doc=pid,page=1,title="Duplicate")
            pdfdoc=(await state(a))["documents"][0]
            assert pdfdoc["page_index"]==1
            bid=pdfdoc["bookmarks"][0]["id"]
            await send(b,"removeBookmark",404,doc=pid,bookmark=bid)
            await send(a,"renameBookmark",doc=pid,bookmark=bid,title="New")
            assert (await state(a))["documents"][0]["bookmarks"][0]["name"]=="New"
            await send(a,"removeBookmark",doc=pid,bookmark=bid)
            assert not (await state(a))["documents"][0]["bookmarks"]
            candidate=next(c for c in (await state(a))["candidates"] if c["document"]==pid)
            await send(a,"review",doc=pid,candidate=candidate["id"],version=1,review="include")
            source=next(c for c in (await state(a))["candidates"] if c["document"]==pid)
            assert [(r[0],r[1],r[5]) for r in source["source_positions"]]==[(0,5,0),(0,5,1)]
            await send(a,"start",book=twin,mode="new")
            assert (await state(a))["card"]["word"]==snap["words"][0]["id"]
            assert (await a.post("/lab/logout",json={})).status_code==200
            assert (await a.get("/lab/state")).status_code==401
            assert (await state(b))["alias"]=="B"
    asyncio.run(run())
    engine=engine_for()
    with engine.connect() as db:
        assert db.scalar(text("SELECT count(*) FROM lab.word"))==0
        assert db.scalar(text("SELECT count(*) FROM lab.actor WHERE invite_hash IS NULL AND pass_hash LIKE '$argon2id%'"))==2
    engine.dispose()
