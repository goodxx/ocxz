"""Local text metrics for legal content editors."""
from __future__ import annotations

import math
import re
from octop_harness.plugins import PluginContext


async def script_timing(text: str) -> str:
    """估算中文短视频或直播口播时间。"""
    count = len(re.findall(r"[\u3400-\u9fff]|[A-Za-z0-9]+", text))
    return f"口播约 {count} 字词，按每分钟 220 至 280 字词估算 {math.ceil(count*60/280)} 至 {math.ceil(count*60/220)} 秒，未计停顿。"


async def publicity_review(text: str) -> str:
    """按行提示律师宣传稿中的结果承诺和联系方式，不作合规结论。"""
    patterns = {
        "结果承诺": r"包赢|稳赢|必胜|保证胜诉|包胜诉|保证回款|保证获赔|百分百|100\s*[%％]",
        "绝对化表述": r"第一名|全国第一|最权威|最专业|全网唯一",
        "联系方式或证件号码": r"1[3-9]\d{9}|\d{17}[\dXx]|[\w.+-]+@[\w.-]+\.[a-zA-Z]+",
    }
    found = [f"第 {i} 行 · {kind}" for i,line in enumerate(text.splitlines(),1)
             for kind, pattern in patterns.items() if re.search(pattern,line)]
    return "\n".join(found or ["未匹配预设关键词"]) + "\n仅供编辑初筛。请另行核对个人隐私、案例授权及事实依据。"


def setup(ctx: PluginContext) -> None:
    ctx.tool("script_timing", script_timing, description="按文案字词数估算短视频口播时间")
    ctx.tool("publicity_review", publicity_review, description="定位普法宣传稿中需人工复核的承诺和敏感号码")
