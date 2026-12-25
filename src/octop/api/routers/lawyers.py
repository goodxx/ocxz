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
