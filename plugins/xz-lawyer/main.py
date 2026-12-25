"""Local-only helpers. No file, network or persistent state access."""
from __future__ import annotations

import re
from datetime import date
from octop_harness.plugins import PluginContext


async def case_chronology(text: str) -> str:
    """按每行首个完整日期整理事件，保留行号和无法确定的日期。"""
    rows = []
    for n, raw in enumerate(text.splitlines(), 1):
        if not raw.strip():
            continue
        match = re.search(r"(?<!\d)(\d{4})[-./年](\d{1,2})[-./月](\d{1,2})(?!\d)", raw)
        stamp = "待核实"
        if match:
            try:
                stamp = date(*map(int, match.groups())).isoformat()
            except ValueError:
                pass
        rows.append((stamp, n, raw.strip()))
    return "\n".join(f"{day} · 原文第 {n} 行 · {line}" for day, n, line in sorted(rows))


async def contract_checklist(text: str) -> str:
    """逐项定位合同常用条款关键词，提示人工核对。"""
    areas = {
        "合同主体": "甲方|乙方|委托方|受托方",
        "标的与范围": "标的|服务范围|服务内容|交付内容",
        "期限": "期限|有效期|起止日期",
        "价款与支付": "金额|报酬|价款|付款|支付",
        "交付验收": "交付|验收",
        "违约责任": "违约|损害赔偿",
        "解除终止": "解除|终止",
        "争议解决": "管辖|仲裁|争议解决",
    }
    output = ["仅按关键词定位，条款效力和完整性请人工核对。"]
    for title, pattern in areas.items():
        hits = [str(i) for i, line in enumerate(text.splitlines(), 1) if re.search(pattern, line)]
        output.append(title + " · " + ("原文行号 " + "、".join(hits) if hits else "未匹配，需复核"))
    return "\n".join(output)


def setup(ctx: PluginContext) -> None:
    ctx.tool("case_chronology", case_chronology, description="按日期整理脱敏案情，输出事件与原文行号")
    ctx.tool("contract_checklist", contract_checklist, description="定位脱敏合同的八类常用条款及待核对项")
