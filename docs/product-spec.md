# 素记 · 产品规格（v1.0）

> 面向"想自己改这个 App"的人：这份文档说明它为什么这样设计、数据长什么样、改哪里。
> 调研依据见 [research/competitor-report.md](research/competitor-report.md) 与 [research/opportunities.md](research/opportunities.md)。

## 1. 定位

- **一句话**：本地优先、零账号、零广告的个人记账 PWA，重点是"记得快"和"数据带得走"。
- **目标用户**：有一台手机、想认真记账但被"记一笔太麻烦"和"账本搬不走"劝退的人。
- **非目标**：家庭实时协作、投资行情、AI 记账、多币种、账号与云同步。

## 2. 信息架构

```
底部 5 个一级入口（桌面端为侧边栏）
├── 账本 /         首页：月度总览、常用模板、预算进度、流水列表（点击看详情 → 编辑）
├── 统计 /stats    概览指标、分类占比、6 个月收支、每日曲线、消费热力图、大额 TOP
├── 预算 /budget   总预算环形进度、分类预算列表、预算编辑弹窗
├── 资产 /assets   净资产、6 个月走势、账户分组；/account/:id 账户详情（信用卡额度）
└── 我的 /settings 个人资料、外观、记账开关、账户/分类/周期管理、数据导入导出、危险操作
全屏页
├── /add           记一笔（类型、金额键盘、分类、账户、日期、备注、常用模板）
├── /edit/:id      编辑账目（复用记账页，带删除）
└── /search        搜索与多条件筛选（类型/分类/账户/日期）
```

## 3. 数据模型（`suji.state.v1`）

```js
{
  version: 1,
  createdAt, updatedAt,
  settings: {
    appName: '素记', ownerName: '',
    currencySymbol: '¥', theme: 'system' | 'light' | 'dark',
    accent: 'jade' | 'indigo' | 'clay' | 'amber',
    hideAmount: false, budgetAlert: true,
    monthStartDay: 1, startOfWeek: 1,
    onboardingDone: false, lastBackupAt: null
  },
  categories: [{ id, name, type: 'expense'|'income', icon, color, archived, order }],
  accounts: [{
    id, name, type: 'cash'|'debit'|'credit'|'ewallet'|'invest'|'loan',
    initial, color, note, archived, order,
    creditLimit, billDay, repayDay        // 信用卡负债信息
  }],
  entries: [{
    id, type: 'expense'|'income'|'transfer',
    amount, categoryId, accountId, toAccountId,
    date: 'YYYY-MM-DD', time: 'HH:mm',
    note, tags: [], createdAt, updatedAt
  }],
  budgets: [{ id, month: 'default' | 'YYYY-MM', categoryId: null | string, amount }],
  recurring: [{ id, name, type, amount, categoryId, accountId, freq, nextDate, active, lastPostedAt }],
  meta: { demoLoaded, pinnedNote }
}
```

约定：

- `transfer` 不计入收支，只影响两个账户的余额（`accountBalance`）。
- 信用卡余额为负表示欠款；`净负债 = -Σ(负余额)`。
- 预算 `month: 'default'` 表示"每月沿用"，按月覆盖优先（`resolveBudget`）。
- 所有金额入库时四舍五入到分（`Math.round(x*100)/100`）。

## 4. 关键交互规范

| 场景 | 规范 |
| --- | --- |
| 记一笔 | 金额为唯一必填；默认账户 = 上次使用账户；分类未选且备注命中关键词时自动选中；保存后回到账本并 Toast 提示 |
| 金额输入 | 数字缓冲 + 计算器；`+ - * /` 与括号由 `evalAmount` 解析，非法输入不落库；最多 18 字符 |
| 智能分类 | ① 同名历史备注优先 ② 关键词表打分（最长命中优先） ③ 命中则预选并显示「建议分类」标签，用户手选后不再覆盖 |
| 隐藏金额 | 全局开关，所有金额经 `ui.money()` 输出，统一替换为 `¥••••` |
| 周期账单 | 启动时 `postDueRecurring` 补记所有 `nextDate <= 今天` 的规则；月末日期自动收敛（31 号 → 2 月 28 日）；最多循环 400 次防死循环 |
| 删除账户/分类 | 账户删除 → 账目迁移到第一个账户；分类删除 → 迁移到同类型「其他」，不丢数据 |
| 弹窗 | 原生 `<dialog>`，支持 Esc / 点击遮罩关闭；表单提交按钮在 footer（form 外），通过 `requestSubmit()` 关联 |
| 路由 | hash 路由，`#/`、`#/stats`、`#/account/:id`…；进入记账页时隐藏 TabBar 与悬浮按钮 |

## 5. 视觉规范

| 令牌 | 浅色 | 深色 |
| --- | --- | --- |
| 背景 | `#f5f6f1`（暖纸白 + 极淡径向渐变） | `#101410` |
| 卡片 | `#ffffff`，1px 边框 `#e5e8dd`，圆角 16–22px | `#181d17` / `#2b342a` |
| 主色 accent | 青瓷 `#2e7d62` | `#79c4a2` |
| 支出 / 收入 | `#d35f4c` / `#2e8b6b` | `#e78370` / `#79c4a2` |
| 文字 | `#1c231e` / `#69736a` / `#98a197` | `#e9ede3` / `#9da695` / `#6f796b` |

- 数字统一 `font-variant-numeric: tabular-nums`，金额字号大、字距收紧（-0.02 ~ -0.04em）。
- 分类图标 = emoji 放在 12% 同色底色的圆角方块里（`color-mix` 自动适配深浅色）。
- 强调色切换只改变 `--accent` / `--accent-soft`，图表与按钮自动跟随。
- 页面切换有 0.34s 的轻微上浮动画；尊重 `prefers-reduced-motion`。

## 6. 验收指标（v1 自测）

- 记一笔 ≤ 2 次点击（点快捷 chip → 完成）、≤ 5 秒
- 首屏无控制台报错；360–1440 宽度无横向滚动
- 导出 → 清空 → 导入备份，账目数量与金额完全一致
- 支付宝 / 微信账单解析：跳过「不计收支」，重复导入不产生重复账目
- 刷新 / 重开浏览器后数据仍在；断网（SW 已缓存）仍可打开并记账

## 7. 二次开发提示

- **换配色**：只改 `styles/base.css` 里的 `:root` 变量与 `[data-accent]` 块。
- **加分类**：改 `js/model.js` 的 `DEFAULT_CATEGORIES`，或在设置 → 分类管理里加。
- **加统计图**：在 `js/charts.js` 里写一个返回 SVG 字符串的函数，页面直接拼进去。
- **改数据结构**：在 `js/model.js` 的 `createXxx` 里加字段，`store.normalizeState` 会在读取旧数据时补齐默认值（记得同时升 `SCHEMA_VERSION`）。
- **换存储**：`createStore({ backend })` 接受任意 `getItem/setItem/removeItem` 实现（测试里用的是内存后端），可替换为 IndexedDB。
