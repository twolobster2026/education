/* 端到端验收：node tools/e2e.js */
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");
const assert = require("assert");

const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9334;
const ROOT = path.resolve(__dirname, "..");
const URL = "file:///" + path.join(ROOT, "index.html").replace(/\\/g, "/");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "iv-e2e-"));
  const chrome = spawn(CHROME, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
    "--remote-debugging-port=" + PORT, "--user-data-dir=" + userData, "about:blank",
  ], { stdio: "ignore" });

  let target = null;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" });
      target = await r.json();
      if (target.webSocketDebuggerUrl) break;
    } catch (e) {}
    await sleep(250);
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));

  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id);
      pending.delete(m.id);
      m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result);
    }
    if (m.method === "Page.javascriptDialogOpening") {
      send("Page.handleJavaScriptDialog", { accept: true }).catch(function () {});
    }
    if (m.method === "Runtime.exceptionThrown") {
      errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    }
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const i = ++id;
      pending.set(i, { res, rej });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const js = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const click = async (sel) => {
    const ok = await js(`(function(){var e=document.querySelector(${JSON.stringify(sel)});if(!e)return false;e.click();return true})()`);
    assert.ok(ok, "找不到 " + sel);
    await sleep(120);
  };
  const text = (sel) => js(`(document.querySelector(${JSON.stringify(sel)})||{}).textContent||''`);
  const count = (sel) => js(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
  const nav = async () => {
    await send("Page.navigate", { url: URL });
    for (let i = 0; i < 40; i++) {
      await sleep(150);
      try {
        if (await js("document.readyState === 'complete' && !!window.__DATA__ && !!document.querySelector('#app .view, #app .tabbar')")) return;
      } catch (e) {}
    }
    throw new Error("页面未就绪");
  };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 390, height: 844, deviceScaleFactor: 1, mobile: true, screenWidth: 390, screenHeight: 844,
  });
  await nav();
  await js("localStorage.clear()");
  await nav();
  let n = 0;
  const ok = (name) => { n++; console.log("  ok  " + name); };

  /* ---- 1. 数据完整性 ---- */
  const meta = await js("JSON.stringify(window.__DATA__.meta)");
  const M = JSON.parse(meta);
  assert.equal(M.words, 130);
  assert.equal(M.points, 507);
  assert.equal(M.doubling, 39);
  ok("数据：130 词 / 507 考点 / 39 双写");

  /* ---- 2. 双写专项 ---- */
  const pool = await js(`(function(){var p=window.__ivDebug.doublingPool();return {
    n:p.length,
    dbl:p.filter(function(x){return x.tag==='双写'}).length,
    plain:p.filter(function(x){return x.tag==='不双写'}).length,
    bad:p.filter(function(x){return x.tag==='双写'&&x.word.ing!==x.word.w+x.word.w.slice(-1)+'ing'}).map(function(x){return x.word.w})
  }})()`);
  assert.equal(pool.n, 148, "双写池应为 39 双写 + 109 不双写（4 个情态动词无现在分词）");
  assert.equal(pool.dbl, 39);
  assert.equal(pool.plain, 109);
  assert.deepEqual(pool.bad, [], "双写池里有拼写不符的：" + pool.bad.join(","));
  ok("双写池：39 双写 + 113 干扰，全部符合双写规则");

  await click('[data-act="mode"][data-mode="dbl"]');
  await click('[data-act="count"][data-count="10"]');
  await click('[data-act="start"]');
  assert.equal(await count('[data-f="ing"]'), 1, "双写题只能有一个空");
  assert.equal(await count('[data-f="p"]'), 0);

  const seen = [];
  for (let i = 0; i < 10; i++) {
    const w = (await text(".qword")).trim();
    const ing = await js(`(function(){var d=window.__DATA__;var x=d.words.filter(function(v){return v.w===${JSON.stringify(w)}})[0];
      if(x) return x.ing; return ${JSON.stringify(w)} + ${JSON.stringify(w)}.slice(-1) + 'ing';})()`);
    seen.push(w);
    await js(`(function(){var i=document.querySelector('[data-f="ing"]');i.value=${JSON.stringify(ing)};i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
    await click('[data-act="submit"]');
    assert.equal(await count(".frow.ok"), 1, w + " 应判对，实际答案 " + ing);
    await click('[data-act="next"]');
  }
  const score1 = (await text(".ring .num")).trim();
  assert.ok(score1.indexOf("100") === 0, "双写全对应为 100%，实际 " + score1);
  const doublingSeen = await js(`(function(){var d=window.__DATA__;var m={};d.doubling.main.forEach(function(x){m[x.w]=1});
    d.doubling.extra.forEach(function(x){m[x.w]=1});d.doubling.more.forEach(function(x){m[x.w]=1});
    var s=${JSON.stringify(seen)};return s.filter(function(w){return m[w]}).length})()`);
  ok("双写专项：10 题全对（本组抽到双写词 " + doublingSeen + " 个）");

  /* ---- 3. 看答案判定 ---- */
  await click('[data-act="home"]');
  await click('[data-act="mode"][data-mode="all"]');
  await click('[data-act="count"][data-count="5"]');
  await click('[data-act="start"]');
  await click('[data-act="look"]');
  const filled = await js("[].slice.call(document.querySelectorAll('[data-f]')).filter(function(i){return i.value}).length");
  assert.equal(filled, await count("[data-f]"), "看答案应填满所有空");
  await click('[data-act="submit"]');
  assert.equal(await count(".frow.look"), filled, "看答案的行应为 look 态");
  assert.equal(await count(".frow.ok"), 0);
  let guard2 = 0;
  while (guard2++ < 20) {
    if (await count(".ring")) break;
    if (await count('[data-act="submit"]')) {
      await js("document.querySelectorAll('[data-f]').forEach(function(i){i.value='zzz'})");
      await click('[data-act="submit"]');
      continue;
    }
    if (await count('[data-act="next"]')) {
      await click('[data-act="next"]');
      continue;
    }
    break;
  }
  const score2 = (await text(".ring .num")).trim();
  assert.ok(score2.indexOf("0") === 0, "看答案应记 0%，实际 " + score2);
  ok("看答案：填空正确但按未掌握记 0%");

  /* ---- 4. 错题本收录与连对移出 ---- */
  await click('[data-act="home"]');
  await click('[data-act="mode"][data-mode="all"]');
  await click('[data-act="count"][data-count="5"]');
  await click('[data-act="start"]');
  for (let i = 0; i < 5; i++) {
    await js("document.querySelectorAll('[data-f]').forEach(function(i){i.value='zzz'})");
    await click('[data-act="submit"]');
    await click('[data-act="next"]');
  }
  await click('[data-act="home"]');
  await click('[data-act="tab"][data-tab="wrong"]');
  const w1 = await count(".werr");
  assert.ok(w1 > 0, "错题本应有条目");
  ok("错题本：收录 " + w1 + " 条");

  // 连对两轮（错题全部复习，题量设为全部）
  await click('[data-act="tab"][data-tab="home"]');
  await click('[data-act="count"][data-count="0"]');
  await click('[data-act="tab"][data-tab="wrong"]');
  for (let round = 0; round < 2; round++) {
    await click('[data-act="start-wrong"]');
    const qn = await count(".qcard");
    assert.ok(qn >= 1, "应进入错题练习");
    let guard = 0;
    while (guard++ < 60) {
      const forms = await js("Array.from(document.querySelectorAll('[data-f]')).map(function(i){return i.getAttribute('data-f')})");
      for (const f of forms) {
        await js(`(function(){var w=document.querySelector('.qword').textContent.trim();
          var d=window.__DATA__;var x=d.words.filter(function(v){return v.w===w})[0];
          var i=document.querySelector('[data-f="${f}"]');
          i.value=x?String(x['${f}']).split('/')[0]:w+'${f}';i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
      }
      await click('[data-act="submit"]');
      if (!(await count('[data-act="next"]'))) break;
      await click('[data-act="next"]');
      if (await count('[data-act="home"]')) break;
    }
    await click('[data-act="home"]');
    await click('[data-act="tab"][data-tab="wrong"]');
  }
  const w2 = await count(".werr");
  assert.equal(w2, 0, "连对两轮后错题应清空，实际还剩 " + w2);
  ok("错题本：连续答对 2 次后自动移出");

  /* ---- 5. 搜索与分类筛选 ---- */
  await click('[data-act="tab"][data-tab="browse"]');
  await js("(function(){var i=document.getElementById('q');i.value='begin';i.dispatchEvent(new Event('input',{bubbles:true}))})()");
  assert.equal(await count(".wrow"), 1, "搜索 begin 应只剩 1 条");
  await js("(function(){var i=document.getElementById('q');i.value='';i.dispatchEvent(new Event('input',{bubbles:true}))})()");
  await click('[data-act="btype"][data-type="ABA"]');
  assert.equal(await count(".wgroup .wrow"), 4, "ABA 应有 4 条");
  await click('[data-act="btype"][data-type="双写"]');
  assert.equal(await count(".wgroup .wrow"), 39, "双写表应有 39 条");
  ok("词表：搜索、ABA 4 条、双写 39 条");

  /* ---- 6. 按型别出题 ---- */
  await click('[data-act="tab"][data-tab="home"]');
  await click('[data-act="mode"][data-mode="type"]');
  await click('[data-act="type"][data-type="ABA"]');
  await click('[data-act="count"][data-count="5"]');
  await click('[data-act="start"]');
  assert.equal(await text(".qmeta .pill"), "ABA");
  ok("按型别出题：只出 ABA");

  /* ---- 7. 多人记录隔离 ---- */
  await click('[data-act="quit"]');
  await click('[data-act="tab"][data-tab="stats"]');
  const myAnswered = (await text(".tiles .tile b")).trim();
  assert.ok(parseInt(myAnswered, 10) > 0, "当前成员应有答题记录");

  await click('[data-act="who"]');
  assert.equal(await count(".urow"), 1, "默认应只有 1 个成员");
  const firstName = (await text(".urow .umeta b")).trim();
  await js("document.getElementById('newuser').value='小明'");
  await click('[data-act="add-user"]');
  assert.equal((await text(".who .nm")).trim(), "小明", "添加后应自动切到新成员");
  assert.equal((await text(".tiles .tile b")).trim(), "0", "新成员应从 0 开始");

  await click('[data-act="tab"][data-tab="wrong"]');
  assert.equal(await count(".werr"), 0, "新成员的错题本应为空");

  /* 小明做一题，验证记录写入他自己的键 */
  await click('[data-act="tab"][data-tab="home"]');
  await click('[data-act="count"][data-count="5"]');
  await click('[data-act="start"]');
  await js("document.querySelectorAll('[data-f]').forEach(function(i){i.value='zzz';i.dispatchEvent(new Event('input',{bubbles:true}))})");
  await click('[data-act="submit"]');
  await click('[data-act="quit"]');
  const statKeys = await js("Object.keys(localStorage).filter(function(k){return /^iv_u_.*_stats$/.test(k)}).length");
  assert.equal(statKeys, 2, "两个成员应各有独立记录键");
  await click('[data-act="tab"][data-tab="stats"]');
  assert.ok(parseInt((await text(".tiles .tile b")).trim(), 10) > 0, "新成员答题后应有记录");
  await click('[data-act="tab"][data-tab="home"]');
  assert.ok(parseInt((await text(".today .n")).trim(), 10) > 0, "新成员今日题数应单独记账");
  await click('[data-act="tab"][data-tab="stats"]');
  ok("多人：新成员从零开始，记录写入自己的键");

  await click('[data-act="tab"][data-tab="stats"]');
  await click('[data-act="who"]');
  await click('[data-act="use-user"]');
  assert.equal((await text(".who .nm")).trim(), firstName, "应能切回原成员");
  assert.equal((await text(".tiles .tile b")).trim(), myAnswered, "切回后原记录应原样恢复");
  ok("多人：切回原成员，记录原样恢复");

  /* ---- 8. 改名与删除成员 ---- */
  await click('[data-act="who"]');
  await click('[data-act="rename"]');
  await js("(function(){var i=document.getElementById('rename-input');i.value='小刚';i.dispatchEvent(new Event('input',{bubbles:true}))})()");
  await click('[data-act="rename-save"]');
  assert.equal((await text(".who .nm")).trim(), "小刚", "改名后胶囊应更新");
  await click('[data-act="who"]');
  await click('[data-act="del-user"]');
  await sleep(300);
  assert.equal(await count(".urow"), 1, "删除后应只剩 1 个成员");
  const statKeys2 = await js("Object.keys(localStorage).filter(function(k){return /^iv_u_.*_stats$/.test(k)}).length");
  assert.equal(statKeys2, 1, "删除成员应一并清掉其记录");
  await click('[data-act="who-close"]');
  ok("多人：改名生效，删除成员连带清理记录");

  /* ---- 9. 刷新后数据持久化 ---- */
  await click('[data-act="tab"][data-tab="home"]');
  const before = await text(".today .n");
  assert.equal((await text(".who .nm")).trim(), "小刚", "刷新前应记住当前成员");
  await nav();
  const after = await text(".today .n");
  assert.equal(before, after, "刷新后今日题数应保留");
  assert.ok(parseInt(after, 10) > 0);
  assert.equal((await text(".who .nm")).trim(), "小刚", "刷新后应仍是上次的成员");
  ok("刷新后练习记录与当前成员都在（今日 " + after + " 题）");

  assert.equal(errors.length, 0, "页面报错：" + errors.join(" | "));
  console.log("\n" + n + " 项端到端验收全部通过");

  ws.close();
  chrome.kill();
  await sleep(300);
  try { fs.rmSync(userData, { recursive: true, force: true }); } catch (e) {}
}

main().catch((e) => {
  console.error("\nFAILED:", e.message);
  process.exit(1);
});
