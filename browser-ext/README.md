# OnlyTab 油猴脚本 · 一键把当前网页加进导航

> 在任意网页点右下角的 **OT** 悬浮按钮，就能把当前网址 + 标题添加进你指定的 OnlyTab 分页 / 分组。

## 为什么是油猴脚本，不是浏览器插件

- 功能单一（登录 -> 选分页/分组 -> 加一条标签），油猴单文件足够，完整 MV3 插件要多写 manifest / popup / background / 图标，维护成本差好几倍。
- OnlyTab 服务端没有 CORS 头，油猴的 `GM_xmlhttpRequest` 天然跨域，效果和插件后台 fetch 一样。
- 免商店审核、免开发者账号、免隐私政策；GreasyFork 或任意静态托管挂个 `.user.js` 就是可安装、可自动更新。

## 安装

1. 浏览器装 **Tampermonkey**（Chrome / Edge / Firefox 都有）或 **Violentmonkey**。
2. 打开脚本直链，油猴会自动弹出安装页，点「安装」即可：

```
https://cdn.jsdelivr.net/gh/Fromeverywhere/onlytab@main/browser-ext/onlytab-addpage.user.js
```

备用：`https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/browser-ext/onlytab-addpage.user.js`

本地开发版就是本仓库的 `browser-ext/onlytab-addpage.user.js`，拖进油猴「 dashboard -> 实用工具 -> 导入」也能装。

## 使用

1. 在**任意网页**点右下角紫色 **OT** 按钮（只在 OnlyTab 自己的站点不注入）。
2. 首次填：OnlyTab 站点地址、账号、密码，点「登录并加载分页」；也可以直接在「高级」里粘一个已有 Token。
3. 选分页、选分组（可不分组），名称默认带出当前网页标题，可改；描述可选。
4. 点「添加图标」，成功会绿色提示。账号/Token/上次选的分页分组都存在油猴本地，下次免填。

## 权限与安全

- 脚本只在你**自己填写的 OnlyTab 地址**上发登录和加标签请求，不上传网页内容到任何第三方。
- 账号密码与 Token 存在油猴的本地存储（`GM_setValue`），不写 cookies、不进页面 JS。
- 在「高级 -> 清除本地登录」可一键抹掉本机保存的密码与 Token。
- 建议给脚本用一个**专用的普通用户账号**（而不是主管理员），把权限收到最小。

## 依赖的 OnlyTab 接口（v1.3.5 已具备，服务端零改动）

| 用途 | 接口 | 鉴权 |
| --- | --- | --- |
| 登录换 Token | `POST /api/login {user,pass}` | 无 |
| 读取分页 / 分组 | `GET /api/config` | `x-admin-token` |
| 添加标签 | `POST /api/tabs {pageId,scope,action:"add",tab}` | `x-admin-token` |

## 兼容

- Tampermonkey（推荐，GM_xxx 与 GM.xxx 双 API 均已兼容）
- Violentmonkey（GM.xxx）
- 不支持 Safari 原生（Safari 需用户脚本支持扩展），Chrome / Edge / Firefox 桌面版均可。