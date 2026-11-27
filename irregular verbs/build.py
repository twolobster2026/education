# -*- coding: utf-8 -*-
"""把 css / data / grader / app 合成一个单文件 index.html。"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"


def main():
    html = (SRC / "index.html").read_text(encoding="utf-8")
    parts = {
        "__CSS__": (SRC / "style.css").read_text(encoding="utf-8"),
        "__DATA_JSON__": (SRC / "data.json").read_text(encoding="utf-8"),
        "__GRADER__": (SRC / "grader.js").read_text(encoding="utf-8"),
        "__APP__": (SRC / "app.js").read_text(encoding="utf-8"),
    }
    for k, v in parts.items():
        assert k in html, k
        html = html.replace(k, v)
    assert "__" not in html.split("<title>")[1].split("</title>")[0]
    out = ROOT / "index.html"
    out.write_text(html, encoding="utf-8")
    print("built", out, round(out.stat().st_size / 1024, 1), "KB")


if __name__ == "__main__":
    main()
