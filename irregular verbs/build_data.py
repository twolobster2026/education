# -*- coding: utf-8 -*-
"""从 Word 稿源（final_draft_v4.md）解析出网页用数据 data.json。

口金：
- 130 条不规则动词，原型唯一
- 四形式考点合计 507（126 词 ×4 + can/may/shall 各 1）
- 六型条数 15/1/4/61/45/4
- 双写词 39 条（主表推导 17 + 补充 22）
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "data" / "final_draft_v4.md"
OUT = ROOT / "src" / "data.json"

FORM_KEYS = ["p", "pp", "s3", "ing"]


def cells(line):
    return [c.strip() for c in line.strip().strip("|").split("|")]


def clean(c):
    c = c.replace("**", "").strip()
    return "" if c in ("", "—", "-") else c


def parse():
    text = SRC.read_text(encoding="utf-8")
    lines = text.splitlines()

    words = []
    cur_type = None
    cur_cluster = None
    in_main = False
    in_dbl = False
    dbl = []

    for line in lines:
        if line.startswith("## "):
            in_main = line.startswith("## 一、")
            in_dbl = line.startswith("## 二、")
            continue
        if line.startswith("### "):
            head = line[4:]
            m = re.match(r"(AAA|AAB|ABA|ABB|ABC)\s*型", head)
            cur_type = m.group(1) if m else ("情态" if head.startswith("情态动词") else None)
            cur_cluster = None
            continue
        if not line.startswith("|"):
            continue
        cs = cells(line)
        if not cs or set(cs[0]) <= set("- "):
            continue
        if cs[0] in ("原型",):
            continue

        if in_main:
            if cs[0].lstrip("*").startswith("◆"):
                cur_cluster = cs[0]
                continue
            if len(cs) != 6 or cur_type is None:
                continue
            rec = {
                "w": cs[0],
                "p": clean(cs[1]),
                "pp": clean(cs[2]),
                "s3": clean(cs[3]),
                "ing": clean(cs[4]),
                "cn": cs[5],
                "type": cur_type,
            }
            if cur_type == "ABC":
                tag = re.sub(r"^◆\s*", "", (cur_cluster or "").replace("**", ""))
                tag = re.sub(r"（.*?）", "", tag).split("·")[0].strip()
                rec["cluster"] = tag
            words.append(rec)

        elif in_dbl:
            if cs[0].lstrip("*").startswith("◆"):
                continue
            if len(cs) != 3:
                continue
            dbl.append({"w": cs[0], "ing": cs[1], "cn": cs[2]})

    return words, dbl


def main():
    words, dbl = parse()

    # ---- 断言 ----
    assert len(words) == 130, len(words)
    assert len({w["w"] for w in words}) == 130
    counts = {}
    for w in words:
        counts[w["type"]] = counts.get(w["type"], 0) + 1
    assert counts == {"AAA": 15, "AAB": 1, "ABA": 4, "ABB": 61, "ABC": 45, "情态": 4}, counts

    total = sum(1 for w in words for k in FORM_KEYS if w[k])
    assert total == 507, total

    # 双写：现在分词 == 原型 + 末辅音 + ing
    for w in words:
        ing = w["ing"]
        doubling = bool(ing) and ing[:-3] == w["w"] + w["w"][-1]
        w["dbl"] = doubling

    derived = [w for w in words if w["dbl"]]
    assert len(derived) == 17, len(derived)

    assert len(dbl) == 39, len(dbl)
    main_map = {w["w"]: w for w in words}
    for d in dbl:
        assert d["ing"] == d["w"] + d["w"][-1] + "ing", d
        if d["w"] in main_map:
            assert main_map[d["w"]]["ing"] == d["ing"], d
            assert main_map[d["w"]]["cn"] == d["cn"], d

    # 双写表分三档：主表 / 主表未收 / 补充高频
    groups = {"main": [], "extra": [], "more": []}
    for d in dbl:
        key = "main" if d["w"] in main_map else ("extra" if len(groups["extra"]) < 14 else "more")
        groups[key].append(d)
    assert [len(groups[k]) for k in ("main", "extra", "more")] == [17, 14, 8]

    clusters = {}
    for w in words:
        if w["type"] == "ABC":
            clusters[w["cluster"]] = clusters.get(w["cluster"], 0) + 1

    data = {
        "meta": {
            "words": len(words),
            "points": total,
            "doubling": len(dbl),
            "types": counts,
            "clusters": clusters,
        },
        "words": words,
        "doubling": groups,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("OK", OUT, OUT.stat().st_size, "bytes")
    print("types", counts, "points", total, "dbl", len(dbl))
    print("clusters", clusters)


if __name__ == "__main__":
    main()
