# 素记 · SuJi

> **只属于你的账本** —— 本地优先、零账号、零广告的个人记账 PWA。
> 一个文件都不用上传：数据只存在你的设备里，随时可以完整带走。

[![CI](https://github.com/PkFrTk/suji-ledger/actions/workflows/ci.yml/badge.svg)](https://github.com/PkFrTk/suji-ledger/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

产品规划与版本节奏见 [docs/roadmap.md](docs/roadmap.md)。

![素记 · 手机端首页](shots/final-home-light.png)

---

## 为什么是「素记」

在动手写代码之前，我先调研了 **薄荷记账、钱迹、鲨鱼记账、随手记、一木记账、松鼠记账、YNAB、Firefly III 等 14 款产品**（完整报告见 [docs/research/competitor-report.md](docs/research/competitor-report.md)，机会点清单见 [docs/research/opportunities.md](docs/research/opportunities.md)）。

三个最关键、也最普遍的抱怨，直接决定了这个 App 的取舍：

| 行业现状 | 素记的做法 |
| --- | --- |
| **「记一笔要四五下，一周就放弃」** —— 记账的最大流失点是摩擦 | 打开即数字键盘，金额是唯一必填；金额支持连续计算（`12.5+8`）；首页「常用」一点即预填；分类随备注自动匹配 |
| **「账本搬不走」** —— 鲨鱼记账要把导出锁进会员（用户得签到 7 天换会员才能导出） | **JSON / CSV / ICS 三种导出永久免费、无会员墙**；导入支付宝 / 微信 CSV 自动去重、自动分类 |
| **「花呗、白条、信用卡永远算不清」** —— 多数 App 的账户只是一个余额数字 | 信用卡账户带**额度 / 账单日 / 还款日**，显示已用额度、可用额度、距还款日天数；周期账单自动补记，并可导出 `.ics` 到手机日历 |

一句话总结：**不跟大厂比功能多，只把「记得快」和「数据属于你」做到极致。**

---

## 已实现功能

### 记账
- 全屏数字键盘，金额是唯一必填，支持 `+ - × ÷` 连续计算与 `=` 求值
- 支出 / 收入 / 转账三种类型，转账不计入收支、只改账户余额
- 16 个支出分类 + 7 个收入分类，可自由增删改（emoji + 颜色）
- **智能分类**：输入「瑞幸咖啡 / 滴滴打车 / 房租」等备注，自动匹配分类；同名历史备注优先
- **常用模板**：首页快捷 chip 与记账页「常用」，一点预填金额、分类、账户、备注
- 编辑、复制、删除账目；隐藏金额一键切换（`••••`）
- 周期账单（每天 / 每周 / 每月 / 每年），打开 App 自动补记到期账目

### 看清钱去哪了
- 首页：本月支出、收入、结余、净资产、环比、日均、预算进度
- 统计：4 个概览指标、分类占比环形图（支出/收入切换）、近 6 个月收支柱状图、每日支出曲线、16 周消费热力图、本月大额支出 TOP 8
- 资产：净资产与 6 个月走势、总资产 / 总负债、按类型分组的账户列表、账户详情与余额走势
- **信用卡**：额度使用率、已用 / 可用额度、还款日倒计时
- 预算：总预算 + 分类预算、环形进度、日均可用、超支提示；进行分类预算排序

### 数据主权
- JSON 完整备份 / 恢复（含账目、账户、分类、预算、周期规则、设置）
- CSV 记账单导出（Excel 可直接打开）；素记 CSV 还能再导入
- 支付宝 / 微信 CSV 账单导入：本地解析、自动分类、指纹去重、跳过「不计收支」
- `.ics` 日历提醒导出（周期账单 + 信用卡还款日）
- 清空账目 / 恢复初始状态；数据体积实时显示；上次备份时间记录

### 体验
- 移动端底部 5 个 Tab + 悬浮记账按钮；桌面端侧边栏 + 宽屏双栏
- 浅色 / 深色 / 跟随系统 + 4 种强调色（青瓷 / 靛蓝 / 陶土 / 琥珀）
- PWA：可「添加到主屏幕」，离线可用（Service Worker 网络优先 + 缓存兜底）
- 键盘快捷键：`N` 记一笔、`/` 搜索、`Esc` 返回
- 零依赖、零构建：没有 npm 包、没有打包步骤，改完刷新即生效

### 示例数据
打开 `http://127.0.0.1:4173/?demo=1` 会载入最近 3 个月的可复现示例账目（240+ 笔），用于快速体验；设置页也可手动「载入示例数据」。

---

## Android APK（手机用户推荐）

素记已经有 Android 安装包（v1.0.1，约 1 MB，完全离线，不需要 Google 服务）：

1. **下载**：到 [Releases](https://github.com/PkFrTk/suji-ledger/releases/latest) 下载 `suji-1.0.1.apk`（也可以到 [Actions → Android APK](https://github.com/PkFrTk/suji-ledger/actions/workflows/android.yml) 下载最新构建制品）。
2. **安装**：手机允许「安装未知来源应用」→ 点开 APK 安装。
3. **使用**：首次打开即用，无需注册、无需联网。

| 项目 | 说明 |
| --- | --- |
| 系统要求 | Android 8.0+（建议把 Android System WebView 更新到最新） |
| 功能 | 与网页版完全一致：记账 / 统计 / 资产 / 预算 / 周期账单 / 预算提醒 / 深色模式 |
| 保存 | 数据保存在应用本地，**每次改动自动写入本机备份**；应用数据被系统清理时可自动恢复 |
| 导出 | 设置 → 数据 → 导出备份 / 导出 CSV / 导出日历，文件直接保存到系统「下载」目录 |
| 更新 | 使用固定 release 密钥签名，后续版本可**直接覆盖安装，不丢数据** |

APK 采用「最小 WebView 壳 + 本机网页应用」方案：不使用 Capacitor、不引入任何 AndroidX 依赖，安装包小、启动快、零联网。源码在 [`android/`](android/)，用 Android Studio 打开即可自行构建；CI 由 [`.github/workflows/android.yml`](.github/workflows/android.yml) 自动打包并签名。

---

## 界面

| 记一笔（含智能分类 / 常用模板） | 统计 |
| --- | --- |
| ![记账页](shots/final-add-light.png) | ![统计页](shots/final-stats-light.png) |

| 预算 | 信用卡详情 |
| --- | --- |
| ![预算页](shots/final-budget-light.png) | ![信用卡](shots/final-account-credit.png) |

深色模式与桌面端：

![深色首页](shots/final-home-dark.png)
![桌面端首页](shots/final-desktop-home.png)

---

## 快速开始

只需要 Node.js（≥ 18），**不需要 npm install**：

```bash
# 在项目根目录
node server.mjs
# 或 npm start
```

打开 <http://127.0.0.1:4173/>。

- **手机使用**：电脑与手机连同一个 Wi-Fi，在手机浏览器打开 `http://<电脑局域网IP>:4173/` 即可正常记账。
- **安装成 App / 离线**：浏览器要求 HTTPS（或 localhost）才允许 Service Worker 与「添加到主屏幕」。局域网 http 地址不行，可以选：
  1. 把这个目录直接拖到 Netlify Drop / GitHub Pages / Vercel 等静态托管（**零构建**，上传即用，自动 HTTPS），手机访问后「添加到主屏幕」；
  2. 临时用 Cloudflare Tunnel / ngrok 把本机 4173 端口映射成 HTTPS；
  3. 只在电脑上使用时，`http://127.0.0.1:4173` 本身就能安装和离线。
- **示例数据**：地址后加 `?demo=1`；想强制重置示例数据用 `?demo=reset`。
- **深/浅色**：`?theme=dark` 或 `?theme=light`。
- 端口占用时：`node server.mjs --port 4180`。

> 直接双击 `index.html`（`file://`）无法工作：ES Module 会被浏览器的跨域策略拦截，请始终通过本地服务器或静态托管访问。

### 快捷指令 / URL 预填

记账页支持 URL 参数预填，可以配合 iOS 快捷指令一键记账：

```
http://127.0.0.1:4173/#/add?amount=32&categoryId=cat_food&note=午饭&type=expense
```

支持参数：`type`（expense / income / transfer）、`amount`、`categoryId`、`accountId`、`note`、`date`（YYYY-MM-DD）。

---

## 数据与隐私

- 全部数据保存在浏览器 `localStorage`，键名 `suji.state.v1`，不上传、不注册、不联网请求任何第三方。
- 换设备 / 换浏览器：设置 → 数据 → **导出备份（JSON）**，在新设备上 **导入备份** 即可。
- 建议每隔一段时间导出一次备份：浏览器清理数据、iOS 回收站点存储时，本地数据可能丢失（这是所有纯本地 App 的共同边界，素记把导出做成了免费的一等功能来对冲）。
- 导入支付宝 / 微信账单的方法：支付宝「我的 → 账单 → 右上角 → 开具交易流水证明 / 导出」、微信「我 → 服务 → 钱包 → 账单 → 常见问题 → 下载账单」，拿到 CSV 后在设置页导入，全程在本地解析。

---

## 项目结构

```
├── index.html              # 应用入口
├── manifest.webmanifest    # PWA 清单
├── sw.js                   # Service Worker（离线缓存）
├── server.mjs              # 零依赖静态服务器
├── android/                # Android WebView 壳（Gradle 工程，可独立构建 APK）
├── icons/                  # 图标（SVG + PNG，由 scripts/make-icons.py 生成）
├── styles/
│   ├── base.css            # 设计令牌、骨架、导航
│   ├── components.css      # 按钮、卡片、表单、弹窗、图表文字
│   └── pages.css           # 各页面布局
├── js/
│   ├── app.js              # 应用壳、路由、主题、快捷键、原生自动备份
│   ├── store.js            # 状态、持久化、增删改、周期账单、导入导出
│   ├── model.js            # 数据模型、默认分类/账户、示例数据
│   ├── selectors.js        # 派生数据（余额、统计、预算、智能分类）
│   ├── transfer.js         # CSV / JSON / ICS 导入导出、账单解析
│   ├── utils.js            # 日期、金额、表达式求值、原生导出桥
│   ├── ui.js               # Toast、Modal、金额显示、通用片段
│   ├── charts.js           # 手写 SVG 图表（环形/柱状/面积/热力/迷你线）
│   ├── icons.js            # 内联 SVG 图标
│   └── pages/              # home / entry / stats / assets / budget / settings / manage / search
├── tests/                  # 26 个 Node 单元测试（纯逻辑）
├── scripts/
│   ├── qa.mjs              # CDP 截图 + 控制台错误检查
│   ├── smoke.mjs           # 23 步端到端冒烟测试（真实 Chrome）
│   ├── native-smoke.mjs    # 11 项原生壳验收（mock AndroidShell）
│   ├── make-icons.py       # 生成 PWA 图标
│   └── make-android-icons.py # 生成 Android 启动图标
├── .github/workflows/      # CI：网页单测/E2E + Android APK 构建
└── docs/
    ├── research/           # 竞品调研报告 + 机会点清单
    ├── product-spec.md     # 产品规格：信息架构、数据模型、交互与视觉规范
    ├── roadmap.md          # 产品规划与版本节奏
    └── samples/            # 可直接导入体验的账单样例
```

---

## 测试与验收

```bash
npm test           # 26 个单元测试：金额表达式、余额、统计、预算、周期账单、CSV 解析、ICS、原生导出…
npm run smoke      # 23 步端到端：真实 Chrome 走完记账/编辑/统计/预算/设置/搜索/刷新持久化
npm run smoke:native   # 11 项原生集成验收：导出落盘、自动备份、备份恢复
node scripts/qa.mjs --url "http://127.0.0.1:4173/?demo=1#/" --out shots/x.png   # 截图并检查控制台错误
```

当前结果：**单元测试 26/26、端到端 23/23、原生集成 11/11 全部通过；各页面控制台零报错，360/390/414/768/1024/1440 宽度均无横向溢出。** Android APK 由 GitHub Actions 构建并校验：`com.pkfrtk.suji`、versionCode 2、minSdk 26、v1/v2/v3 签名、仅声明 INTERNET 权限。

---

## 已知边界与路线图

**边界（明确不做）**：账号体系、云同步、广告、多人实时协作、投资行情、AI 对话记账。
PWA 拿不到无障碍 / 通知监听 / 短信权限，所以「自动记账」只能等价于**账单导入**，对外承诺是「1 次导入记 1 个月」，不会假装是全自动。

**下一版候选**（按调研的优先级排序）：

1. 多账本 / 家庭共享（账本文件互传 + 合并去重）
2. 报销与应收应付标记（待报 / 已报 / 已收，报表一键剔除）
3. 自定义账期（如每月 10 日发薪日结算）
4. AES-GCM 本地加密 + WebAuthn 指纹解锁
5. 年度账单长图（本地生成、直接分享）
6. 用 Capacitor / Tauri 打包成 iOS / Android / 桌面原生 App

---

## 版本

v1.0.1 · 2026-11 · 素记 SuJi（Android APK + PWA）
数据格式 `schema v1`，备份向前兼容：未来版本会自动迁移旧备份。

## License

[MIT](LICENSE) © 2026 PkFrTk

> 这个项目从第一天起就按"公开可审计"的标准写：没有账号体系、没有遥测、没有第三方请求。你可以 fork 后改成完全属于自己的版本。
