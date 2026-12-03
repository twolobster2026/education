/* 判分引擎回归测试：node test_grader.js */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const G = require("./src/grader.js");

const data = JSON.parse(fs.readFileSync(path.join(__dirname, "src", "data.json"), "utf8"));
const by = {};
data.words.forEach((w) => (by[w.w] = w));

let n = 0;
function t(name, fn) {
  fn();
  n++;
  console.log("  ok  " + name);
}

t("大小写/空格不敏感", () => {
  assert.equal(G.judge(by.burst, "p", "  BURST ").ok, true);
});

t("斜杠并列两种写法都算对", () => {
  assert.equal(G.judge(by.forecast, "p", "forecast").ok, true);
  assert.equal(G.judge(by.forecast, "p", "forecasted").ok, true);
  assert.equal(G.judge(by.be, "p", "were").ok, true);
  assert.equal(G.judge(by.be, "p", "was").ok, true);
});

t("空答案判为没填", () => {
  const r = G.judge(by.cut, "p", "   ");
  assert.equal(r.ok, false);
  assert.equal(r.err, "empty");
});

t("串形：begin 的过去式填成过去分词", () => {
  const r = G.judge(by.begin, "p", "begun");
  assert.equal(r.ok, false);
  assert.equal(r.err, "form");
  assert.equal(r.other, "过去分词");
});

t("串形：ABB 组过去分词填成过去式之外的形式", () => {
  const r = G.judge(by.speak, "pp", "spoke");
  assert.equal(r.ok, false);
  assert.equal(r.err, "form");
});

t("漏双写：runing", () => {
  const r = G.judge(by.run, "ing", "runing");
  assert.equal(r.ok, false);
  assert.equal(r.err, "dbl-miss");
});

t("多双写：burstting", () => {
  const r = G.judge(by.burst, "ing", "burstting");
  assert.equal(r.ok, false);
  assert.equal(r.err, "dbl-add");
});

t("普通拼写错误", () => {
  const r = G.judge(by.begin, "p", "beggan");
  assert.equal(r.ok, false);
  assert.equal(r.err, "spell");
});

t("lie 的现在分词 lying 不误判双写", () => {
  assert.equal(G.isDoubling(by.lie), false);
  assert.equal(G.judge(by.lie, "ing", "lying").ok, true);
});

t("双写表 18 词与主表推导一致", () => {
  const derived = data.words.filter((w) => G.isDoubling(w)).map((w) => w.w).sort();
  assert.deepEqual(derived, data.doubling.main.map((d) => d.w).sort());
  assert.equal(derived.length, 18);
});

t("考点总数 539", () => {
  const total = data.words.reduce((s, w) => s + G.pointCount(w), 0);
  assert.equal(total, 539);
  assert.equal(G.pointCount(by.must), 0);
  assert.equal(G.pointCount(by.can), 1);
});

t("539 个考点的标准答案全部自判为对", () => {
  let cnt = 0;
  data.words.forEach((w) => {
    G.formsOf(w).forEach((it) => {
      /* 每个并列变体单独提交都要判对 */
      it.answer.split("/").forEach((v) => {
        const r = G.judge(w, it.f, v);
        assert.equal(r.ok, true, w.w + " " + it.f + " -> " + v);
        cnt++;
      });
    });
  });
  assert.ok(cnt >= 539);
  console.log("      覆盖 " + cnt + " 个可提交答案");
});

t("脏输入不抛异常", () => {
  ["", " ", null, undefined, "a/b/c", "123", "running\n", "  Was / Were "].forEach((v) => {
    G.judge(by.be, "p", v);
  });
});

console.log("\n" + n + " 组测试全部通过");
