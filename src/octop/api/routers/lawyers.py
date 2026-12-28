"""Private, per-operator lawyer profiles for the local desktop pilot."""
import sqlite3
from contextlib import closing
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator

from octop.api.deps import require_permission
from octop.infra.users.identity import User
from octop.infra.utils.paths import PathLayout

router = APIRouter(prefix="/lawyers")
operator = require_permission("knowledge_bases")


class Profile(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=60)
    firm: str = Field(max_length=120)
    areas: str = Field(max_length=160)
    bio: str = Field(max_length=1200)
    portrait: str = Field(default="", max_length=900000, pattern=r"^(data:image/jpeg;base64,[A-Za-z0-9+/]+=*)?$")
    phone: str = Field(default="", max_length=30, pattern=r"^[0-9+ ()-]*$")
    years: int | None = Field(default=None,ge=0,le=90)
    license_no: str = Field(default="",max_length=40)
    source: str = Field(max_length=200)
    excerpt: str = Field(max_length=240000)
    reviewed: bool
    verified: bool
    revision: int = Field(ge=0)
    id: UUID | None = None

    @model_validator(mode="after")
    def check_stage(self):
        if self.reviewed and not (self.source and self.excerpt):
            raise ValueError("请填写资料来源及脱敏摘录")
        if self.excerpt and not self.reviewed:
            raise ValueError("未完成脱敏确认，不能保存摘录")
        if self.verified and not (self.reviewed and self.firm and self.areas and self.bio):
            raise ValueError("核验需要完整档案及已确认的资料")
        if bool(self.id) != bool(self.revision):
            raise ValueError("无效版本")
        return self


def connect():
    con = sqlite3.connect(PathLayout.from_env().root / "lawyer_profiles.sqlite3")
    con.execute("""CREATE TABLE IF NOT EXISTS profiles (
        owner INTEGER NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL,
        payload TEXT NOT NULL, changed TEXT NOT NULL, PRIMARY KEY(owner,id))""")
    return con


@router.get("")
def list_profiles(user: User = Depends(operator)) -> list[Profile]:
    with closing(connect()) as db:
        rows = db.execute("SELECT payload FROM profiles WHERE owner=? ORDER BY changed DESC, rowid DESC", (user.id,))
        return [Profile.model_validate_json(row[0]) for row in rows]


@router.post("")
def save_profile(body: Profile, user: User = Depends(operator)) -> Profile:
    key = body.id or uuid4()
    saved = body.model_copy(update={"id": key, "revision": body.revision + 1})
    args = (saved.revision, saved.model_dump_json(), user.id, str(key))
    with closing(connect()) as db, db:
        if body.id is None:
            db.execute("""INSERT INTO profiles(revision,payload,owner,id,changed)
                VALUES(?,?,?,?,strftime('%Y-%m-%d %H:%M:%f','now'))""", args)
        else:
            result = db.execute("""UPDATE profiles SET revision=?,payload=?,
                changed=strftime('%Y-%m-%d %H:%M:%f','now')
                WHERE owner=? AND id=? AND revision=?""", (*args, body.revision))
            if result.rowcount != 1:
                raise HTTPException(409, "档案已变更，请重新加载后再编辑")
    return saved


from typing import Literal


class ServiceChange(BaseModel):
    action: Literal["apply", "enable", "stop"]
    version: int = Field(ge=0)
    revision: int = Field(ge=1)


def _history(db, owner):
    db.execute("""CREATE TABLE IF NOT EXISTS service_history (
        owner INTEGER NOT NULL, profile TEXT NOT NULL, channel TEXT NOT NULL,
        state TEXT NOT NULL, revision INTEGER NOT NULL, version INTEGER NOT NULL,
        changed TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY(owner, profile, channel, version))""")
    db.row_factory = sqlite3.Row
    return [dict(row) for row in db.execute(
        """SELECT profile,channel,state,revision,version,changed FROM service_history
           WHERE owner=? ORDER BY rowid DESC""", (owner,)
    )]


@router.get("/services")
def service_history(user: User = Depends(operator)):
    with closing(connect()) as db:
        return _history(db, user.id)


@router.post("/{profile}/services/{channel}")
def change_service(profile: UUID, channel: Literal["web", "card"], body: ServiceChange,
                   user: User = Depends(operator)):
    with closing(connect()) as db, db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT payload FROM profiles WHERE owner=? AND id=?",
                         (user.id, str(profile))).fetchone()
        if not row:
            raise HTTPException(404, "未找到档案")
        record = Profile.model_validate_json(row[0])
        history = _history(db, user.id)
        last = next((h for h in history if h["profile"] == str(profile)
                     and h["channel"] == channel), None)
        state = last["state"] if last else "none"
        version = last["version"] if last else 0
        if body.version != version or record.revision != body.revision:
            raise HTTPException(409, "状态已更新，请刷新后再试")
        target = {
            ("none", "apply"): "pending", ("pending", "enable"): "active",
            ("active", "stop"): "stopped", ("stopped", "apply"): "pending",
            ("pending", "stop"): "stopped",
        }.get((state, body.action))
        if not target or (body.action != "stop" and not record.verified):
            raise HTTPException(409, "请检查档案核验及服务状态")
        db.execute("""INSERT INTO service_history
                   (owner,profile,channel,state,revision,version) VALUES(?,?,?,?,?,?)""",
                   (user.id, str(profile), channel, target, record.revision, version+1))
        return _history(db, user.id)


from html import escape
from fastapi import Request
from fastapi.responses import HTMLResponse

preview_router = APIRouter()


def _preview_table(db):
    db.execute("""CREATE TABLE IF NOT EXISTS local_previews (
        token TEXT PRIMARY KEY, owner INTEGER, profile TEXT, channel TEXT, version INTEGER,
        UNIQUE(owner,profile,channel,version))""")


@router.get("/{profile}/preview/{channel}")
def preview_link(profile: UUID, channel: Literal["web", "card"], request: Request,
                 user: User = Depends(operator)):
    host, port = request.scope["server"]
    if host != "127.0.0.1":
        raise HTTPException(404)
    with closing(connect()) as db, db:
        _preview_table(db)
        key = (user.id, str(profile), channel)
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("""SELECT h.version,h.state,p.payload FROM service_history h
            JOIN profiles p ON p.owner=h.owner AND p.id=h.profile
            WHERE h.owner=? AND h.profile=? AND h.channel=? ORDER BY h.version DESC LIMIT 1""", key).fetchone()
        if not row or row[1] != "active" or not Profile.model_validate_json(row[2]).verified:
            raise HTTPException(404)
        db.execute("INSERT OR IGNORE INTO local_previews VALUES(?,?,?,?,?)",
                   (uuid4().hex, *key, row[0]))
        token = db.execute("""SELECT token FROM local_previews WHERE owner=? AND profile=?
            AND channel=? AND version=?""", (*key,row[0])).fetchone()[0]
        return {"url": f"http://localhost:{port}/local-preview/{channel}/{token}"}


@preview_router.get("/local-preview/{channel}/{token}", include_in_schema=False)
def local_page(channel: Literal["web", "card"], token: UUID, request: Request):
    host, port = request.scope["server"]
    if (host != "127.0.0.1" or not request.client or request.client.host != host
            or request.headers.get("host") not in {f"localhost:{port}", f"127.0.0.1:{port}"}):
        raise HTTPException(404)
    with closing(connect()) as db:
        _preview_table(db)
        row = db.execute("""SELECT p.payload,l.version,h.version,h.state FROM local_previews l
            JOIN profiles p ON p.owner=l.owner AND p.id=l.profile
            JOIN service_history h ON h.owner=l.owner AND h.profile=l.profile AND h.channel=l.channel
            WHERE l.token=? AND l.channel=? ORDER BY h.version DESC LIMIT 1""",
            (token.hex,channel)).fetchone()
    if not row or row[1]!=row[2] or row[3]!="active":
        raise HTTPException(404, "本机预览已失效")
    p=Profile.model_validate_json(row[0])
    if not p.verified:
        raise HTTPException(404)
    if channel == "web":
        import re
        fields = "".join(f"<span>{escape(a)}</span>" for a in re.split(r"[,，、;；/\n]+",p.areas) if a.strip())
        portrait = (f'<img src="{escape(p.portrait)}" alt="{escape(p.name)}律师职业照">'
                    if p.portrait else f'<div class="placeholder">{escape(p.name[0])}</div>')
        phone = f'<li>联系电话　<a href="tel:{escape(p.phone)}">{escape(p.phone)}</a></li>' if p.phone else ""
        years = f'<li>执业年限　{p.years} 年</li>' if p.years is not None else ""
        license_info = f'<br>执业证号　{escape(p.license_no)}' if p.license_no else ""
        name = escape(p.name.removesuffix("律师"))+"律师"
        return HTMLResponse(f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{name} · {escape(p.firm)}</title>
<style>
*{{box-sizing:border-box}}body{{margin:0;background:#f5f6f6;color:#222f3d;font:16px/1.9 system-ui,"Microsoft YaHei",sans-serif}}
main{{margin:5vh auto 0;width:min(91%,1260px);display:grid;grid-template-columns:minmax(285px,26%) 1fr;gap:28px}}
aside,article{{padding:clamp(22px,2.3vw,36px);background:white;box-shadow:0 7px 26px #21364108;overflow-wrap:anywhere;min-width:0}}
img,.placeholder{{width:100%;aspect-ratio:1;object-fit:cover;display:grid;place-items:center;background:linear-gradient(135deg,#e0ebe6,#b8d0c4);color:#245744;font:600 80px serif}}
h1,h2{{font-size:24px;line-height:1.4;margin:0 0 16px}}h1{{margin-top:22px}}ul{{padding:0;margin:0;list-style:none;font-size:14px;color:#526273}}
li{{padding:5px 0}}li:before{{content:"";display:inline-block;width:7px;height:7px;border:2px solid #5a8473;border-radius:50%;margin-right:12px}}
article{{display:flex;flex-direction:column}}p{{white-space:pre-wrap;margin:0;color:#536276}}a,summary{{color:#21634d;text-decoration:none;cursor:pointer}}
details{{position:relative}}summary{{position:absolute;right:0;top:-49px;list-style:none;font-size:14px}}summary:after{{content:"展开全文 ＋"}}details[open] summary:after{{content:"收起 −"}}details:not([open])+p{{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden}}
h2.fields{{margin-top:30px}}span{{display:inline-block;border-radius:24px;background:#f3f5f5;font-size:14px;padding:5px 22px;margin:0 12px 10px 0}}
section{{margin-top:auto;padding-top:34px}}section div{{padding:17px 22px;background:#f7faf9;border:1px solid #e4eeea;border-left:4px solid #497561;font-size:14px;color:#4b6057}}
footer{{text-align:center;font-size:13px;color:#697973;margin:20px}}@media(max-width:760px){{main{{grid-template-columns:1fr;gap:14px;margin-top:16px}}img,.placeholder{{max-width:240px}}}}
</style><main><aside>{portrait}<h1>{name}</h1><ul>{years}{phone}<li>{escape(p.firm)}</li></ul></aside>
<article><h2>律师介绍</h2><details open><summary></summary></details><p>{escape(p.bio)}</p>
<h2 class="fields">擅长领域</h2><div>{fields}</div><section><div><b>执业信息</b><br>执业机构　{escape(p.firm)}{license_info}</div></section></article></main>
<footer>小筑 · 律师个人主页 · 本机预览</footer></html>""",headers={
            "Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex",
            "Content-Security-Policy":"default-src 'none'; img-src data:; style-src 'unsafe-inline'; frame-ancestors 'none'"})
    title="律师网页" if channel=="web" else "电子名片"
    return HTMLResponse(f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(p.name)}律师 · {title}</title>
<style>
body{{margin:0;background:#f1f4ef;color:#173b31;font:16px/1.8 system-ui}}
main{{margin:8vh auto;padding:0 20px;max-width:780px}}
article{{background:white;border-radius:22px;overflow:hidden;box-shadow:0 16px 60px #19382910;overflow-wrap:anywhere}}
header,section{{padding:clamp(24px,5vw,52px)}}header{{background:#164537;color:white}}
h1{{font-size:36px;margin:12px 0 0}}h2{{font-size:15px;margin:0;opacity:.75}}
p{{white-space:pre-wrap;margin:6px 0 24px}}small{{display:block;text-align:center;margin:18px;opacity:.7}}
.card{{max-width:410px}}.card article{{background:#184737;color:white}}.card header{{border-bottom:1px solid #ffffff40}}
</style><main class="{channel}"><article><header>{escape(p.firm)}<h1>{escape(p.name)}律师</h1></header>
<section><h2>专业领域</h2><p>{escape(p.areas)}</p><h2>律师简介</h2><p>{escape(p.bio)}</p></section></article>
<small>小筑 · {title} · 本机预览</small></main></html>""", headers={
"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex",
"Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'"})
