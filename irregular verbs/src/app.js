(function () {
  "use strict";

  var DATA = window.__DATA__;
  var G = window.G;
  var WORDS = DATA.words;
  var BY = {};
  WORDS.forEach(function (w) { BY[w.w] = w; });

  var TYPES = ["AAA", "AAB", "ABA", "ABB", "ABC", "情态"];
  var TYPE_DESC = {
    AAA: "三形同体",
    AAB: "仅过去分词不同",
    ABA: "首尾同形",
    ABB: "过去式＝过去分词",
    ABC: "三形各异",
    "情态": "只有过去式",
  };
  var TYPE_NOTE = {
    AAA: "原型、过去式、过去分词完全一样，只需确认拼写",
    AAB: "原型与过去式同形，只有过去分词多出 -en，全表仅 beat",
    ABA: "原型与过去分词同形，记住过去式即可",
    ABB: "记一个变形就够，过去式直接兼作过去分词",
    ABC: "三种形式都不同，过去式和过去分词要分别记",
    "情态": "没有三单、现在分词和过去分词；must 连过去式都没有",
  };

  var K_USERS = "iv_users_v1";
  var LEGACY_STATS = "iv_stats_v2";
  var LEGACY_WRONG = "iv_wrong_v2";
  var app = document.getElementById("app");

  /* ---------------- 存储 ---------------- */
  function load(key, def) {
    try {
      var v = localStorage.getItem(key);
      return v ? JSON.parse(v) : def;
    } catch (e) {
      return def;
    }
  }
  function save(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }
  function raw(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  /* 每个成员一套独立记录，键里带成员 id */
  function uStatsKey(id) { return "iv_u_" + id + "_stats"; }
  function uWrongKey(id) { return "iv_u_" + id + "_wrong"; }

  function uid() {
    return "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function blankStats() {
    return { answered: 0, correct: 0, byForm: {}, byType: {}, days: {}, sessions: 0 };
  }
  function fetchStats(id) {
    var s = load(uStatsKey(id), null) || blankStats();
    s.answered = s.answered || 0;
    s.correct = s.correct || 0;
    s.byForm = s.byForm || {};
    s.byType = s.byType || {};
    s.days = s.days || {};
    s.sessions = s.sessions || 0;
    return s;
  }
  function fetchWrong(id) {
    return load(uWrongKey(id), {}) || {};
  }

  var store = load(K_USERS, null);
  if (!store || !store.list || !store.list.length) {
    var firstId = uid();
    store = { list: [{ id: firstId, name: "我", ts: Date.now() }], cur: firstId };
    /* 旧版是单用户存法，把已有记录接到第一个成员名下；旧键保留作备份 */
    var oldStats = raw(LEGACY_STATS);
    var oldWrong = raw(LEGACY_WRONG);
    if (oldStats) { try { localStorage.setItem(uStatsKey(firstId), oldStats); } catch (e) {} }
    if (oldWrong) { try { localStorage.setItem(uWrongKey(firstId), oldWrong); } catch (e) {} }
    save(K_USERS, store);
  }
  if (!store.list.some(function (u) { return u.id === store.cur; })) store.cur = store.list[0].id;

  function curUser() {
    for (var i = 0; i < store.list.length; i++) {
      if (store.list[i].id === store.cur) return store.list[i];
    }
    return store.list[0];
  }

  var stats = fetchStats(store.cur);
  var wrongBook = fetchWrong(store.cur);

  function persist() {
    save(uStatsKey(store.cur), stats);
  }
  function persistWrong() {
    save(uWrongKey(store.cur), wrongBook);
  }

  /* ---------------- 成员 ---------------- */
  var AVA = ["#2b6b54", "#8a5527", "#5d4a86", "#8d3b49", "#42566f", "#86601a", "#2f6370", "#7a4a2f"];

  function avaColor(name) {
    var s = 0;
    for (var i = 0; i < name.length; i++) s += name.charCodeAt(i) * (i + 1);
    return AVA[s % AVA.length];
  }
  function initial(name) {
    var t = String(name || "").trim();
    return t ? t.charAt(0).toUpperCase() : "?";
  }
  function cleanName(v) {
    return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, 12);
  }
  function hasName(name, exceptId) {
    return store.list.some(function (u) { return u.id !== exceptId && u.name === name; });
  }
  function addUser(name) {
    name = cleanName(name);
    if (!name) { toast("先写个名字"); return false; }
    if (hasName(name)) { toast("已经有同名的成员"); return false; }
    persist();
    persistWrong();
    var u = { id: uid(), name: name, ts: Date.now() };
    store.list.push(u);
    store.cur = u.id;
    save(K_USERS, store);
    stats = blankStats();
    wrongBook = {};
    return true;
  }
  function useUser(id) {
    if (id === store.cur) return;
    persist();
    persistWrong();
    store.cur = id;
    save(K_USERS, store);
    stats = fetchStats(id);
    wrongBook = fetchWrong(id);
  }
  function renameUser(id, name) {
    name = cleanName(name);
    if (!name) { toast("名字不能为空"); return false; }
    if (hasName(name, id)) { toast("已经有同名的成员"); return false; }
    for (var i = 0; i < store.list.length; i++) {
      if (store.list[i].id === id) store.list[i].name = name;
    }
    save(K_USERS, store);
    return true;
  }
  function delUser(id) {
    if (store.list.length <= 1 || id === store.cur) return;
    store.list = store.list.filter(function (u) { return u.id !== id; });
    save(K_USERS, store);
    try {
      localStorage.removeItem(uStatsKey(id));
      localStorage.removeItem(uWrongKey(id));
    } catch (e) {}
  }
  function userSummary(id) {
    var s = fetchStats(id);
    var wb = fetchWrong(id);
    var d = s.days[dayKey()] || { a: 0, c: 0 };
    return {
      answered: s.answered,
      rate: pct(s.correct, s.answered),
      today: d.a || 0,
      wrong: Object.keys(wb).length,
    };
  }

  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function dayKey(d) {
    d = d || new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function today() {
    var k = dayKey();
    if (!stats.days[k]) stats.days[k] = { a: 0, c: 0 };
    return stats.days[k];
  }
  function wrongCount() { return Object.keys(wrongBook).length; }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pct(a, b) { return b ? Math.round((a / b) * 100) : 0; }
  function shuffle(arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /* ---------------- 状态 ---------------- */
  var S = {
    screen: "main",
    tab: "home",
    mode: "all",
    form: "p",
    type: "ABB",
    count: 10,
    allowLook: true,
    quiz: null,
    bq: "",
    btype: "全部",
    who: false,
    renaming: false,
  };

  /* ---------------- 题目池 ---------------- */
  function wordOf(w) { return BY[w] || null; }

  /* 双写专项：39 个双写词 + 等量不双写干扰词 */
  function doublingPool() {
    var dbl = [];
    ["main", "extra", "more"].forEach(function (g) {
      DATA.doubling[g].forEach(function (d) {
        var base = BY[d.w];
        dbl.push({
          word: base || { w: d.w, ing: d.ing, cn: d.cn, type: "双写" },
          forms: ["ing"],
          tag: "双写",
        });
      });
    });
    var plain = [];
    WORDS.forEach(function (w) {
      if (w.ing && !G.isDoubling(w)) plain.push({ word: w, forms: ["ing"], tag: "不双写" });
    });
    shuffle(plain);
    var out = [];
    for (var i = 0; i < dbl.length; i++) {
      out.push(dbl[i]);
      if (plain[i]) out.push(plain[i]);
    }
    for (var j = dbl.length; j < plain.length; j++) out.push(plain[j]);
    return out;
  }

  function buildPool(mode) {
    var out = [];
    if (mode === "all") {
      WORDS.forEach(function (w) {
        var fs = G.formsOf(w).map(function (x) { return x.f; });
        if (fs.length) out.push({ word: w, forms: fs, tag: w.type });
      });
    } else if (mode === "single") {
      WORDS.forEach(function (w) {
        if (w[S.form]) out.push({ word: w, forms: [S.form], tag: w.type });
      });
    } else if (mode === "type") {
      WORDS.forEach(function (w) {
        if (w.type !== S.type) return;
        var fs = G.formsOf(w).map(function (x) { return x.f; });
        if (fs.length) out.push({ word: w, forms: fs, tag: w.type });
      });
    } else if (mode === "dbl") {
      out = doublingPool();
    } else if (mode === "wrong") {
      Object.keys(wrongBook).forEach(function (k) {
        var e = wrongBook[k];
        var w = BY[e.w] || { w: e.w, cn: e.cn, type: "双写" };
        var obj = { w: w.w, cn: e.cn, type: w.type || "双写", dbl: w.dbl };
        obj[e.f] = e.ans;
        out.push({ word: obj, forms: [e.f], tag: "错题" });
      });
    }
    return out;
  }

  function currentCount() {
    var pool = buildPool(S.mode);
    if (S.count === 0) return pool.length;
    return Math.min(S.count, pool.length);
  }

  /* ---------------- 开练 ---------------- */
  function startQuiz(mode) {
    S.mode = mode || S.mode;
    var pool = buildPool(S.mode);
    if (!pool.length) {
      toast(S.mode === "wrong" ? "错题本是空的，先去练几组" : "这里没有可练的题");
      return;
    }
    shuffle(pool);
    var n = S.count === 0 ? pool.length : Math.min(S.count, pool.length);
    S.quiz = {
      mode: S.mode,
      qs: pool.slice(0, n),
      i: 0,
      answers: [],
      draft: {},
      checked: false,
      looked: false,
      started: Date.now(),
    };
    S.screen = "quiz";
    render();
    window.scrollTo(0, 0);
  }

  function curQ() { return S.quiz.qs[S.quiz.i]; }

  /* ---------------- 判分记录 ---------------- */
  function addWrong(word, f, ans, cn) {
    var k = word.w + "|" + f;
    var e = wrongBook[k] || { w: word.w, f: f, cn: cn, ans: ans, miss: 0, hit: 0, ts: 0 };
    e.miss++;
    e.hit = 0;
    e.ts = Date.now();
    wrongBook[k] = e;
  }

  function hitWrong(word, f) {
    var k = word.w + "|" + f;
    var e = wrongBook[k];
    if (!e) return;
    e.hit = (e.hit || 0) + 1;
    if (e.hit >= 2) delete wrongBook[k];
  }

  function record(word, f, ok) {
    stats.answered++;
    if (ok) stats.correct++;
    var key = f;
    if (!stats.byForm[key]) stats.byForm[key] = { a: 0, c: 0 };
    stats.byForm[key].a++;
    if (ok) stats.byForm[key].c++;

    var t = word.type || "双写";
    if (!stats.byType[t]) stats.byType[t] = { a: 0, c: 0 };
    stats.byType[t].a++;
    if (ok) stats.byType[t].c++;

    var d = today();
    d.a++;
    if (ok) d.c++;
  }

  /* ---------------- 提交 ---------------- */
  function submitQuiz() {
    var q = curQ();
    var qz = S.quiz;
    if (qz.checked) return;

    var vals = {};
    var filled = 0;
    q.forms.forEach(function (f) {
      var el = document.getElementById("f_" + f);
      var v = el ? el.value : "";
      vals[f] = v;
      if (v.trim()) filled++;
    });
    if (!filled) {
      toast("还没写答案");
      return;
    }

    var res = {};
    var anyWrong = false;
    q.forms.forEach(function (f) {
      var r = G.judge(q.word, f, vals[f]);
      r.raw = vals[f];
      if (qz.looked) {
        r.ok = false;
        r.err = "look";
      }
      res[f] = r;
      if (!r.ok) anyWrong = true;

      record(q.word, f, r.ok);
      if (r.ok) hitWrong(q.word, f);
      else addWrong(q.word, f, q.word[f], q.word.cn);
    });

    qz.answers.push({ q: q, res: res, looked: qz.looked });
    qz.checked = true;
    qz.correct = !anyWrong;
    persist();
    persistWrong();
    render();
  }

  function nextQ() {
    var qz = S.quiz;
    if (qz.i + 1 >= qz.qs.length) {
      stats.sessions++;
      persist();
      S.screen = "result";
      render();
      window.scrollTo(0, 0);
      return;
    }
    qz.i++;
    qz.checked = false;
    qz.looked = false;
    qz.draft = {};
    render();
    window.scrollTo(0, 0);
  }

  function lookAnswer() {
    var q = curQ();
    var qz = S.quiz;
    q.forms.forEach(function (f) {
      qz.draft[f] = String(q.word[f]).split("/")[0];
    });
    qz.looked = true;
    render();
    toast("已填入答案，本题记为「看答案」");
  }

  /* ---------------- 视图：首页 ---------------- */
  var MODE_NAME = { all: "全形式", single: "单形式", dbl: "双写", type: "按型别", wrong: "错题本" };

  function modeDesc() {
    if (S.mode === "all") return "给出原型，一次写出四个形式（推荐）";
    if (S.mode === "single") return "只考一种形式，适合集中突破";
    if (S.mode === "dbl") return "现在分词要不要双写，混入一半不需要双写的词";
    if (S.mode === "type") return "同一变形规律集中练，适合整组过一遍";
    var c = wrongCount();
    return c ? "共 " + c + " 条，每个形式连续答对 2 次自动移出" : "还没有错题，练习中答错的形式会自动收进来";
  }

  /* ---------------- 成员：胶囊与面板 ---------------- */
  function whoPill() {
    var u = curUser();
    return '<button class="who" data-act="who" aria-label="切换学习者">' +
      '<span class="ava" style="background:' + avaColor(u.name) + '">' + esc(initial(u.name)) + "</span>" +
      '<span class="nm">' + esc(u.name) + "</span>" +
      '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" ' +
      'stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>';
  }

  function whoSheet() {
    var h = '<div class="mask" data-act="who-close"></div>' +
      '<div class="sheet" role="dialog" aria-label="学习者">' +
      '<div class="sh-head"><h2>学习者</h2>' +
      '<button class="icon-btn" data-act="who-close" aria-label="关闭">✕</button></div>' +
      '<p class="sh-sub">练习记录按成员分开保存，只在这台设备上。</p>' +
      '<div class="ulist">';

    store.list.forEach(function (u) {
      var on = u.id === store.cur;
      var sum = userSummary(u.id);
      h += '<div class="urow' + (on ? " on" : "") + '">' +
        '<span class="ava" style="background:' + avaColor(u.name) + '">' + esc(initial(u.name)) + "</span>";
      if (on && S.renaming) {
        h += '<div class="uedit"><input id="rename-input" class="uinput" maxlength="12" value="' + esc(u.name) + '" ' +
          'autocomplete="off" autocapitalize="off"><div class="ubtns">' +
          '<button class="ubtn" data-act="rename-save">保存</button>' +
          '<button class="ubtn ghost" data-act="rename-cancel">取消</button></div></div>';
      } else {
        h += '<span class="umeta"><b>' + esc(u.name) + "</b><small>" +
          (sum.answered
            ? "累计 " + sum.answered + " 题 · 正确率 " + sum.rate + "% · 今日 " + sum.today + " 题 · 错题 " + sum.wrong
            : "还没有练习记录") + "</small></span>";
        if (on) {
          h += '<button class="ubtn" data-act="rename">改名</button>';
        } else {
          h += '<button class="ubtn" data-act="use-user" data-id="' + u.id + '">切换</button>' +
            '<button class="udel" data-act="del-user" data-id="' + u.id + '" aria-label="删除该成员">×</button>';
        }
      }
      h += "</div>";
    });

    h += "</div>";
    h += '<div class="uadd"><input id="newuser" class="uinput" maxlength="12" ' +
      'placeholder="新成员名字，如「小明」" autocomplete="off" autocapitalize="off">' +
      '<button class="ubtn main" data-act="add-user">添加</button></div>';
    h += '<div class="sh-note">添加后自动切到新成员，记录互不影响。删除成员会一并删掉他的记录。</div>';
    h += "</div>";
    return h;
  }

  function viewHome() {
    var t = today();
    var dblTotal = DATA.doubling.main.length + DATA.doubling.extra.length + DATA.doubling.more.length;
    var wc = wrongCount();
    var n = currentCount();
    var h = '<div class="view">';

    h += '<div class="top"><div class="toprow"><div class="grow">' +
      "<h1>不规则动词</h1><p>138 词 · <span class=\"kbd\">539</span> 个考点 · 按变形规律分组</p></div>" +
      whoPill() + "</div></div>";

    h += '<div class="today"><div><div class="n">' + t.a + '</div><div class="t">今日已练（题）</div></div>' +
      '<div class="sp"></div><div class="mini">今日正确率<br><b>' + (t.a ? pct(t.c, t.a) + "%" : "—") + "</b></div></div>";

    h += '<div class="sec-title"><h3>练习模式</h3><span>选一种</span></div>';
    h += '<div class="mode-grid">';
    ["all", "single", "dbl", "type", "wrong"].forEach(function (m) {
      h += '<button class="chip' + (S.mode === m ? " on" : "") + '" data-act="mode" data-mode="' + m + '">' +
        MODE_NAME[m] + (m === "wrong" && wc ? "<em>" + wc + "</em>" : "") + "</button>";
    });
    h += "</div>";
    h += '<div class="mode-desc">' + modeDesc() + "</div>";

    /* 参数区 */
    if (S.mode === "single") {
      h += '<div class="sec-title"><h3>考哪一种形式</h3></div><div class="param-grid two">';
      G.FORMS.forEach(function (f) {
        h += '<button class="chip' + (S.form === f ? " on" : "") + '" data-act="form" data-form="' + f + '">' +
          G.LABEL[f] + "</button>";
      });
      h += "</div>";
    } else if (S.mode === "type") {
      h += '<div class="sec-title"><h3>选型别</h3><span>条数</span></div><div class="param-grid">';
      TYPES.forEach(function (tp) {
        var c = WORDS.filter(function (w) { return w.type === tp; }).length;
        h += '<button class="chip' + (S.type === tp ? " on" : "") + '" data-act="type" data-type="' + tp + '">' +
          tp + "<em>" + c + "</em></button>";
      });
      h += "</div>";
    } else if (S.mode === "dbl") {
      h += '<div class="qtip mt12">双写三条同时成立：单个辅音字母结尾（x/w/y 不算）· 前面紧挨一个元音 · 该音节重读。题目里混了一半不需要双写的词，别一律双写。</div>';
      h += '<div class="note mt8">双写词共 ' + dblTotal + " 个，其中主表 138 词内 18 个。</div>";
    } else if (S.mode === "wrong") {
      if (!wc) {
        h += '<div class="empty"><span class="big">✓</span>错题本是空的。<br>练习中答错的形式会自动收进来。</div>';
      } else {
        var missSum = 0;
        Object.keys(wrongBook).forEach(function (k) { missSum += wrongBook[k].miss || 0; });
        h += '<div class="note mt12">' + wc + " 个形式待巩固，累计答错 " + missSum + " 次。每个形式连续答对 2 次后自动移出。</div>";
      }
    }

    /* 题量 */
    h += '<div class="sec-title"><h3>本组题量</h3><span>共 ' + buildPool(S.mode).length + " 题可选</span></div><div class=\"chips\">";
    [5, 10, 20, 0].forEach(function (c) {
      h += '<button class="chip' + (S.count === c ? " on" : "") + '" data-act="count" data-count="' + c + '">' +
        (c === 0 ? "全部" : c + " 题") + "</button>";
    });
    h += "</div>";

    /* 看答案开关 */
    h += '<div class="mt16"><button class="row-sw" data-act="toggle-look" style="width:100%;text-align:left">' +
      '<span class="txt"><b>允许看答案</b><small>' + (S.allowLook ? "答题时可以点「看答案」，该题记为未掌握" : "关闭后只能提交，适合自测") + "</small></span>" +
      '<span class="sw' + (S.allowLook ? " on" : "") + '"></span></button></div>';

    h += '<div class="note mt16">斜杠并列的两种写法都算对：forecast / forecasted、was / were。判分忽略大小写和首尾空格。</div>';

    h += '<div class="sec-title"><h3>小贴士</h3></div>';
    h += '<ul class="tips">' +
      "<li>先默写再对答案，比直接翻词表记得牢。</li>" +
      "<li>双写题混了一半不需要双写的词，先判断再下笔。</li>" +
      "<li>错题每连续答对 2 次才移出，避免刚记住就清掉。</li>" +
      "</ul>";

    h += '<div class="actbar"><button class="btn btn-main" data-act="start">开始练习' +
      (n ? " · " + n + " 题" : "") + "</button></div>";
    return h + "</div>";
  }

  /* ---------------- 视图：答题 ---------------- */
  function viewQuiz() {
    var qz = S.quiz;
    var q = curQ();
    var total = qz.qs.length;
    var okN = 0, noN = 0;
    qz.answers.forEach(function (a) {
      if (a.res && Object.keys(a.res).every(function (f) { return a.res[f].ok; })) okN++;
      else noN++;
    });

    var h = '<div class="view">';
    h += '<div class="bar"><button class="icon-btn" data-act="quit" aria-label="退出">✕</button>' +
      '<div class="grow"><h2>' + (S.mode === "wrong" ? "错题复习" : "练习中") + "</h2>" +
      '<div class="sub">第 ' + (qz.i + 1) + " / " + total + " 题</div></div>" +
      '<div class="sub"><span class="ok">对 ' + okN + '</span> · <span class="no">错 ' + noN + "</span></div></div>";
    h += '<div class="progress"><i style="width:' + ((qz.i / total) * 100).toFixed(1) + '%"></i></div>';

    h += '<div class="qmeta"><span class="pill">' + esc(q.tag || q.word.type) + "</span>" +
      (q.word.cluster ? '<span class="pill">' + esc(q.word.cluster) + "</span>" : "") +
      '<span class="grow"></span><span>' + q.forms.length + " 个空</span></div>";

    h += '<div class="qcard"><div class="qword">' + esc(q.word.w) + "</div>" +
      '<div class="qcn">' + esc(q.word.cn) + "</div>";
    if (qz.mode === "dbl") {
      h += '<div class="qtip">现在分词怎么写？先判断要不要双写。</div>';
    } else if (qz.mode === "single") {
      h += '<div class="qtip">只写「' + G.LABEL[q.forms[0]] + "」。</div>";
    }
    h += '<div class="fields">';

    q.forms.forEach(function (f) {
      var r = qz.checked ? qz.answers[qz.i].res[f] : null;
      var cls = "";
      var ic = "";
      var fb = "";
      if (r) {
        if (r.err === "look") cls = "look";
        else cls = r.ok ? "ok" : "err";
        ic = r.ok ? "✓" : (r.err === "look" ? "◷" : "✕");
        if (r.err === "look") {
          fb = "看答案：<b>" + esc(r.expect) + "</b>";
        } else if (!r.ok) {
          fb = '<span class="tag">' + (G.ERR_TEXT[r.err] || "错") + "</span>" +
            (r.err === "empty" ? "正确答案：<b>" + esc(r.expect) + "</b>"
              : "你写的是 <b>" + esc(r.raw) + "</b>，正确答案 <b>" + esc(r.expect) + "</b>" +
                (r.other ? "（这是" + r.other + "）" : ""));
        }
      }
      var val = qz.checked ? qz.answers[qz.i].res[f].raw : (qz.draft[f] || "");
      h += '<div class="frow ' + cls + '"><label for="f_' + f + '">' + G.LABEL[f] + "</label>" +
        '<div class="wrap"><input id="f_' + f + '" data-f="' + f + '" type="text" autocomplete="off" ' +
        'autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="' +
        (f === q.forms[q.forms.length - 1] ? "done" : "next") + '" ' +
        (qz.checked ? "disabled " : "") + 'value="' + esc(val) + '" placeholder="输入' + G.SHORT[f] + '">' +
        '<span class="ic">' + ic + "</span></div>" +
        '<div class="fb">' + fb + "</div></div>";
    });

    h += "</div>";

    h += '<div class="note" style="padding:12px 4px 0">回车跳到下一个空；最后一个空按回车直接提交。斜杠并列的两种写法都算对。</div>';
    h += "</div>";

    if (qz.checked) {
      h += '<div class="actbar no-tab"><button class="btn btn-main" data-act="next">' +
        (qz.i + 1 >= total ? "看结果" : "下一题") + "</button></div>";
    } else {
      h += '<div class="actbar no-tab">' +
        (S.allowLook ? '<button class="btn btn-ghost" data-act="look">看答案</button>' : "") +
        '<button class="btn btn-main" data-act="submit">提交</button></div>';
    }
    h += "</div>";
    return h;
  }

  /* ---------------- 视图：结果 ---------------- */
  function viewResult() {
    var qz = S.quiz;
    var total = qz.qs.length;
    var okQ = 0, okP = 0, allP = 0;
    var wrongs = [];

    qz.answers.forEach(function (a) {
      var all = true;
      Object.keys(a.res).forEach(function (f) {
        allP++;
        if (a.res[f].ok) okP++;
        else all = false;
      });
      if (all) okQ++;
      else {
        Object.keys(a.res).forEach(function (f) {
          if (!a.res[f].ok) {
            wrongs.push({
              w: a.q.word.w,
              f: f,
              cn: a.q.word.cn,
              raw: a.res[f].raw,
              expect: a.res[f].expect,
              err: a.res[f].err,
            });
          }
        });
      }
    });

    var sec = Math.max(1, Math.round((Date.now() - qz.started) / 1000));
    var time = sec >= 60 ? Math.floor(sec / 60) + " 分 " + (sec % 60) + " 秒" : sec + " 秒";
    var p = pct(okQ, total);
    var color = p >= 80 ? "#1f6f5c" : p >= 50 ? "#a9741f" : "#bf4630";

    var h = '<div class="view">';
    h += '<div class="top"><h1>本组完成</h1><p>' + (S.mode === "wrong" ? "错题复习" : "练习") +
      " · 用时 " + time + "</p></div>";

    h += '<div class="card score"><div class="ring" style="background:conic-gradient(' + color + " " +
      p * 3.6 + 'deg, #e8e3d7 0)"><div class="num">' + p + "<small>%</small></div></div>" +
      "<h2>" + (p >= 80 ? "掌握得不错" : p >= 50 ? "还差一点" : "需要再练一轮") + "</h2>" +
      "<p>答对 " + okQ + " / " + total + " 题 · 形式 " + okP + " / " + allP + " 空</p></div>";

    h += '<div class="kv"><div><b>' + okQ + "</b><span>全对题数</span></div><div><b>" + (total - okQ) +
      "</b><span>有错题数</span></div><div><b>" + wrongs.length + "</b><span>错的形式</span></div></div>";

    if (wrongs.length) {
      h += '<div class="sec-title"><h3>这组错在哪</h3><span>' + wrongs.length + " 条已进错题本</span></div>";
      h += '<div class="wlist">';
      wrongs.forEach(function (r) {
        h += '<div class="witem"><div class="l1"><span class="w">' + esc(r.w) + '</span><span class="f">' +
          G.SHORT[r.f] + '</span>' +
          (r.err === "look" ? '<span class="f">看答案</span>' : "") + "</div>" +
          '<div class="l2">' +
          (r.raw ? "你写 <span class=\"you\">" + esc(r.raw) + "</span> · " : "") +
          '正确 <span class="ans">' + esc(r.expect) + "</span>" +
          (r.err === "dbl-miss" ? " · 漏了双写" : r.err === "dbl-add" ? " · 多写了双写" : "") +
          (r.err === "form" ? " · 形式串了" : "") +
          "</div></div>";
      });
      h += "</div>";
    } else {
      h += '<div class="empty"><span class="big">◎</span>全对，这一组没有新增错题。</div>';
    }

    h += '<div class="actbar no-tab">' +
      '<button class="btn btn-ghost" data-act="again">再来一组</button>' +
      '<button class="btn btn-main" data-act="home">回到首页</button></div>';
    h += "</div>";
    return h;
  }

  /* ---------------- 视图：词表 ---------------- */
  var FORM_COLS = [["p", "过去式"], ["pp", "过去分词"], ["s3", "三单"], ["ing", "现在分词"]];

  /* 换行机会插在斜杠后，窄屏也能读，不破坏拼写 */
  function fmtForm(v) {
    return esc(v == null || v === "" ? "—" : v).replace(/\//g, "/\u200B");
  }

  /* 与另一个形式完全相同的，标成绿色，规律一眼可见 */
  function formFlags(w) {
    var vals = { base: w.w, p: w.p, pp: w.pp, s3: w.s3, ing: w.ing };
    var out = {};
    ["p", "pp", "s3", "ing"].forEach(function (f) {
      if (!vals[f]) return;
      out[f] = Object.keys(vals).some(function (k) {
        return k !== f && vals[k] && String(vals[k]) === String(vals[f]);
      });
    });
    return out;
  }

  function wordRow(w) {
    var fl = formFlags(w);
    var dbl = G.isDoubling(w);
    var h = '<div class="wrow" data-t="' + esc(w.type) + '">' +
      '<div class="wm"><span class="w">' + esc(w.w) + '</span><span class="cn">' + esc(w.cn) + "</span></div>" +
      '<div class="wf">';
    FORM_COLS.forEach(function (x) {
      var cls = [];
      if (fl[x[0]]) cls.push("same");
      if (x[0] === "ing" && dbl) cls.push("dbl");
      h += "<div><i>" + x[1] + "</i><b" + (cls.length ? ' class="' + cls.join(" ") + '"' : "") + ">" +
        fmtForm(w[x[0]]) + "</b></div>";
    });
    h += "</div></div>";
    return h;
  }

  function visibleWords() {
    var q = S.bq.trim().toLowerCase();
    var ws = WORDS.filter(function (w) {
      if (!q) return true;
      return w.w.toLowerCase().indexOf(q) !== -1 || w.cn.indexOf(q) !== -1;
    });
    if (S.btype !== "全部" && S.btype !== "双写") {
      ws = ws.filter(function (w) { return w.type === S.btype; });
    }
    return ws;
  }

  function dblHtml() {
    var h = '<div class="note" style="margin:2px 4px 8px">现在分词须双写词尾的动词，共 39 个。点「练双写专项」可针对练习。</div>';
    var groups = [
      ["main", "主表 138 词内", "18 个"],
      ["extra", "主表未收的常用词", "13 个"],
      ["more", "补充高频 · 重音在末音节", "8 个"],
    ];
    groups.forEach(function (g) {
      h += '<div class="ghead"><b>' + g[1] + "</b><span>" + g[2] + "</span></div>";
      h += '<div class="wgroup">';
      DATA.doubling[g[0]].forEach(function (d) {
        h += '<div class="wrow" data-t="双写">' +
          '<div class="wm"><span class="w">' + esc(d.w) + '</span><span class="cn">' + esc(d.cn) + "</span></div>" +
          '<div class="wf one"><div><i>现在分词 · 双写词尾</i><b class="dbl">' + esc(d.ing) + "</b></div></div>" +
          "</div>";
      });
      h += "</div>";
    });
    return h;
  }

  /* 按二级口诀分组，顺序取 meta.clusters，未登记的放最后 */
  function byCluster(list, tp) {
    var order = (DATA.meta.clusters[tp] || []).map(function (x) { return x[0]; });
    var map = {};
    list.forEach(function (w) {
      var k = w.cluster || "其它，单独记";
      if (!map[k]) map[k] = [];
      map[k].push(w);
    });
    var out = [];
    order.forEach(function (k) { if (map[k]) out.push([k, map[k]]); });
    Object.keys(map).forEach(function (k) {
      if (order.indexOf(k) === -1) out.push([k, map[k]]);
    });
    return out;
  }

  function clusterRows(list, tp) {
    var gs = byCluster(list, tp);
    var h = "";
    gs.forEach(function (g) {
      /* 型别下只有一个口诀时，型别标题已说明，不再重复小标题 */
      if (gs.length > 1) {
        h += '<div class="csub"><b>' + esc(g[0]) + "</b><span>" + g[1].length + " 个</span></div>";
      }
      g[1].forEach(function (w) { h += wordRow(w); });
    });
    return h;
  }

  function listHtml() {
    if (S.btype === "双写") return dblHtml();

    var ws = visibleWords();
    if (!ws.length) {
      return '<div class="empty"><span class="big">⌕</span>没有匹配的词，换个关键词试试。</div>';
    }

    var h = "";
    if (S.btype === "全部") {
      var byType = {};
      ws.forEach(function (w) {
        if (!byType[w.type]) byType[w.type] = [];
        byType[w.type].push(w);
      });
      TYPES.forEach(function (tp) {
        var list = byType[tp];
        if (!list) return;
        h += '<div class="ghead"><b>' + tp + " 型 · " + TYPE_DESC[tp] + "</b><span>" + list.length + " 个</span></div>";
        h += '<div class="wgroup">' + clusterRows(list, tp) + "</div>";
      });
    } else {
      h += '<div class="ghead"><b>' + S.btype + " 型 · " + TYPE_DESC[S.btype] + "</b><span>" + ws.length + " 个</span></div>";
      h += '<div class="note" style="margin:-2px 4px 8px">' + TYPE_NOTE[S.btype] + "</div>";
      h += '<div class="wgroup">' + clusterRows(ws, S.btype) + "</div>";
    }
    return h;
  }

  function viewBrowse() {
    var isDbl = S.btype === "双写";
    var h = '<div class="view">';
    h += '<div class="bar"><div class="grow"><h1 style="font-size:22px;margin:0">词表</h1>' +
      '<div class="sub">138 词 · 原型与四个形式排在同一行</div></div></div>';

    h += '<div class="legend">' +
      '<span><i class="lg-same"></i>绿字＝与另一形式同形</span>' +
      '<span><i class="lg-dbl"></i>黄底＝现在分词双写</span>' +
      "<span>三单＝第三人称单数</span></div>";

    h += '<div class="search"><input id="q" type="search" placeholder="搜原型或词义" value="' + esc(S.bq) + '" ' +
      'autocomplete="off" autocapitalize="off"><span class="sicon">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
      '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg></span></div>';

    h += '<div class="scroll-chips">';
    ["全部"].concat(TYPES).concat(["双写"]).forEach(function (t) {
      h += '<button class="chip' + (S.btype === t ? " on" : "") + '" data-act="btype" data-type="' + t + '">' + t + "</button>";
    });
    h += "</div>";

    h += '<div id="wlist-wrap">' + listHtml() + "</div>";

    var label = isDbl ? "练双写专项" : (S.btype === "全部" ? "练全部 · 全形式" : "练 " + S.btype + " 型");
    h += '<div class="actbar"><button class="btn btn-main" data-act="start-browse">' + label + "</button></div>";
    h += "</div>";
    return h;
  }

  /* ---------------- 视图：错题本 ---------------- */
  function viewWrong() {
    var keys = Object.keys(wrongBook);
    var h = '<div class="view">';
    h += '<div class="bar"><div class="grow"><h1 style="font-size:22px;margin:0">错题本</h1>' +
      '<div class="sub">答错自动收录 · 连续答对 2 次移出</div></div>' +
      (keys.length ? '<span class="chip">' + keys.length + " 条</span>" : "") + "</div>";

    if (!keys.length) {
      h += '<div class="empty"><span class="big">✓</span>还没有错题。<br>练习中答错的形式会自动出现在这里。</div>';
      h += '<div class="actbar"><button class="btn btn-main" data-act="to-practice">去练习</button></div></div>';
      return h;
    }

    keys.sort(function (a, b) { return (wrongBook[b].ts || 0) - (wrongBook[a].ts || 0); });
    var missSum = 0;
    keys.forEach(function (k) { missSum += wrongBook[k].miss || 0; });

    h += '<div class="kv"><div><b>' + keys.length + "</b><span>待巩固形式</span></div><div><b>" +
      missSum + "</b><span>累计答错</span></div><div><b>" +
      keys.filter(function (k) { return (wrongBook[k].hit || 0) > 0; }).length + "</b><span>已连对 1 次</span></div></div>";

    h += '<div class="sec-title"><h3>按最近出错排序</h3><span>点右侧 × 可移除</span></div>';
    h += '<div class="wlist">';
    keys.forEach(function (k) {
      var e = wrongBook[k];
      h += '<div class="werr"><div class="grow"><div class="l1"><span class="w">' + esc(e.w) +
        '</span><span class="f">' + G.SHORT[e.f] + "</span></div>" +
        '<div class="a">' + esc(e.ans) + "　" + esc(e.cn || "") + "</div></div>" +
        '<div class="meta">错 ' + e.miss + " 次<br>连对 " + (e.hit || 0) + "/2</div>" +
        '<button class="del" data-act="del-wrong" data-k="' + esc(k) + '" aria-label="移除">×</button></div>';
    });
    h += "</div>";

    h += '<div class="clear-line"><button data-act="clear-wrong">清空错题本</button></div>';
    var willDo = Math.min(currentCount(), keys.length);
    h += '<div class="actbar"><button class="btn btn-main" data-act="start-wrong">复习错题 · ' + willDo + " 题" +
      (willDo < keys.length ? "（共 " + keys.length + "）" : "") + "</button></div>";
    h += "</div>";
    return h;
  }

  /* ---------------- 视图：统计 ---------------- */
  function bars(map, keys, labels) {
    var h = '<div class="blist">';
    keys.forEach(function (k) {
      var d = map[k] || { a: 0, c: 0 };
      var p = pct(d.c, d.a);
      h += '<div><span class="nm">' + (labels[k] || k) + '</span><span class="track"><i style="width:' + p + '%"></i></span>' +
        '<span class="vl">' + (d.a ? p + "%" : "—") + "</span></div>";
    });
    h += "</div>";
    return h;
  }

  function viewStats() {
    var t = today();
    var u = curUser();
    var h = '<div class="view">';
    h += '<div class="top"><div class="toprow"><div class="grow"><h1>统计</h1>' +
      '<p>' + esc(u.name) + " 的记录 · 只存在本机</p></div>" + whoPill() + "</div></div>";
    h += '<div class="tiles"><div class="tile"><b>' + stats.answered + "</b><span>累计答题</span></div>" +
      '<div class="tile"><b>' + (stats.answered ? pct(stats.correct, stats.answered) + "%" : "—") +
      "</b><span>总正确率</span></div><div class=\"tile\"><b>" + wrongCount() + "</b><span>错题待巩固</span></div></div>";

    h += '<div class="sec-title"><h3>今天</h3><span>' + dayKey() + "</span></div>";
    h += '<div class="card" style="display:flex;align-items:center;gap:16px">' +
      '<div><div style="font-size:24px;font-weight:800">' + t.a + '</div><div style="font-size:11px;color:var(--muted)">题</div></div>' +
      '<div style="flex:1"><div class="track" style="height:8px;background:#eae5d9;border-radius:99px;overflow:hidden">' +
      '<i style="display:block;height:100%;width:' + pct(t.c, t.a) + '%;background:#1f6f5c"></i></div>' +
      '<div style="font-size:12px;color:var(--muted);margin-top:6px">正确 ' + t.c + " / " + t.a + "</div></div></div>";

    h += '<div class="sec-title"><h3>按形式</h3><span>正确率</span></div><div class="card">' +
      bars(stats.byForm, G.FORMS, G.LABEL) + "</div>";

    h += '<div class="sec-title"><h3>按型别</h3><span>正确率</span></div><div class="card">' +
      bars(stats.byType, TYPES.concat(["双写"]), { "双写": "双写词" }) + "</div>";

    h += '<div class="note mt16">正确率低于 60% 的项，建议回首页按对应形式或型别做一组专练。</div>';
    h += '<div class="clear-line"><button data-act="clear-stats">清除「' + esc(u.name) + "」的全部练习记录</button></div>";
    h += "</div>";
    return h;
  }

  /* ---------------- tabbar ---------------- */
  function tabbar() {
    var wc = wrongCount();
    var items = [
      ["home", "练习", '<path d="M4 20h16"/><path d="M14.5 4.5l5 5L9 20H4v-5z"/>'],
      ["browse", "词表", '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M20 18v3H6.5A2.5 2.5 0 0 1 4 18.5"/>'],
      ["wrong", "错题本", '<path d="M6 3h12v18l-6-4.5L6 21z"/>'],
      ["stats", "统计", '<path d="M5 20V10M12 20V4M19 20v-7"/>'],
    ];
    var h = '<nav class="tabbar">';
    items.forEach(function (it) {
      h += '<button class="tab' + (S.tab === it[0] ? " on" : "") + '" data-act="tab" data-tab="' + it[0] + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' +
        it[2] + "</svg><span>" + it[1] + "</span>" +
        (it[0] === "wrong" && wc ? '<i class="badge">' + (wc > 99 ? "99+" : wc) + "</i>" : "") +
        "</button>";
    });
    h += "</nav>";
    return h;
  }

  /* ---------------- 渲染 ---------------- */
  function render() {
    var h = "";
    if (S.screen === "quiz") h = viewQuiz();
    else if (S.screen === "result") h = viewResult();
    else {
      if (S.tab === "home") h = viewHome();
      else if (S.tab === "browse") h = viewBrowse();
      else if (S.tab === "wrong") h = viewWrong();
      else h = viewStats();
      h += tabbar();
    }
    if (S.who) h += whoSheet();
    app.innerHTML = h;
  }

  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById("toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "toast";
      el.style.cssText = "position:fixed;left:50%;bottom:120px;transform:translateX(-50%);" +
        "background:rgba(28,27,25,.9);color:#fff;font-size:13px;padding:10px 16px;border-radius:10px;" +
        "z-index:99;max-width:82%;text-align:center;transition:opacity .2s;pointer-events:none";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.opacity = "1";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.style.opacity = "0"; }, 1800);
  }

  /* ---------------- 事件 ---------------- */
  app.addEventListener("click", function (e) {
    var el = e.target.closest("[data-act]");
    if (!el) return;
    var act = el.getAttribute("data-act");

    if (act === "tab") {
      S.tab = el.getAttribute("data-tab");
      S.screen = "main";
      S.who = false;
      S.renaming = false;
      render();
      window.scrollTo(0, 0);
      return;
    }
    if (act === "mode") {
      S.mode = el.getAttribute("data-mode");
      render();
      return;
    }
    if (act === "form") {
      S.form = el.getAttribute("data-form");
      render();
      return;
    }
    if (act === "type") {
      S.type = el.getAttribute("data-type");
      render();
      return;
    }
    if (act === "count") {
      S.count = parseInt(el.getAttribute("data-count"), 10);
      render();
      return;
    }
    if (act === "toggle-look") {
      S.allowLook = !S.allowLook;
      render();
      return;
    }
    if (act === "start") {
      startQuiz(S.mode);
      return;
    }
    if (act === "start-dbl") {
      S.mode = "dbl";
      startQuiz("dbl");
      return;
    }
    if (act === "start-browse") {
      if (S.btype === "双写") { S.mode = "dbl"; startQuiz("dbl"); }
      else if (S.btype === "全部") { S.mode = "all"; startQuiz("all"); }
      else { S.mode = "type"; S.type = S.btype; startQuiz("type"); }
      return;
    }
    if (act === "start-wrong") {
      S.mode = "wrong";
      startQuiz("wrong");
      return;
    }
    if (act === "submit") {
      submitQuiz();
      return;
    }
    if (act === "look") {
      lookAnswer();
      return;
    }
    if (act === "next") {
      nextQ();
      return;
    }
    if (act === "quit") {
      if (S.quiz && S.quiz.answers.length && !confirm("本组还没做完，退出后进度不保留。确定退出？")) return;
      S.screen = "main";
      S.quiz = null;
      render();
      window.scrollTo(0, 0);
      return;
    }
    if (act === "again") {
      startQuiz(S.quiz.mode);
      return;
    }
    if (act === "home") {
      S.screen = "main";
      S.tab = "home";
      S.quiz = null;
      render();
      window.scrollTo(0, 0);
      return;
    }
    if (act === "to-practice") {
      S.tab = "home";
      render();
      window.scrollTo(0, 0);
      return;
    }
    /* ---- 成员 ---- */
    if (act === "who") {
      S.who = true;
      S.renaming = false;
      render();
      return;
    }
    if (act === "who-close") {
      S.who = false;
      S.renaming = false;
      render();
      return;
    }
    if (act === "use-user") {
      useUser(el.getAttribute("data-id"));
      S.who = false;
      S.renaming = false;
      render();
      window.scrollTo(0, 0);
      return;
    }
    if (act === "add-user") {
      var nu = document.getElementById("newuser");
      if (addUser(nu ? nu.value : "")) {
        S.who = false;
        render();
        window.scrollTo(0, 0);
        toast("已切换到「" + curUser().name + "」，记录从零开始");
      }
      return;
    }
    if (act === "rename") {
      S.renaming = true;
      render();
      var ri = document.getElementById("rename-input");
      if (ri) { ri.focus(); ri.select(); }
      return;
    }
    if (act === "rename-cancel") {
      S.renaming = false;
      render();
      return;
    }
    if (act === "rename-save") {
      var ri2 = document.getElementById("rename-input");
      if (renameUser(store.cur, ri2 ? ri2.value : "")) {
        S.renaming = false;
        render();
        toast("名字已改");
      }
      return;
    }
    if (act === "del-user") {
      var did = el.getAttribute("data-id");
      var target = null;
      store.list.forEach(function (u) { if (u.id === did) target = u; });
      if (!target) return;
      if (!confirm("删除「" + target.name + "」及其全部练习记录？此操作不可恢复。")) return;
      delUser(did);
      render();
      return;
    }
    if (act === "btype") {
      S.btype = el.getAttribute("data-type");
      render();
      window.scrollTo(0, 0);
      var on = document.querySelector(".scroll-chips .chip.on");
      if (on) on.scrollIntoView({ block: "nearest", inline: "center" });
      return;
    }
    if (act === "del-wrong") {
      delete wrongBook[el.getAttribute("data-k")];
      persistWrong();
      render();
      return;
    }
    if (act === "clear-wrong") {
      if (!confirm("清空错题本？此操作不可恢复。")) return;
      wrongBook = {};
      persistWrong();
      render();
      return;
    }
    if (act === "clear-stats") {
      if (!confirm("清除「" + curUser().name + "」的全部练习记录和错题本？")) return;
      stats = blankStats();
      wrongBook = {};
      persist();
      persistWrong();
      render();
      return;
    }
  });

  /* 输入：搜索 / 答题草稿 */
  app.addEventListener("input", function (e) {
    var t = e.target;
    if (t.id === "q") {
      S.bq = t.value;
      var wrap = document.getElementById("wlist-wrap");
      if (wrap) wrap.innerHTML = listHtml();
      return;
    }
    if (S.screen === "quiz" && t.getAttribute("data-f")) {
      S.quiz.draft[t.getAttribute("data-f")] = t.value;
    }
  });

  /* 回车：跳到下一个空，最后一个直接提交 */
  app.addEventListener("keydown", function (e) {
    if (e.key !== "Enter") return;
    var t = e.target;
    if (!t.getAttribute) return;

    /* 成员面板里的回车：直接提交 */
    if (t.id === "newuser") {
      e.preventDefault();
      var addBtn = document.querySelector('[data-act="add-user"]');
      if (addBtn) addBtn.click();
      return;
    }
    if (t.id === "rename-input") {
      e.preventDefault();
      var saveBtn = document.querySelector('[data-act="rename-save"]');
      if (saveBtn) saveBtn.click();
      return;
    }

    if (S.screen !== "quiz" || !t.getAttribute("data-f")) return;
    if (S.quiz.checked) { e.preventDefault(); nextQ(); return; }
    var q = curQ();
    var idx = q.forms.indexOf(t.getAttribute("data-f"));
    if (idx < q.forms.length - 1) {
      e.preventDefault();
      var nx = document.getElementById("f_" + q.forms[idx + 1]);
      if (nx) nx.focus();
    } else {
      e.preventDefault();
      submitQuiz();
    }
  });

  /* 供自动化验收读取题目池，不参与界面逻辑 */
  window.__ivDebug = { doublingPool: doublingPool, buildPool: buildPool };

  render();
})();
