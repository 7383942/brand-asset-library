# 用推 · 种草投放资产库（在线看板）

公开链接：https://7383942.github.io/brand-asset-library/

## 数据口径
- 覆盖 2026-06-01 至 2026-12-22 的已发布种草内容，一行一个内容素材单元，按内容链接（笔记 ID）去重。
- 品牌市场 205 条 + 切果NOW 34 条（切果NOW 独立口径，不混入五条品牌 SKU 线合计）。
- 页面运行时会以 `data.json?t=时间戳` 重新拉取数据；更新 `data.json` 并推送后，刷新页面即显示最新版本，不会使用旧缓存。
- 数据台账与缺口见主表 xlsx（`files/asset-library-v0.2.xlsx`，sheet 09_数据缺口与补法）。

## 内置永久链接（2026-12-30 起）
看板内所有链接均为站内内置链接，不跳转外部平台：
- **素材详情永久链接**：`#asset/<asset_id>`，如 `https://7383942.github.io/brand-asset-library/#asset/YT-202606-001`。素材明细行尾链接图标、详情页「内置永久链接」与「复制内置链接」均指向该站内地址，可直接分享给同事。
- **原平台内容链接**（小红书 / 抖音 / 快手 / 视频号）：仅在详情页「内容链接（原平台）」以文本留痕并支持复制，不再作为可点击外链，避免外链失效或跳转外站。
- **月度看板链接**：指向同站点内置镜像页 `sources/YYYY-MM/`（2026-06 ~ 2026-12 共 7 个），原 pages.dev 地址只保留在 `data.json` 的 `sources[].original` 作溯源。
- 镜像页通过 `sources/internal.js` 拦截外链：能对应到资产库素材的链接（按笔记 ID 匹配，token 变化不影响）直接打开站内素材永久链接；未收录的外链拦截并提示，不跳转外部平台。

## 目录结构
- `index.html` / `app.js` / `app.css` / `tokens.css` / `data.json`：资产库看板
- `files/asset-library-v0.2.xlsx`：主表 xlsx
- `sources/YYYY-MM/`：6–12 月月度看板站内镜像（快照）
- `sources/internal.js`：镜像页外链内置化脚本

## 月更/更新方式
1. 更新主表数据后，重新生成 `data.json`（同时更新 `meta.version` / `meta.asOf` / `meta.generated`）。
2. 将新的 `data.json`（以及新的 xlsx 文件，如需要）提交到本仓库 `main` 分支。
3. 同步更新应月的 `sources/YYYY-MM/` 镜像页（替换自该月看板导出/发布版本）。
4. GitHub Pages 自动发布后，原链接刷新即最新版本；页面顶部会显示 `vX · 数据至 YYYY-MM-DD`。

## 视觉规范
- 基于乐纯 UI v1.1：`tokens.css` 原样引用，不复制修改；`app.css` 仅补充本页组件。
- 交付前已跑 `tools/check-ui.mjs`（全绿），并在 1440 / 1280 / 1024 三档验证无横向溢出。

## 维护人
- Owner：蒋兴月
- 执行：蒋兴月的agent
