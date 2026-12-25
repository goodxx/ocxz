"""On-device review of material. No OCR text or pixels are stored by these routes."""
import base64
import io
import re
import threading
import zipfile
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from PIL import Image, ImageDraw, ImageFont, ImageOps
from pydantic import BaseModel, Field

from octop.api.routers.lawyers import operator
from octop.infra.users.identity import User

router = APIRouter(prefix="/lawyers")
_LOCK = threading.Lock()
LIMIT = 20
PRIVATE = re.compile(r"\d{15,19}|1[3-9]\d{9}|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|(?:身份证|联系电话|家庭住址|银行账号|当事人|委托人|被告|原告|案号|签名)[：:]?")


def picture(data):
    with Image.open(io.BytesIO(data)) as src:
        if src.width * src.height > 32000000 or getattr(src, "n_frames", 1) != 1:
            raise ValueError("unsupported image")
        pic = ImageOps.exif_transpose(src)
        pic.thumbnail((1600, 2000))
        bg = Image.new("RGB", pic.size, "white")
        rgba = pic.convert("RGBA")
        bg.paste(rgba, mask=rgba.getchannel("A"))
        return bg


def ocr(pic):
    import numpy as np
    from octop.infra.knowledge.ocr import _rapidocr_engine, _local_engine_lock

    engine = _rapidocr_engine()
    with _local_engine_lock:
        result = engine(np.asarray(pic)[:, :, ::-1].copy())
    lines = []
    if result.boxes is not None:
        for box, text in zip(result.boxes, result.txts, strict=True):
            left, top = box.min(axis=0)
            right, bottom = box.max(axis=0)
            lines.append((text, [max(0,int(left)-6), max(0,int(top)-6),
                                 min(pic.width,int(right)+7), min(pic.height,int(bottom)+7)]))
    return lines


def render_text(text):
    if len(text) > 120000:
        raise ValueError("too long")
    font = ImageFont.truetype("msyh.ttc", 28)
    pic = Image.new("RGB", (1240, 1754), "white")
    draw = ImageDraw.Draw(pic)
    lines = []
    for para in text.splitlines():
        para = para.strip()
        while para:
            if len(lines) == 35:
                yield pic, lines
                pic = Image.new("RGB", (1240, 1754), "white")
                draw = ImageDraw.Draw(pic)
                lines = []
            n = min(len(para), 38)
            if len(para)>n:
                for m in re.finditer(r"[\w.+@-]+", para, re.ASCII):
                    if m.start() < n < m.end() and m.start():
                        n = m.start()
                    if m.end() >= n:
                        break
            line, para = para[:n], para[n:]
            y = 55 + len(lines)*46
            draw.text((60,y), line, font=font, fill="black")
            lines.append((line,[50,y,1190,y+44]))
    if lines:
        yield pic, lines


def pages(data, ext):
    if ext == ".pdf":
        import pypdfium2 as pdfium
        pdf = pdfium.PdfDocument(data)
        try:
            if len(pdf) > LIMIT:
                raise ValueError("page limit")
            for page in pdf:
                try:
                    scale = min(2.5, 1600/page.get_width(), 2000/page.get_height())
                    bitmap = page.render(scale=scale, draw_annots=True)
                    pic = bitmap.to_pil().convert("RGB")
                    bitmap.close()
                    yield pic, ocr(pic)
                finally:
                    page.close()
        finally:
            pdf.close()
    elif ext == ".docx":
        from docx import Document
        from docx.table import Table
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            if sum(x.file_size for x in archive.infolist()) > 50000000:
                raise ValueError("archive limit")
        doc = Document(io.BytesIO(data))
        parts = []
        for item in doc.iter_inner_content():
            if isinstance(item, Table):
                parts.extend("  ".join(cell.text for cell in row.cells) for row in item.rows)
            else:
                parts.append(item.text)
        yield from render_text("\n".join(parts))
        for shape in doc.inline_shapes:
            for image in shape._inline.xpath(".//a:blip"):
                from docx.oxml.ns import qn
                rid = image.get(qn("r:embed"))
                if rid:
                    pic = picture(doc.part.related_parts[rid].blob)
                    yield pic, ocr(pic)
    elif ext == ".txt":
        yield from render_text(data.decode("utf-8-sig"))
    else:
        pic = picture(data)
        yield pic, ocr(pic)


@router.post("/extract")
def extract(response: Response, file: UploadFile = File(...), user: User = Depends(operator)):
    response.headers["Cache-Control"] = "no-store"
    ext = Path(file.filename or "").suffix.lower()
    if ext not in {".png",".jpg",".jpeg",".webp",".bmp",".pdf",".docx",".txt"}:
        raise HTTPException(415, "请使用图片、PDF、DOCX 或 UTF-8 TXT，旧版 DOC 请另存为 DOCX")
    data = file.file.read(20_000_001)
    if len(data) > 20_000_000:
        raise HTTPException(413, "单个文件不能超过 20 MB")
    out = []
    try:
        with _LOCK:
            for pic, lines in pages(data, ext):
                if len(out) >= LIMIT:
                    raise ValueError("page limit")
                buf = io.BytesIO()
                pic.save(buf, format="JPEG", quality=90)
                out.append(dict(image=base64.b64encode(buf.getvalue()).decode("ascii"),
                                width=pic.width, height=pic.height,
                                lines=[dict(text=t,box=b,hide=bool(PRIVATE.search(re.sub(r"\s+","",t))))
                                       for t,b in lines]))
        if not out:
            raise ValueError("empty")
        return out
    except ImportError as exc:
        raise HTTPException(503, "缺少本地识别组件，请联系管理员") from exc
    except Exception as exc:
        raise HTTPException(422, "处理失败，请检查文件是否加密或损坏、是否超过 20 页，或转换为图片重试") from exc


class Export(BaseModel):
    images: list[str] = Field(min_length=1, max_length=LIMIT)


@router.post("/export")
def export(body: Export, user: User = Depends(operator)):
    try:
        pics = [picture(base64.b64decode(s, validate=True)) for s in body.images]
        buf = io.BytesIO()
        pics[0].save(buf, "PDF", save_all=True, append_images=pics[1:], resolution=150)
        return Response(buf.getvalue(),media_type="application/pdf",headers={"Cache-Control":"no-store"})
    except Exception as exc:
        raise HTTPException(422, "导出失败，请分批重试") from exc
