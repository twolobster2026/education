/* 判分引擎：纯函数，不依赖 DOM，可单独在 node 里跑测试 */
(function (global) {
  "use strict";

  var FORMS = ["p", "pp", "s3", "ing"];
  var LABEL = {
    p: "过去式",
    pp: "过去分词",
    s3: "第三人称单数",
    ing: "现在分词",
  };
  var SHORT = { p: "过去式", pp: "过去分词", s3: "三单", ing: "现在分词" };

  function norm(s) {
    return String(s == null ? "" : s)
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function variants(v) {
    return String(v || "")
      .split("/")
      .map(norm)
      .filter(Boolean);
  }

  /* 该词全部有效的考查形式 */
  function formsOf(word) {
    var out = [];
    for (var i = 0; i < FORMS.length; i++) {
      var f = FORMS[i];
      if (word[f]) out.push({ f: f, label: LABEL[f], short: SHORT[f], answer: word[f] });
    }
    return out;
  }

  function pointCount(word) {
    return formsOf(word).length;
  }

  /* 双写判定：现在分词 = 原型 + 末辅音 + ing */
  function isDoubling(word) {
    var ing = word.ing;
    return !!ing && ing.length > 4 && ing.slice(0, -3) === word.w + word.w.slice(-1);
  }

  /* 判一个考点。返回 {ok, err, expect, other} */
  function judge(word, form, raw) {
    var expect = word[form] || "";
    var got = norm(raw);
    var ans = variants(expect);

    if (!got) return { ok: false, err: "empty", expect: expect };
    if (ans.indexOf(got) !== -1) return { ok: true, err: "", expect: expect };

    /* 写成同词另一个形式（串形） */
    for (var i = 0; i < FORMS.length; i++) {
      var f = FORMS[i];
      if (f === form || !word[f]) continue;
      if (variants(word[f]).indexOf(got) !== -1) {
        return { ok: false, err: "form", expect: expect, other: LABEL[f] };
      }
    }

    /* 双写错：漏写 / 多写 */
    if (form === "ing") {
      var base = word.w;
      var single = base + "ing";
      var double = base + base.slice(-1) + "ing";
      if (isDoubling(word)) {
        if (got === single) return { ok: false, err: "dbl-miss", expect: expect };
      } else if (got === double) {
        return { ok: false, err: "dbl-add", expect: expect };
      }
    }

    /* 过去式/过去分词写成了对方的变形（含 -ed/-t 变体） */
    if ((form === "p" || form === "pp") && word[form === "p" ? "pp" : "p"]) {
      var sib = word[form === "p" ? "pp" : "p"];
      if (got === norm(sib)) {
        return { ok: false, err: "form", expect: expect, other: LABEL[form === "p" ? "pp" : "p"] };
      }
    }

    return { ok: false, err: "spell", expect: expect };
  }

  var ERR_TEXT = {
    empty: "没填",
    form: "形式串了",
    "dbl-miss": "漏双写",
    "dbl-add": "多双写",
    spell: "拼写错",
    look: "看了答案",
  };

  var G = {
    FORMS: FORMS,
    LABEL: LABEL,
    SHORT: SHORT,
    ERR_TEXT: ERR_TEXT,
    norm: norm,
    variants: variants,
    formsOf: formsOf,
    pointCount: pointCount,
    isDoubling: isDoubling,
    judge: judge,
  };

  global.G = G;
  if (typeof module !== "undefined" && module.exports) module.exports = G;
})(typeof window !== "undefined" ? window : globalThis);
