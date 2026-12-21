"""One PDFium process per operation. Bytes on stdin, JSON or PNG on stdout."""
import ctypes
import json
import math
import sys

import pypdfium2 as pdf
from pypdfium2 import raw


def size(page):
    w,h=page.get_size()
    if not 0 < min(w,h) <= max(w,h) <= 30000:
        raise ValueError
    scale=min(3,2200/max(w,h))
    return math.ceil(w*scale),math.ceil(h*scale),scale


def layout(page, remaining):
    width,height,_=size(page)
    layer=page.get_textpage()
    count=layer.count_chars()
    if not 0<=count<=remaining:
        raise ValueError

    def point(x,y):
        a,b=ctypes.c_int(),ctypes.c_int()
        if not raw.FPDF_PageToDevice(page,0,0,width,height,0,x,y,ctypes.byref(a),ctypes.byref(b)):
            raise ValueError
        return a.value,b.value

    text=[]
    boxes=[]
    offset=0
    for i in range(count):
        code=raw.FPDFText_GetUnicode(layer,i)
        if not code or 0xd800<=code<=0xdfff or code>0x10ffff:
            continue
        ch=chr(code)
        if ch=='\r':
            continue
        text.append(' ' if ch=='\f' else ch)
        end=offset+1+(code>65535)
        if not ch.isspace():
            l,b,r,t=layer.get_charbox(i)
            x,y=point(l,b)
            u,v=point(r,t)
            angle=round(page.get_rotation()-math.degrees(raw.FPDFText_GetCharAngle(layer,i)))%360
            boxes.append([offset,end,min(x,u),min(y,v),max(1,abs(x-u)),max(1,abs(y-v)),angle])
        offset=end
    return dict(width=width,height=height,text=''.join(text),boxes=boxes),count


def main():
    data=sys.stdin.buffer.read(52428801)
    if not data.startswith(b'%PDF-') or len(data)>52428800:
        raise ValueError
    doc=pdf.PdfDocument(data)
    if raw.FPDF_GetSecurityHandlerRevision(doc)>=0 or not 0<len(doc)<=2000:
        raise ValueError
    if sys.argv[1]=='layout':
        pages=[]
        remaining=1000000
        for page in doc:
            result,count=layout(page,remaining)
            pages.append(result)
            remaining-=count
            page.close()
        sys.stdout.buffer.write(json.dumps(pages,ensure_ascii=False).encode())
    else:
        index=int(sys.argv[1])
        if not 0<=index<len(doc):
            raise ValueError
        page=doc[index]
        bitmap=page.render(scale=size(page)[2])
        bitmap.to_pil().save(sys.stdout.buffer,format='PNG')


if __name__=='__main__':
    main()
