<div align="center">

# OnlyTab

**把常用网站和小组件，收进一屏。**

自托管的个人起始页 / 导航页 —— 纯 Node 零运行时依赖，Docker 单容器部署，数据留在自己手里。

[![Docker Pulls](https://img.shields.io/docker/pulls/fromeverywhere/onlytab?logo=docker&label=Docker%20Pulls)](https://hub.docker.com/r/fromeverywhere/onlytab)
[![Version](https://img.shields.io/badge/version-v1.3.5-8b5cf6)](https://github.com/Fromeverywhere/onlytab/blob/main/version.json)
[![License](https://img.shields.io/badge/license-MIT-blue)](https://github.com/Fromeverywhere/onlytab)

<p>
  <a href="https://onlytab.325hub.top"><strong>产品介绍页</strong></a> ·
  <a href="https://otab.325hub.top"><strong>在线演示</strong></a> ·
  <a href="https://onlytab.325hub.top/docs"><strong>使用文档</strong></a> ·
  <a href="https://hub.docker.com/r/fromeverywhere/onlytab"><strong>Docker Hub</strong></a>
</p>

<img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/home-night.webp" alt="OnlyTab 首页（夜间主题）" width="92%" />

<p align="center">
  <b>把常用网站、分组与 19 类小组件自由排进一屏 · 日间夜间主题 · 多分页 / 访客页隔离 · 纯 Node 零依赖</b>
</p>

</div>

---

## ✨ 为什么是 OnlyTab

- **镜像即交付** —— 运行只需拉取 Docker 镜像，无需任何源码、无需构建。源码已转私有仓库维护，本仓库只做对外说明与发布入口。
- **一屏装下所有** —— 标签、分组、小组件混排；时钟 / 搜索 / 天气 / 热搜 / 日历 / 系统监控按需取用。
- **主题随心** —— 固定日间 / 固定夜间 / 跟随系统 / 自定义时段，紫蓝青品牌配色全平台统一。
- **数据在自己手里** —— 没有数据库、没有构建步骤，配置就是一份 JSON，全落在挂载的 `/app/data`。

> 官网：<https://onlytab.325hub.top>　演示：<https://otab.325hub.top>　文档：<https://onlytab.325hub.top/docs>

---

## 📸 界面预览

<details>
<summary><b>点击展开：日间 / 夜间主题</b></summary>

| 日间 | 夜间 |
| :---: | :---: |
| <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/home-day.webp" width="430" /> | <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/home-night.webp" width="430" /> |

</details>

<details>
<summary><b>点击展开：手机端</b></summary>

| 日间 | 夜间 | 点开即全屏 |
| :---: | :---: | :---: |
| <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/mobile-day.webp" width="200" /> | <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/mobile-night.webp" width="200" /> | <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/mobile-hot.webp" width="200" /> |

</details>

<details>
<summary><b>点击展开：系统监控四种视图（v1.3.5）</b></summary>

| 信息卡 | 历史曲线 | 极简数字 | 圆形占比 |
| :---: | :---: | :---: | :---: |
| <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/sm-card.webp" width="200" /> | <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/sm-chart-view.webp" width="200" /> | <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/sm-mini.webp" width="200" /> | <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/sm-donut-view.webp" width="200" /> |

</details>

<details>
<summary><b>点击展开：小组件（真实主页截图）</b></summary>

| 时钟 | 天气 | 热搜 |
| :---: | :---: | :---: |
| <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/w-clock.webp" width="240" /> | <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/w-weather.webp" width="240" /> | <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/w-hot.webp" width="240" /> |

| 日历 | 图片轮播 | 待办 |
| :---: | :---: | :---: |
| <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/w-calendar.webp" width="240" /> | <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/w-image.webp" width="240" /> | <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/w-todo.webp" width="240" /> |

| 倒数日 | 每日一言 | 电子表 |
| :---: | :---: | :---: |
| <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/w-countdown.webp" width="240" /> | <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/w-quote.webp" width="240" /> | <img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/w-clockDigital.webp" width="240" /> |

</details>

<details>
<summary><b>点击展开：控制台 · 分页面管理</b></summary>

<img src="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/screenshots/admin-tabs.webp" width="760" />

</details>

---

## ✨ 主要功能

- **四个默认分页**：首页 / 分组 / 效率 / 生活开箱即用，最多 24 页；左侧边缘滑出、滚轮切换，每页独立图标与坐标。
- **分组收纳**：编辑态把两个图标拖到一起即成组，点开全屏浮层还能组内排序。
- **19 类小组件**：时钟、电子表、表盘钟、搜索、天气、热搜、日历（含农历）、图片轮播、倒数日、纪念日、公告、一言、待办、秒表、计时器、系统监控等，可多实例自由缩放。
- **系统监控（v1.3.5）**：本机 / Agent / Glances 三种数据源，信息卡 / 历史曲线 / 极简数字 / 圆形占比四种视图随面板自适应；Agent 一键安装脚本自动读取当前站点地址。
- **长图标与描述（v1.3.5）**：单图标跨 1–8 列、1–6 行，底板 / 渐变 / 图片与边框可调，第二行显示描述或网址。
- **操作日志与编辑回退（v1.3.5）**：记录账号操作与小组件取数，每次保存自动记一轮编辑（默认 10 轮可自定义），任意一轮一键回退。
- **多用户与访客页**：管理员 / 普通用户两级权限，注册需审批；访客页独立维护，与个人分页互不干扰。
- **主题与外观**：固定 / 跟随系统 / 自定义时段四种模式，日间夜间各自成套壁纸与文字颜色，桌面与手机端都有新手指引。
- **内外网自适应**：同一标签按局域网 / 公网 / 自组网切换不同地址，办公室与家里各取所需。
- **零依赖**：后端单个 `server.js`（纯 Node `http`），镜像小、内存占用极低。

---

## 🚀 快速开始

```bash
docker run -d --name onlytab --restart unless-stopped \
  -p 3000:3000 \
  -v /your/path/data:/app/data \
  fromeverywhere/onlytab:latest
```

或使用 docker-compose：

```yaml
services:
  onlytab:
    image: fromeverywhere/onlytab:latest
    container_name: onlytab
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - PORT=3000
    volumes:
      - /your/path/data:/app/data
```

```bash
docker compose up -d
```

打开 `http://<主机>:3000/`，控制台在 `/admin`，登录页在 `/login`。**首次部署请立即修改默认账号**：`admin` / `OnlyTab`。

> ⚠️ 务必挂载数据卷 `:/app/data` —— 配置、上传的图标 / 背景、会话、缓存都在这一个目录里，备份 / 迁移只拷这一处；不挂卷重建容器会丢配置。

---

## ☁️ 云端预设库（GitHub 公开页）

首页「添加 / 编辑图标」里那套常用站点在本仓库公开维护，任何 OnlyTab 都能拉取：

- 数据：`preset-library.json`（jsDelivr 加速：`https://cdn.jsdelivr.net/gh/Fromeverywhere/onlytab@main/preset-library.json`）
- 可视化维护（**唯一上传入口**）：<https://fromeverywhere.github.io/onlytab/presets.html>

> v1.1.30 起，容器内的 `/preset-studio.html` 改为只读浏览 / 下载 / 选择导入，不再提供上传和 GitHub Token 输入。

---

## ⚙️ 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3000` | 服务端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `DATA_DIR` | `./data` | 配置与上传文件目录（容器内 `/app/data`） |
| `ADMIN_USER` | `admin` | 管理员用户名（选填，可在控制台修改） |
| `ADMIN_PASSWORD` | `OnlyTab` | 管理员密码（选填，部署后请修改） |

## 🔗 页面与接口

| 路径 | 说明 |
| --- | --- |
| `/` | 首页（未登录为访客公开页） |
| `/login` | 登录 / 注册申请 |
| `/admin` | 控制台（需登录） |
| `/healthz` | 健康检查 |

## 🐳 镜像标签

| 标签 | 说明 |
| --- | --- |
| `fromeverywhere/onlytab:latest` | 最新版（每次发版自动更新，日常部署用这个） |
| `fromeverywhere/onlytab:1.3.5` | 精确版本（需要锁版本时按实际发版号替换） |
| `ghcr.io/fromeverywhere/onlytab:latest` | 同内容镜像（GHCR，与 DockerHub 同源） |

> `:1.0` 是早期固定标签，不会随版本更新，请勿使用。DockerHub 与 GHCR 两个仓库的镜像由 CI 同一次构建同时推送，内容完全一致。

---

## 🔗 相关链接

- **产品介绍页**：<https://onlytab.325hub.top>
- **在线演示站**：<https://otab.325hub.top>
- **使用文档**：<https://onlytab.325hub.top/docs>
- **Docker Hub**：<https://hub.docker.com/r/fromeverywhere/onlytab>

### 姊妹项目

- **icons+**：图标托管 / 图床服务 —— 镜像 `fromeverywhere/iconsplus`
- **Webhook-To**：一站式 Webhook 通知处理与转发 —— 镜像 `fromeverywhere/webhook-to`

---

OnlyTab © 2026 Fromeverywhere · 纯 Node 零依赖，Docker 单容器交付
