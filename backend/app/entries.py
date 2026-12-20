"""Optimistic edits of manual word details. Leave sources and scheduling untouched."""
import json
from typing import Literal
from uuid import uuid4

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text


class Entry(BaseModel):
    model_config=ConfigDict(extra="forbid")
    kind: Literal["definitions","phrases","examples","notes"]
    item: str = Field(default="",max_length=80)
    value: str = Field(min_length=1,max_length=4096)
    extra: str = Field(default="",max_length=4096)


def change(db,cmd):
    entry=cmd.entry
    if not entry or not entry.value.strip():
        raise HTTPException(422)
    row=db.execute(text("SELECT id,details FROM lab.word WHERE id=:w FOR UPDATE"),
                   {"w":cmd.word}).mappings().first()
    if not row:
        raise HTTPException(404)
    details=row.details
    rev=details.get("revision",1)
    if cmd.version!=rev:
        raise HTTPException(409)
    prefix=str(row.id)+"-"
    for i,item in enumerate(details["definitions"]):
        item.setdefault("id",prefix+"d"+str(i))
    for key,field,initial in [
        ("phrase","phrase",dict(meaning="",definitionId=None)),
        ("example","sentence",dict(translation="",definitionId=None)),
        ("note","content",dict(category="用法")),
    ]:
        if key+"s" not in details:
            initial.update(id=prefix+key[0],deletedAt=None)
            initial[field]=details.pop(key,"")
            details[key+"s"]=[initial] if initial[field] else []
    items=details[entry.kind]
    target=next((i for i in items if i["id"]==entry.item),None)
    if entry.item and not target:
        raise HTTPException(409)
    if target is None:
        target=dict(id=str(uuid4()),deletedAt=None)
        items.append(target)
    value,extra=entry.value.strip(),entry.extra.strip()
    if entry.kind=="definitions":
        if len(extra)>80:
            raise HTTPException(422)
        target.update(text=value,pos=extra)
    elif entry.kind=="notes":
        if extra not in ("用法","辨析","记忆","来源"):
            raise HTTPException(422)
        target.update(content=value,category=extra)
    else:
        if entry.kind=="examples":
            target.update(sentence=value,translation=extra)
        else:
            target.update(phrase=value,meaning=extra)
        first=next(iter(details["definitions"]),None)
        target.setdefault("definitionId",first["id"] if first else None)
    first=next(iter(details["definitions"]),{})
    details["revision"]=rev+1
    db.execute(text("""UPDATE lab.word SET details=CAST(:d AS jsonb),meaning=:m,
                  pos=:p,empty_confirmed=:empty WHERE id=:id"""),
               dict(d=json.dumps(details),m=first.get("text",""),p=first.get("pos",""),
                    empty=not first,id=row.id))
    return dict(id=target["id"])
