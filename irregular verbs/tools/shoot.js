/* 用 CDP 以 390x844 手机视口跑一遍主要界面并截图。node tools/shoot.js */
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");

const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PORT = 9333;
const ROOT = path.resolve(__dirname, "..");
const W = parseInt(process.env.W || "390", 10);
const H = parseInt(process.env.H || "844", 10);
const OUT = path.join(ROOT, ".shot", process.env.TAG || "");
const URL = "file:///" + path.join(ROOT, "index.html").replace(/\\/g, "/");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "iv-shot-"));
  const chrome = spawn(CHROME, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
    "--no-default-browser-check", "--disable-extensions", "--mute-audio",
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
  if (!target) throw new Error("Chrome 未就绪");

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));

  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
      return;
    }
    if (m.method === "Runtime.exceptionThrown") {
      errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    }
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") {
      errors.push(m.params.args.map((a) => a.value || a.description).join(" "));
    }
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const i = ++id;
      pending.set(i, { res, rej });
      ws.send(JSON.stringify({ id: i, method, params }));
    });

  const evalJS = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + " " + (r.exceptionDetails.exception?.description || ""));
    return r.result.value;
  };
  const shot = async (name, full = false) => {
    const r = await send("Page.captureScreenshot", {
      format: "png", captureBeyondViewport: full, fromSurface: true,
    });
    const f = path.join(OUT, name);
    fs.writeFileSync(f, Buffer.from(r.data, "base64"));
    console.log("  shot", name);
  };
  const click = async (sel) => {
    const ok = await evalJS(`(function(){var e=document.querySelector(${JSON.stringify(sel)});if(!e)return false;e.click();return true;})()`);
    if (!ok) throw new Error("找不到元素 " + sel);
    await sleep(220);
  };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: W, height: H, deviceScaleFactor: 2, mobile: true,
    screenWidth: W, screenHeight: H, screenOrientation: { angle: 0, type: "portraitPrimary" },
  });
  await send("Page.navigate", { url: URL });
  await sleep(1000);

  const title = await evalJS("document.title");
  const size = await evalJS("document.documentElement.scrollWidth + 'x' + window.innerHeight");
  console.log("title:", title, "width x innerHeight:", size);

  await shot("01-home.png");

  // 开一组 5 题的全形式
  await click('[data-act="count"][data-count="5"]');
  await click('[data-act="start"]');
  await shot("02-quiz.png");

  // 错答
  await evalJS(`(function(){document.querySelectorAll('[data-f]').forEach(function(i){i.value='xxx';i.dispatchEvent(new Event('input',{bubbles:true}))});})()`);
  await click('[data-act="submit"]');
  await shot("03-quiz-checked.png");

  // 做完剩下 4 题（错答），走到结果页
  for (let i = 0; i < 5; i++) {
    const st = await evalJS("!!document.querySelector('[data-act=next]')");
    if (!st) break;
    await click("[data-act=next]");
    const again = await evalJS("!!document.querySelector('[data-act=submit]')");
    if (again) {
      await evalJS(`(function(){document.querySelectorAll('[data-f]').forEach(function(i){i.value='yyy'});})()`);
      await click("[data-act=submit]");
    }
  }
  await shot("04-result.png");

  // 回首页 → 词表
  await click('[data-act="home"]');
  await click('[data-act="tab"][data-tab="browse"]');
  await sleep(150);
  await shot("05-browse.png");
  await evalJS("(function(){var e=document.querySelector('.wrow[data-t=\"ABB\"]');if(e)window.scrollTo(0,e.getBoundingClientRect().top+window.scrollY-64)})()");
  await sleep(250);
  await shot("06-browse-list.png");
  await evalJS("(function(){var e=document.querySelector('.wrow[data-t=\"ABC\"]');if(e)window.scrollTo(0,e.getBoundingClientRect().top+window.scrollY-64)})()");
  await sleep(250);
  await shot("06c-browse-abc.png");
  await evalJS("window.scrollTo(0, 0)");
  await click('[data-act="btype"][data-type="ABB"]');
  await shot("06b-browse-abb.png");
  await click('[data-act="btype"][data-type="全部"]');

  // 双写筛选
  await click('[data-act="btype"][data-type="双写"]');
  await shot("07-doubling.png");

  // 错题本
  await click('[data-act="tab"][data-tab="wrong"]');
  await sleep(150);
  await shot("08-wrong.png");

  // 统计
  await click('[data-act="tab"][data-tab="stats"]');
  await sleep(150);
  await shot("09-stats.png");

  // 学习者面板
  await click('[data-act="who"]');
  await shot("11-who.png");
  await evalJS("document.getElementById('newuser').value='小明'");
  await click('[data-act="add-user"]');
  await shot("12-who-added.png");
  await sleep(2000);
  await click('[data-act="who"]');
  await click('[data-act="rename"]');
  await shot("13-who-rename.png");
  await click('[data-act="rename-cancel"]');
  await click('[data-act="who-close"]');

  // 单形式模式首页
  await click('[data-act="tab"][data-tab="home"]');
  await click('[data-act="mode"][data-mode="single"]');
  await shot("10-home-single.png");

  // 滚到底，确认最后一项没被底部按钮挡住
  await evalJS("window.scrollTo(0, document.body.scrollHeight)");
  await sleep(200);
  const bottomGap = await evalJS(
    "(function(){var last=document.querySelector('.row-sw')||document.querySelector('.note');" +
    "var bar=document.querySelector('.actbar');if(!last||!bar)return null;" +
    "var r=last.getBoundingClientRect(),b=bar.getBoundingClientRect();" +
    "var tab=document.querySelector('.tabbar');var t=tab?tab.getBoundingClientRect():null;" +
    "return {lastBottom:Math.round(r.bottom),barTop:Math.round(b.top),tabTop:t?Math.round(t.top):null}})()"
  );
  console.log("底部间距:", JSON.stringify(bottomGap));

  // 横向溢出检查
  const overflow = await evalJS(
    "Array.from(document.querySelectorAll('*')).filter(function(e){return e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflowX==='visible'}).slice(0,5).map(function(e){return e.tagName+'.'+e.className})"
  );
  console.log("横向溢出候选:", JSON.stringify(overflow));
  console.log("页面错误:", errors.length ? errors : "无");

  ws.close();
  chrome.kill();
  await sleep(300);
  try { fs.rmSync(userData, { recursive: true, force: true }); } catch (e) {}
}

main().catch((e) => {
  console.error("FAILED", e.message);
  process.exit(1);
});
