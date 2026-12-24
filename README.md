# 用推 · 种草投放资产库（在线看板）

公开链接：https://7383942.github.io/brand-asset-library/

## 数据口径
- 覆盖 2026-06-01 至 2026-12-22 的已发布种草内容，一行一个内容素材单元，按内容链接（笔记 ID）去重。
- 品牌市场 205 条 + 切果NOW 34 条（切果NOW 独立口径，不混入五条品牌 SKU 线合计）。
- 页面运行时会以 `data.json?t=时间戳` 重新拉取数据；更新 `data.json` 并推送后，刷新页面即显示最新版本，不会使用旧缓存。
- 数据台账与缺口见主表 xlsx（`files/asset-library-v0.2.xlsx`，sheet 09_数据缺口与补法）。

## 月更/更新方式
1. 更新主表数据后，重新生成 `data.json`（同时更新 `meta.version` / `meta.asOf` / `meta.generated`）。
2. 将新的 `data.json`（以及新的 xlsx 文件，如需要）提交到本仓库 `main` 分支。
3. GitHub Pages 自动发布后，原链接刷新即最新版本；页面顶部会显示 `vX · 数据至 YYYY-MM-DD`。

## 视觉规范
- 基于乐纯 UI v1.1：`tokens.css` 原样引用，不复制修改；`app.css` 仅补充本页组件。
- 交付前已跑 `tools/check-ui.mjs`（全绿），并在 1440 / 1280 / 1024 三档验证无横向溢出。

## 维护人
- Owner：蒋兴月
- 执行：蒋兴月的agent
