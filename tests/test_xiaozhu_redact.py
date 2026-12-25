from io import BytesIO
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont
from docx import Document
from pypdf import PdfReader
from octop.api.routers import lawyer_redact as r


def test_materials():
    app = FastAPI()
    app.include_router(r.router)
    app.dependency_overrides[r.operator] = lambda: object()
    with TestClient(app) as c:
        def extract(name, raw):
            res = c.post("/lawyers/extract", files={"file": (name, raw)})
            assert res.status_code == 200, (name, res.text[:120])
            return res.json()
        assert extract("test.txt",b"13800138000")[0]["lines"][0]["hide"]
        doc = Document()
        doc.add_paragraph("姓名：测试")
        doc.add_table(1,1).cell(0,0).text="13800138000"
        b = BytesIO()
        doc.save(b)
        assert extract("test.docx",b.getvalue())[0]["lines"][1]["hide"]
        img = Image.new("RGB",(900,400),"white")
        ImageDraw.Draw(img).text((50,100),"电话 13800138000",font=ImageFont.truetype("msyh.ttc",50),fill="black")
        b = BytesIO()
        img.save(b,"PNG")
        assert any(x["hide"] for x in extract("test.png",b.getvalue())[0]["lines"])
        b = BytesIO()
        img.save(b,"PDF",save_all=True,append_images=[img])
        pages = extract("test.pdf",b.getvalue())
        assert len(pages)==2 and all(any(x["hide"] for x in p["lines"]) for p in pages)
        result=c.post("/lawyers/export",json={"images":[p["image"] for p in pages]})
        pdf=PdfReader(BytesIO(result.content))
        assert len(pdf.pages)==2 and not pdf.pages[0].extract_text()
        assert c.post("/lawyers/extract",files={"file":("test.doc",b"")}).status_code==415
