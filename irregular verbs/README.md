# 不规则动词变化

130 个英语不规则动词的默写与自测工具。单文件 HTML，无后端、无外部依赖，手机优先。

## 直接使用

双击 `index.html` 即可，或把它拖进手机浏览器、添加到主屏幕。

## 功能

- **五种练习模式**：全形式默写（给出原型写四个形式）、单形式专练、双写专项、按型别专练、错题本复习
- **词表**：一行一个动词，原型与过去式 / 过去分词 / 第三人称单数 / 现在分词同排对照；与另一形式同形的值标绿，现在分词双写标黄底
- **双写专项**：39 个须双写词尾的动词，混入同比例不需要双写的词，避免「一律双写」也能拿分
- **错题本**：按「词 + 形式」收录，同一考点连续答对 2 次自动移出
- **统计**：按形式、按型别两条正确率曲线，另有今日进度
- **多学习者**：可新建、切换、改名、删除成员，每人一套独立记录

## 数据口径

- 130 个单词，原型唯一
- 507 个考点（过去式 / 过去分词 / 三单 / 现在分词各算一个；must 无变化形式，不入题库）
- 六型分布：AAA 15 · AAB 1 · ABA 4 · ABB 61 · ABC 45 · 情态 4
- 双写词 39 个（主表内推导 17 + 补充 22）
- 判分忽略大小写与首尾空格；`forecast / forecasted`、`was / were` 这类并列写法任一即可

## 目录

```
index.html          成品单文件（构建产物，可直接使用）
build.py            把 src/ 合成单文件 index.html
build_data.py       把 data/final_draft_v4.md 解析成 src/data.json
test_grader.js      判分引擎单元测试
src/
  index.html        页面骨架（含 __CSS__ 等占位符）
  style.css         样式
  app.js            出题、判分、错题本、统计、成员管理
  grader.js         判分引擎
  data.json         词表数据（由 build_data.py 生成）
data/
  final_draft_v4.md 数据源（Word 稿的 markdown 版本）
tools/
  e2e.js            端到端验收（CDP 驱动 Chrome）
  shoot.js          手机视口截图
```

## 重新构建

需 Python 3.8+：

```bash
python build_data.py   # 改动 data/final_draft_v4.md 后执行
python build.py        # 生成 index.html
```

只改样式或逻辑时，执行 `python build.py` 即可。

## 测试

```bash
node test_grader.js    # 判分引擎：507 个考点逐一自判
node tools/e2e.js      # 端到端：练习、双写、错题移出、多成员隔离、刷新持久化
node tools/shoot.js    # 截图到 .shot/，需本机装 Chrome
```

`e2e.js` 与 `shoot.js` 默认调用 `C:/Program Files/Google/Chrome/Application/chrome.exe`，其他路径用环境变量覆盖：

```bash
CHROME=/usr/bin/google-chrome node tools/e2e.js
```

## 数据存储

记录存在浏览器 localStorage，每个成员一套键（`iv_u_<id>_stats` / `iv_u_<id>_wrong`），成员列表在 `iv_users_v1`。换设备或换浏览器不同步；清除浏览器数据会丢记录。

## 已知边界

- `must` 没有变化形式，不出题，仅在词表与情态分类中可见
- 双写表中主表之外的 22 个是规则动词，只考现在分词
- travel / cancel / label 这类英式双写、美式不双写的变体未收，与 Word 稿口径一致
