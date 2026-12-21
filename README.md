# 认识木工 · Know Wood

**在线体验 / Live Site:** https://know-wood.1159882124.workers.dev/

从一棵树到一张明式方凳的沉浸式滚动叙事科普网站，结合工笔白描插画、物理原理小实验和可交互的 3D 榫卯拆解。

An interactive Chinese scrollytelling website that traces how a living tree becomes a Ming-style square stool — combining *gongbi baimiao* illustrations, hands-on canvas labs, and an interactive 19-part Three.js joinery model.

## 内容与亮点 / Features

- **10 章滚动叙事 / 10-Chapter Scrollytelling**: 序（一棵树）、壹（伐木）、贰（开料）、叁（干燥）、肆（选料弹线）、伍（锯刨凿）、陆（榫卯）、柒（组装）、捌（打磨与饰面）、终（一张方凳）。每章配有「深入一点」折叠卡片。
- **6 幅工笔白描插画 / 6 Gongbi Baimiao Illustrations**: 宣纸底色 + 细线墨描 + 仅木部平涂淡褐，呈现传统木作工序。
- **3 个互动实验台 / 3 Interactive Labs**:
  - **开料切割线 (`src/labs/sawing.js`)**: 拖动切割位置，实时对比径切板（直纹）、斜切板与弦切板（山纹）的纹理及板宽变化。
  - **含水率与干燥 (`src/labs/drying.js`)**: 拖动含水率滑块（80% → 6%），观察自由水、结合水、弦向收缩与端面翘曲，切换「急速烘烤」模拟干裂。
  - **打磨与擦蜡 (`src/labs/sanding.js`)**: 按住鼠标或手指来回擦拭，砂纸目数从 80 递进到 320，完成后可点击「擦蜡」浮现温润光泽。
- **19 部件 3D 明式方凳 (`src/stool3d.js`)**: 滚动至榫卯章自动爆炸拆解，支持拖拽旋转与点选 5 处经典榫卯（攒边打槽装板、格角榫、燕尾穿带、抱肩双榫、直枨格肩榫）；滚动至组装章依工序错峰合拢；终章提供上蜡成品 3D 旋转与滚轮缩放。

## 技术栈 / Tech Stack

- **Vite** + Vanilla ES Modules
- **GSAP + ScrollTrigger** (滚动叙事与视差)
- **Three.js** (19 部件明式方凳 3D 渲染与射线点选)
- **Cloudflare Workers Static Assets** (`wrangler.jsonc` + `./dist`)

## 本地开发 / Local Development

```bash
npm install
npm run dev      # 启动本地预览
npm run build    # 构建至 ./dist
npm run preview  # 预览构建产物
```

## 部署 / Deployment

推送至 `main` 分支后由 Cloudflare Workers Builds 自动执行 `npm run build` 与 `npx wrangler deploy`，仅上传 `./dist` 中的静态页面与 SEO 资源。
