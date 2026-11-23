'use strict';

/**
 * OnlyTab —— 极简标签页（纯 Node，零依赖）
 * 提供：静态站点服务、配置读写 API、图标/背景上传 API。
 * 数据持久化在 DATA_DIR（默认 ./data），适合用 Docker 卷挂载。
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dns = require('dns').promises; // v1.0.1：内外网自动判定（解析 DDNS 域名）
// v0.9：内置极简 xlsx 读写（图标清单的 Excel 导入 / 导出 / 模板）
const xlsx = require('./xlsx');

const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const DEFAULT_FILE = path.join(DATA_DIR, 'global-default.json'); // v0.4：管理员保存的「全局默认」覆盖
// v0.5：登录会话持久化（重启容器 / 关闭页面后仍然保持登录，直到主动退出）
const SESSION_FILE = path.join(DATA_DIR, 'sessions.json');
const SESSION_TTL = 180 * 24 * 3600 * 1000; // 180 天
const ADMIN_USER = process.env.ADMIN_USER || '';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
// 发版版本号：控制台左上角标签随此值自动更新（改版本只动这一处）
const APP_VERSION = '1.0.12';

const DEFAULT_CONFIG = {
  site: {
    title: 'OnlyTab',
    // v1.0：版权信息改为「产品名 © 年份 版权所有者」的通行写法
    copyright: 'OnlyTab © 2026 Fromeverywhere',
    // v1.0：是否允许未登录访客调整访客公开页（排序 / 组件大小）。改动只写浏览器 localStorage，清缓存即失效
    guestEdit: false,
    // v1.0.7：是否允许手机端单独编辑手机端布局（手机 4 列坐标独立存放，不影响电脑端 16 列布局）
    allowMobileEdit: false,
    icp: '',
    police: '',
    policeIcon: true,  // v0.4：填写网安备案号时是否在前面显示小图标
    background: '', // 旧版：直接填图片 URL；留空则由下方 bgMode 控制
    bgMode: 'default', // default(默认渐变) | preset(预设渐变) | custom(自定义色) | image(图片)
    bgValue: '',      // preset/custom 时为 CSS 渐变/纯色；image 时为图片 URL
    bgColor1: '#1e3c72', // 自定义渐变 色1（六位十六进制）
    bgColor2: '#6dd5ed', // 自定义渐变 色2（六位十六进制）
    bgImage: '',       // 背景图片 URL（image 模式使用）
    bgBlur: 14,        // 小组件毛玻璃模糊半径 px（v0.4 起归到「小组件」设置页，作用于 glass 面板）
    // v0.4：整张背景的特效（与小组件毛玻璃 bgBlur 完全独立）
    // bgFxMode: none | blur(毛玻璃) | rain(雨天水玻璃)
    bgFxMode: 'none',
    bgFxIntensity: 8,   // 特效强度：blur 的 px / rain 的水珠密度与模糊强度，拖动条 0~20
    // v0.5：整体样式自定义 CSS（注入首页 <style>，可用下方 :root 变量覆盖整体样式）
    customCss: ''
  },
  // v1.0.1：内外网自适应。enabled=总开关；ddnsHost/lanSubnets/ipv6Prefix 为自动判定的判据来源。
  // 模式选择（lan/wan/auto）与网络记忆按「用户 + 设备」存浏览器 localStorage，不进服务端配置。
  netMode: {
    enabled: false,          // 总开关：开启后角落按钮显示、标签按内外网选地址
    ddnsHost: '',            // DDNS 域名（A/AAAA 记录指向家宽公网 IP），用于出口 IP / IPv6 前缀比对
    lanSubnets: [],          // 内网段白名单（CIDR，不限条数），供前端 WebRTC 本机 IP 匹配
    ipv6Prefix: '',          // 可选：手动指定家里 IPv6 前缀（如 240e:390:354:），留空则从 ddnsHost 的 AAAA 自动推断 /64
    ddnsV4: '',              // 缓存：上次成功解析出的 IPv4（DNS 失败时兜底）
    ddnsV6: '',              // 缓存：上次成功解析出的 IPv6
    // v1.0.5：判定方式 —— 勾选启用 + 按数组顺序定优先级；可选 ddns（DDNS 匹配）/
    // subnet（内网段匹配）/ gateway（路由器连通）。留空时按默认顺序全启用（兼容旧配置）
    methods: ['ddns', 'subnet', 'gateway'],
    routerHost: ''           // 路由器地址（如 192.168.1.1 或 192.168.1.1:80，逗号分隔可填多个），能连通即判内网
  },
  search: {
    defaultEngine: 'baidu',
    // v0.5：引擎用图标展示（icon 为空时退化为文字首字）
    engines: [
      { key: 'baidu', name: '百度', url: 'https://www.baidu.com/s?wd={q}', icon: '/icons/baidu.png' },
      { key: 'bing', name: '必应', url: 'https://www.bing.com/search?q={q}', icon: '/icons/engine-bing.svg' },
      { key: 'google', name: 'Google', url: 'https://www.google.com/search?q={q}', icon: '/icons/google.png' },
      { key: 'sogou', name: '搜狗', url: 'https://www.sogou.com/web?query={q}', icon: '/icons/engine-sogou.svg' },
      { key: 'so', name: '360', url: 'https://www.so.com/s?q={q}', icon: '/icons/engine-360.svg' }
    ]
  },
  // v1.0.11：icons+ 图标 API 适配（base / apiPath / token 由控制台填写，format 可选）
  iconsplus: {
    base: 'https://icons.325hub.top',
    apiPath: '/api/icon',
    token: '',
    format: ''
  },
  weather: {
    mode: 'auto',        // auto | custom
    city: '',            // mode=custom 时使用的城市名
    // openmeteo(国际,免密钥) | chinaweather(中国天气网,国内免登录免密钥) | qweather(和风天气,仅 JWT)
    // v0.3 起默认国内公开源（免登录、免密钥），配合服务端持久化缓存，首屏秒开
    provider: 'chinaweather',
    // 和风天气新版 JWT（Ed25519 签名）：私钥仅服务端保存，公钥上传到和风控制台。旧版 ?key= 已移除。
    qweatherPrivateKey: '', // Ed25519 私钥 PEM（由 /api/qweather-keygen 生成或自行填写）
    qweatherKid: '',       // 凭据 ID（控制台-项目管理-凭据 中查看）
    qweatherProjectId: ''  // 项目 ID（控制台-项目管理 中查看，作为 JWT 的 sub）
  },
  style: {
    // v0.12：默认首页改为「一排放满 16 个标签」，下方对齐 4+8+4 = 16 列的三个小组件
    columns: 16,         // 每行标签个数（默认 16，刚好铺满一屏宽）
    iconSize: 46,        // 图标大小 px
    fontWeight: 400,     // 标签字体粗细
    showSeconds: true,   // 是否显示秒
    // v1.0.11：顶部时钟已删，但时钟小组件仍以这组值为默认（组件实例样式可覆盖）
    timeFontWeight: 400, // 时钟 / 日期 字体粗细（默认 400，原来好看的细体）
    timeFontSize: 80,    // 时钟字号基准 px（日期按比例缩放）
    timeColor: '#ffffff',// 时钟 / 日期 字体颜色（六位十六进制）
    tabColor: '#ffffff', // 标签下方名称 字体颜色（六位十六进制）
    // v0.10：图标分散程度 1~12，越大格子间距越大、整页占比越松（整数）
    iconSpread: 3,
    // v0.10：图标底板背景（全局）。iconBg 为六位十六进制，空 = 用默认毛玻璃；
    // iconBgOpacity 为 0~100（0 = 完全透明，即「无背景」）；单个图标可覆盖
    iconBg: '',
    iconBgOpacity: 22,
    // v0.10：字体（空 = 系统默认）。fontFamily 作用于整页，timeFont 只作用于时钟/日期
    fontFamily: '',
    timeFont: '',
    // ---- 手机端适配（屏宽 <= 760px 生效，与桌面端互不干扰）----
    mobileColumns: 4,       // 手机端每行标签个数
    mobileIconSize: 38,     // 手机端图标大小 px
    mobileTimeSize: 40,     // 手机端时钟字号 px
    mobileTabFontSize: 12,  // 手机端标签名称字号 px
    mobileMaxTabs: 0,       // 手机端最多显示标签数量，0 = 全部显示
    // v0.9：小组件 / 分组名称显示（名字放在框外底部，与图标下沿齐平）
    showWidgetName: true,   // 是否显示小组件名称
    showGroupName: true,    // 是否显示分组名称
    // v0.11：日间 / 夜间主题。mode = day | night | auto(跟随系统) | time(自定义时段)
    // 每个主题各自带一套背景与文字颜色；textColor 留空 = 沿用全局 tabColor（时钟组件用内置白色）
    // bgMode = inherit(沿用站点背景) | image(用 bgImage) | grad(用 bgColor1→bgColor2 渐变)
    theme: {
      mode: 'night',
      dayStart: '07:00',
      dayEnd: '19:00',
      day: {
        bgMode: 'image', bgImage: '/bg/dawn.jpg',
        bgColor1: '#f0f7ff', bgColor2: '#c2d7f0',
        textColor: '#16203a', panel: 'light'
      },
      night: {
        bgMode: 'inherit', bgImage: '',
        bgColor1: '#0f1b2d', bgColor2: '#1b3a5c',
        textColor: '', panel: 'dark'
      }
    }
  },
  // v0.6：多分页面。每个页面拥有独立的标签 / 小组件 / 分组 / 排序，
  // 首页左侧竖排切换栏切换；页面名可自定义。
  // layout.order 混排 id：'g:<分组id>' / 'w:<小组件id>' / 't:<标签id>'
  pages: [
    {
      id: 'p1',
      name: '首页',
      icon: 'preset:home', // v0.7：分页面图标（preset:xxx 内置线条图标 / 图片 URL / 空=首字）
      layout: {
        // v0.12：第一排 16 个标签（正好 16 列），第二排起是 4+8+4 三块小组件
        order: [
          't:t1','t:t2','t:t3','t:t4','t:t5','t:t6','t:t7','t:t8',
          't:t9','t:t10','t:t11','t:t12','t:t13','t:t14','t:t15','t:t16',
          'w:calendar','w:image','w:weather'
        ],
        publicReorder: false, // v0.3 起固定 false：排序必须先登录（服务端 /api/order 强制鉴权）
        // v0.5：拖动排序时是否自动补位（其他图标顺延）。false = 仅与目标交换位置
        autoCompact: true
      },
      // v0.5 分组：'g:<id>' 参与首页混排；分组内的标签不再出现在顶层 order 中
      // v0.6 增加 span / rowSpan（分组卡片大小，像小组件一样可缩放）
      groups: [],
      // v0.4 小组件实例：可重复添加、各自独立大小与内容
      // type: weather | calendar | image | clock | search；span: 占用列数；rowSpan: 占用行数
      // image/link: 单图兼容字段；images:[{url,link}] + scroll/scrollInterval: 多图滚动模式
      // v0.5 style: 每个实例独立的字体/字号/颜色/背景/特效
      // v1.0.3：时间与搜索框也小组件化 —— 时钟 6×2、搜索框 10×1（横向与日历/图片/天气同一行拼满 16 列）
      widgets: [
        { id: 'topclock', type: 'clock', span: 6, rowSpan: 2, name: '时间', image: '', link: '', images: [], scroll: false, scrollInterval: 4, style: {} },
        { id: 'topsearch', type: 'search', span: 10, rowSpan: 1, name: '搜索', image: '', link: '', images: [], scroll: false, scrollInterval: 4, style: {} },
        { id: 'calendar', type: 'calendar', span: 4, rowSpan: 4, image: '', link: '', images: [], scroll: false, scrollInterval: 4, style: {} },
        { id: 'image', type: 'image', span: 8, rowSpan: 4,
          image: '', link: '',
          // v1.0：三张广告图 —— OnlyTab → icons+ → Webhook-To
          images: [
            { url: '/ads/onlytab.webp', link: 'https://onlytab.325hub.top' },
            { url: '/ads/iconsplus.webp', link: 'https://iconsplus.325hub.top' },
            { url: '/ads/webhook-to.webp', link: 'https://webhook-to.325hub.top' }
          ],
          scroll: true, scrollInterval: 5, style: {} },
        { id: 'weather', type: 'weather', span: 4, rowSpan: 4, image: '', link: '', images: [], scroll: false, scrollInterval: 4, style: {} }
      ],
      // v1.0：16 个标签 = 13 个常用国内站点 + 3 个自有项目（图标取自各自项目的正式 logo）
      tabs: [
        { id: 't1', name: '百度', url: 'https://www.baidu.com', icon: '/icons/baidu.png' },
        { id: 't2', name: '哔哩哔哩', url: 'https://www.bilibili.com', icon: '/icons/bilibili.png' },
        { id: 't3', name: '豆瓣', url: 'https://www.douban.com', icon: '/icons/douban.png' },
        { id: 't4', name: '百度地图', url: 'https://map.baidu.com', icon: '/icons/baidumap.png' },
        { id: 't5', name: 'DeepSeek', url: 'https://www.deepseek.com', icon: '/icons/deepseek.png' },
        { id: 't6', name: '通义千问', url: 'https://tongyi.aliyun.com', icon: '/icons/qwen.png' },
        { id: 't7', name: '豆包', url: 'https://www.doubao.com', icon: '/icons/doubao.png' },
        { id: 't8', name: 'Kimi', url: 'https://www.kimi.com', icon: '/icons/kimi.png' },
        { id: 't9', name: '魔搭社区', url: 'https://modelscope.cn', icon: '/icons/modelscope.png' },
        { id: 't10', name: '阿里云', url: 'https://www.aliyun.com', icon: '/icons/aliyun.png' },
        { id: 't11', name: '腾讯云', url: 'https://cloud.tencent.com', icon: '/icons/tencentcloud.png' },
        { id: 't12', name: '飞牛 NAS', url: 'https://www.fnnas.com', icon: '/icons/fnos.png' },
        { id: 't13', name: '1Panel', url: 'https://1panel.cn', icon: '/icons/1panel.png' },
        { id: 't14', name: 'OnlyTab', url: 'https://onlytab.325hub.top', icon: '/icons/onlytab.svg' },
        { id: 't15', name: 'icons+', url: 'https://iconsplus.325hub.top', icon: '/icons/iconsplus.svg' },
        { id: 't16', name: 'Webhook-To', url: 'https://webhook-to.325hub.top', icon: '/icons/webhook-to.svg' }
      ]
    },
    // v1.1：分组演示页 —— 用本地图标把常用站点归类到 4 个分组，展示分组功能。
    // 4 组桌面 2×2（每组 span4/rowSpan3），手机端每组占满一行竖排。
    {
      id: 'p2',
      name: '分组',
      icon: 'preset:grid',
      groups: [
        { id: 'gsearch', name: '搜索引擎', span: 4, rowSpan: 3 },
        { id: 'gai', name: 'AI 工具', span: 4, rowSpan: 3 },
        { id: 'gdev', name: '开发运维', span: 4, rowSpan: 3 },
        { id: 'glife', name: '影音生活', span: 4, rowSpan: 3 }
      ],
      // 显式放一个天气组件，避免 normalizePage 用默认三组件兜底（避免混入广告轮播）
      widgets: [
        { id: 'weather', type: 'weather', span: 4, rowSpan: 3, image: '', link: '', images: [], scroll: false, scrollInterval: 4, style: {} }
      ],
      tabs: [
        { id: 's1', name: '百度', url: 'https://www.baidu.com', icon: '/icons/baidu.png', group: 'gsearch' },
        { id: 's2', name: '必应', url: 'https://www.bing.com', icon: '/icons/engine-bing.svg', group: 'gsearch' },
        { id: 's3', name: 'Google', url: 'https://www.google.com', icon: '/icons/google.png', group: 'gsearch' },
        { id: 's4', name: '搜狗', url: 'https://www.sogou.com', icon: '/icons/engine-sogou.svg', group: 'gsearch' },
        { id: 'a1', name: 'DeepSeek', url: 'https://www.deepseek.com', icon: '/icons/deepseek.png', group: 'gai' },
        { id: 'a2', name: '通义千问', url: 'https://tongyi.aliyun.com', icon: '/icons/qwen.png', group: 'gai' },
        { id: 'a3', name: '豆包', url: 'https://www.doubao.com', icon: '/icons/doubao.png', group: 'gai' },
        { id: 'a4', name: 'Kimi', url: 'https://www.kimi.com', icon: '/icons/kimi.png', group: 'gai' },
        { id: 'a5', name: 'ChatGPT', url: 'https://chatgpt.com', icon: '/icons/chatgpt.png', group: 'gai' },
        { id: 'a6', name: 'Claude', url: 'https://claude.ai', icon: '/icons/claude.png', group: 'gai' },
        { id: 'd1', name: 'GitHub', url: 'https://github.com', icon: '/icons/github.png', group: 'gdev' },
        { id: 'd2', name: 'Gitea', url: 'https://gitea.com', icon: '/icons/gitea.png', group: 'gdev' },
        { id: 'd3', name: 'Docker', url: 'https://hub.docker.com', icon: '/icons/docker.png', group: 'gdev' },
        { id: 'd4', name: '1Panel', url: 'https://1panel.cn', icon: '/icons/1panel.png', group: 'gdev' },
        { id: 'd5', name: '阿里云', url: 'https://www.aliyun.com', icon: '/icons/aliyun.png', group: 'gdev' },
        { id: 'd6', name: '腾讯云', url: 'https://cloud.tencent.com', icon: '/icons/tencentcloud.png', group: 'gdev' },
        { id: 'l1', name: '哔哩哔哩', url: 'https://www.bilibili.com', icon: '/icons/bilibili.png', group: 'glife' },
        { id: 'l2', name: '豆瓣', url: 'https://www.douban.com', icon: '/icons/douban.png', group: 'glife' },
        { id: 'l3', name: '网易云音乐', url: 'https://music.163.com', icon: '', group: 'glife' },
        { id: 'l4', name: 'Netflix', url: 'https://www.netflix.com', icon: '/icons/netflix.png', group: 'glife' },
        { id: 'l5', name: 'YouTube', url: 'https://www.youtube.com', icon: '/icons/youtube.png', group: 'glife' },
        { id: 'l6', name: '高清地图', url: 'https://map.baidu.com', icon: '/icons/baidumap.png', group: 'glife' }
      ],
      layout: {
        order: ['g:gsearch', 'g:gai', 'g:gdev', 'g:glife'],
        publicReorder: false,
        autoCompact: true
      }
    }
  ],
  // 图标托管（xg-icons-hub）地址，仅用于自定义外链图标代理；内置预设图标已本地化到 public/icons
  iconHub: 'http://192.168.9.126:28080',
  account: null, // 管理员账号（运行时由 initAccount 填充：{user, salt, hash, avatar}）
  // v0.7：普通用户。每人拥有独立的分页面（标签 / 组件 / 分组 / 顺序）。
  // v0.8：登录后看到自己的 pages；未登录访客看到的是下方 guest.pages（访客公开页）。
  users: [],
  // v0.8：访客公开页 —— 与管理员自己的分页面完全独立，由管理员在控制台「访客公开页」里单独维护。
  // 首次升级时自动复制一份当前分页面，保证老站点访问效果不变。
  guest: { pages: [] },
  // v0.8：注册申请（需管理员审批）。只保存 salt/hash，通过后才转成正式用户。
  registrations: [],
  // v0.9：可编辑的预设图标库（控制台「标签 → 预设图标」里可增删改）。空数组 = 用前端内置的一套
  presets: [],
  // v1.0：新手指引。home = 首页「开站指引」（off 关闭 / first 只看一次 / always 每次都看）
  //                admin = 控制台指引（off / first）
  guide: { home: 'first', admin: 'first' }
};
// v0.10：内置预设图标（用于「导出预设」在用户尚未自定义时给出一份完整清单）
const DEFAULT_PRESETS = ('百度=/icons/baidu.png|Google=/icons/google.png|GitHub=/icons/github.png|哔哩哔哩=/icons/bilibili.png|YouTube=/icons/youtube.png' +
  '|' +
  'ChatGPT=/icons/chatgpt.png|DeepSeek=/icons/deepseek.png|Claude=/icons/claude.png|Gemini=/icons/gemini.png|Notion=/icons/notion.png' +
  '|' +
  'Telegram=/icons/telegram.png|豆瓣=/icons/douban.png|百度地图=/icons/baidumap.png|CloudFlare=/icons/cloudflare.png|Docker=/icons/docker.png' +
  '|' +
  'HomeAssistant=/icons/homeassistant.png|Vaultwarden=/icons/vaultwarden.png|天气=/icons/weather.png|immich=/icons/immich.png|Netflix=/icons/netflix.png' +
  '|' +
  'Cursor=/icons/cursor.png|Kimi=/icons/kimi.png|通义千问=/icons/qwen.png|豆包=/icons/doubao.png|Grok=/icons/grok.png' +
  '|' +
  'Manus=/icons/manus.png|Perplexity=/icons/perplexity.png|NVIDIA=/icons/nvidia.png|HuggingFace=/icons/huggingface.png|魔搭=/icons/modelscope.png' +
  '|' +
  'Ollama=/icons/ollama.png|VS Code=/icons/vscode.png|AWS=/icons/aws.png|阿里云=/icons/aliyun.png|腾讯云=/icons/tencentcloud.png' +
  '|' +
  '华为云=/icons/huawei.png|1Panel=/icons/1panel.png|AList=/icons/alist.png|AdGuard=/icons/adguard.png|Emby=/icons/emby.png' +
  '|' +
  'Jellyfin=/icons/jellyfin.png|Gitea=/icons/gitea.png|Grafana=/icons/grafana.png|Nextcloud=/icons/nextcloud.png|Node.js=/icons/nodejs.png' +
  '|' +
  'Python=/icons/python.png|PostgreSQL=/icons/postgresql.png|MySQL=/icons/mysql.png|青龙=/icons/qinglong.png|Uptime Kuma=/icons/uptimekuma.png' +
  '|' +
  'Tailscale=/icons/tailscale.png|RustDesk=/icons/rustdesk.png|WordPress=/icons/wordpress.png|qBittorrent=/icons/qbittorrent.png|飞牛 NAS=/icons/fnos.png' +
  '|' +
  '绿联 NAS=/icons/ugos.png|群晖=/icons/synology.png|OpenWrt=/icons/openwrt.png|Ubuntu=/icons/ubuntu.png|115网盘=/icons/115.png' +
  '|' +
  'PayPal=/icons/paypal.png|FlowUs=/icons/flowus.png|哪吒监控=/icons/nezha.png')
  .split('|').filter(Boolean).map((s) => {
    const i = s.lastIndexOf('=');
    return { name: s.slice(0, i), url: s.slice(i + 1) };
  });

// 默认页模板（归一化时作为小组件兜底）
const DEFAULT_PAGE = DEFAULT_CONFIG.pages[0];

// ---------- 配置读写 ----------
function deepMerge(base, override) {
  if (Array.isArray(base)) return Array.isArray(override) ? override : base;
  if (base && typeof base === 'object') {
    const out = Array.isArray(base) ? [] : {};
    for (const k of Object.keys(base)) {
      out[k] = (override && k in override) ? deepMerge(base[k], override[k]) : base[k];
    }
    // 保留 override 中多出来的键（如自定义引擎）
    if (override && typeof override === 'object' && !Array.isArray(override)) {
      for (const k of Object.keys(override)) {
        if (!(k in out)) out[k] = override[k];
      }
    }
    return out;
  }
  return override === undefined ? base : override;
}

// v0.4：管理员可把「当前样式 / 标签 / 顺序」保存为全局默认，写入 DEFAULT_FILE。
// 之后「恢复默认」与新设备都以此为准；未保存过则回退到内置 DEFAULT_CONFIG。
function effectiveDefault() {
  try {
    const raw = fs.readFileSync(DEFAULT_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const merged = deepMerge(DEFAULT_CONFIG, parsed);
    // v0.6：global-default.json 若是旧扁平结构，转成单页
    if (!Array.isArray(parsed.pages) && (parsed.tabs || parsed.widgets || parsed.layout)) {
      merged.pages = [{
        id: 'p1', name: '首页',
        tabs: parsed.tabs, widgets: parsed.widgets,
        groups: parsed.groups, layout: parsed.layout
      }];
    }
    return merged;
  } catch (e) {
    return JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  }
}

function loadConfig() {
  const base = effectiveDefault();
  try {
    const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    // v0.6：磁盘上是旧扁平结构（没有 pages）时，先就地转成单页再合并，
    // 否则 deepMerge 会用默认页盖掉旧配置里的标签/组件/分组/顺序。
    if (parsed && !Array.isArray(parsed.pages) &&
        (parsed.tabs || parsed.widgets || parsed.groups || parsed.layout)) {
      const p1 = {
        id: 'p1', name: '首页',
        tabs: Array.isArray(parsed.tabs) ? parsed.tabs : [],
        widgets: Array.isArray(parsed.widgets) ? parsed.widgets : [],
        groups: Array.isArray(parsed.groups) ? parsed.groups : [],
        layout: (parsed.layout && typeof parsed.layout === 'object') ? parsed.layout : { order: [] }
      };
      delete parsed.tabs; delete parsed.widgets; delete parsed.groups; delete parsed.layout;
      parsed.pages = [p1];
    }
    return deepMerge(base, parsed);
  } catch (e) {
    // 文件不存在或损坏，写入默认配置
    saveConfig(base);
    return base;
  }
}

function saveConfig(cfg) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const tmp = CONFIG_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2));
  fs.renameSync(tmp, CONFIG_FILE); // 原子写入
}

let config = loadConfig();

// ---------- v0.2 配置迁移 ----------
// 1) 给历史标签补稳定 id（拖动排序依赖 id）
// 2) 生成首页混排顺序（旧版本没有 layout 时：两个小组件在前，标签按原顺序在后）
// 3) v0.2 迁移标记保留（历史配置兼容），原时钟粗细升级逻辑已随顶部时钟一起移除
// v0.5：单个小组件的独立样式归一化（空值 = 跟随全局）
const WIDGET_EFFECTS = ['none', 'glow', 'shadow', 'neon'];
function hex6(v) {
  v = String(v == null ? '' : v).trim();
  return /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : '';
}
// v0.11：日间 / 夜间主题归一化（模式、时段、两套背景与文字颜色）
function sanitizeTheme(t) {
  t = (t && typeof t === 'object') ? t : {};
  const mode = ['day', 'night', 'auto', 'time'].indexOf(t.mode) >= 0 ? t.mode : 'night';
  const hhmm = (v, def) => {
    const s = String(v == null ? '' : v).trim();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) return def;
    return s;
  };
  const one = (x) => {
    x = (x && typeof x === 'object') ? x : {};
    const bgMode = ['inherit', 'image', 'grad'].indexOf(x.bgMode) >= 0 ? x.bgMode : 'inherit';
    let img = String(x.bgImage || '').slice(0, 800);
    if (img && !/^(https?:\/\/|\/|data:image\/)/i.test(img)) img = ''; // 防 javascript: 等注入
    const c1 = hex6(x.bgColor1) || '#eaf3ff';
    const c2 = hex6(x.bgColor2) || '#c3d8f7';
    return {
      bgMode: bgMode,
      bgImage: img,
      bgColor1: c1,
      bgColor2: c2,
      textColor: hex6(x.textColor),           // 空 = 沿用全局 tabColor（时钟组件用内置白色）
      panel: x.panel === 'light' ? 'light' : 'dark'
    };
  };
  return {
    mode: mode,
    dayStart: hhmm(t.dayStart, '07:00'),
    dayEnd: hhmm(t.dayEnd, '19:00'),
    day: one(t.day || { bgMode: 'image', bgImage: '/bg/dawn.jpg', textColor: '#16203a', panel: 'light' }),
    night: one(t.night || { bgMode: 'inherit', panel: 'dark' })
  };
}
function normWidgetStyle(s) {
  s = s || {};
  let fw = parseInt(s.fontWeight, 10); if (!fw || fw < 100) fw = 0; if (fw > 900) fw = 900;
  let fs = parseInt(s.fontSize, 10); if (!fs || fs < 10) fs = 0; if (fs > 40) fs = 40;
  let op = parseInt(s.bgOpacity, 10); if (isNaN(op) || op < 0) op = 14; if (op > 100) op = 100;
  let blur = parseInt(s.blur, 10); if (isNaN(blur) || blur < 0) blur = -1; if (blur > 40) blur = 40;
  let radius = parseInt(s.radius, 10); if (isNaN(radius) || radius < 0) radius = -1; if (radius > 40) radius = 40;
  // v1.0.4：外框颜色 / 透明度（-1 = 跟随类型默认），名称显示开关（null = 跟随默认）
  let bop = parseInt(s.borderOpacity, 10); if (isNaN(bop)) bop = -1; if (bop < 0) bop = -1; if (bop > 100) bop = 100;
  // v1.0.5：阴影档位（-1 跟随 / 0 无 / 1 浅 / 2 中 / 3 深），时钟字号缩放（0 自动撑满，30-100 %）
  let sh = parseInt(s.shadow, 10); if (isNaN(sh) || sh < 0) sh = -1; if (sh > 3) sh = 3;
  let sc = parseInt(s.scale, 10); if (isNaN(sc) || sc <= 0) sc = 0; if (sc > 0 && sc < 30) sc = 30; if (sc > 100) sc = 100;
  // v1.0.8：分组图标间距（-1 = 自动均匀分布，0-24px 固定）
  let gp = parseInt(s.gap, 10); if (isNaN(gp) || gp < 0) gp = -1; if (gp > 24) gp = 24;
  const fam = String(s.fontFamily || '').slice(0, 120);
  return {
    fontFamily: /^[a-zA-Z0-9 ,'"\u4e00-\u9fa5_-]*$/.test(fam) ? fam : '',
    fontWeight: fw, fontSize: fs,
    color: hex6(s.color), bg: hex6(s.bg), bgOpacity: op,
    blur: blur, radius: radius,
    effect: WIDGET_EFFECTS.indexOf(s.effect) > -1 ? s.effect : 'none',
    border: hex6(s.border), borderOpacity: bop,
    shadow: sh, scale: sc, gap: gp,
    showName: (s.showName === true || s.showName === false) ? s.showName : null
  };
}
// v1.0.4：小组件「类型默认样式」——控制台里按类型配置，首页实例留空的字段跟随它
// v1.0.12：新增 todo（待办清单）/ anniv（纪念日志数）/ notice（公告栏）/ quote（每日一言）
const WIDGET_TYPES = ['weather', 'calendar', 'image', 'clock', 'search', 'countdown', 'clockAnalog', 'clockDigital', 'stopwatch', 'timer',
  'todo', 'anniv', 'notice', 'quote'];
function normTypeStyles(v) {
  const out = {};
  WIDGET_TYPES.forEach((t) => {
    const s = v && v[t];
    if (s && typeof s === 'object' && !Array.isArray(s)) out[t] = normWidgetStyle(s);
  });
  return out;
}
// 分组内标签不参与顶层排序
function topLevelValid(page) {
  const widgetIds = (page.widgets || []).map((w) => 'w:' + w.id);
  const groupIds = (page.groups || []).map((g) => 'g:' + g.id);
  const tabIds = (page.tabs || []).filter((t) => !t.group).map((t) => 't:' + t.id);
  return groupIds.concat(widgetIds, tabIds);
}

// v0.6：按 id 取页面，找不到时回退第一页；v0.7 支持直接传 pages 数组
function getPage(container, pageId) {
  const ps = Array.isArray(container) ? container : ((container && container.pages) || []);
  const id = String(pageId || '');
  const found = ps.find((p) => p.id === id);
  return found || ps[0];
}

// 单个页面的归一化：标签 / 小组件 / 分组 / 排序 / 图标
function normalizePage(page) {
  page.name = String(page.name || '').slice(0, 24);
  // v0.7：分页面图标。preset:xxx = 内置线条图标；http(s)/uploads 开头 = 图片；空 = 显示名称首字
  page.icon = String(page.icon || '').slice(0, 500);
  page.tabs = Array.isArray(page.tabs) ? page.tabs : [];
  const used = new Set();
  page.tabs.forEach((t) => { if (t && t.id) used.add(t.id); });
  let seq = 1;
  const nextId = () => { while (used.has('t' + seq)) seq++; const id = 't' + seq++; used.add(id); return id; };
  const seen = new Set();
  page.tabs = page.tabs.filter(Boolean).map((t) => {
    if (!t.id || seen.has(t.id)) t.id = nextId();
    seen.add(t.id);
    // v0.10：单个图标可自定义底板背景（'' = 跟随全局）
    let ibo = parseInt(t.iconBgOpacity, 10);
    if (isNaN(ibo)) ibo = -1; if (ibo > 100) ibo = 100;
    // v1.0.1：内外网双地址。url 为兼容字段（双地址都空时回退）；至少保留一份可用地址。
    let urlLan = String(t.urlLan == null ? '' : t.urlLan).trim().slice(0, 800);
    let urlWan = String(t.urlWan == null ? '' : t.urlWan).trim().slice(0, 800);
    let url = String(t.url || '').trim().slice(0, 800);
    if (!urlLan && !urlWan) { // 老数据：用 url 回填双地址
      urlLan = url; urlWan = url;
    } else if (!url) { // 新数据缺兼容字段：补一份
      url = urlWan || urlLan;
    }
    return {
      id: String(t.id).slice(0, 40),
      name: String(t.name || '').slice(0, 60),
      url: url,
      urlLan: urlLan,
      urlWan: urlWan,
      icon: String(t.icon || '').slice(0, 800),
      group: String(t.group || '').slice(0, 40),
      iconBg: hex6(t.iconBg),
      iconBgOpacity: ibo
    };
  });

  // 小组件实例迁移：v0.3 引入 widgets 数组；v0.4 增加 rowSpan / images / scroll
  const DEFAULT_WIDGETS = JSON.parse(JSON.stringify(DEFAULT_PAGE.widgets));
  if (!Array.isArray(page.widgets) || !page.widgets.length) page.widgets = DEFAULT_WIDGETS;
  const wids = new Set();
  page.widgets = page.widgets.filter(Boolean).map((w, i) => {
    let id = String(w.id || '').replace(/[^a-zA-Z0-9_-]/g, '') || ('w' + (i + 1));
    if (wids.has(id)) id = id + '_' + (i + 1);
    wids.add(id);
    // v1.0.10：新增 countdown(倒数日) / clockAnalog(表盘钟) / clockDigital(电子表钟) / stopwatch(秒表) / timer(计时器)
    const type = (['weather', 'calendar', 'image', 'clock', 'search', 'countdown', 'clockAnalog', 'clockDigital', 'stopwatch', 'timer'].indexOf(w.type) > -1) ? w.type : 'calendar';
    let span = parseInt(w.span, 10); if (!span || span < 1) span = 4; if (span > 16) span = 16;
    let rowSpan = parseInt(w.rowSpan, 10); if (!rowSpan) rowSpan = 2; if (rowSpan < 1) rowSpan = 1; if (rowSpan > 8) rowSpan = 8;
    // 多图：兼容旧的单图 image/link；images 里每项为 {url, link}
    let images = [];
    if (Array.isArray(w.images)) {
      images = w.images.slice(0, 30).filter(Boolean).map(function (im) {
        return { url: String((im && im.url) || ''), link: String((im && im.link) || '') };
      });
    }
    const scroll = !!(w && w.scroll);
    let scrollInterval = parseInt(w.scrollInterval, 10); if (!scrollInterval || scrollInterval < 1) scrollInterval = 4; if (scrollInterval > 60) scrollInterval = 60;
    return { id: id, type: type, span: span, rowSpan: rowSpan,
      name: String((w && w.name) || '').slice(0, 40), // v0.9：小组件显示名称（框外底部）
      image: String(w.image || ''), link: String(w.link || ''),
      images: images, scroll: scroll, scrollInterval: scrollInterval,
      // v1.0.10：倒数日的标题与目标日期（YYYY-MM-DD）
      title: String((w && w.title) || '').slice(0, 60),
      target: String((w && w.target) || '').slice(0, 32),
      // v1.0.12：待办清单 / 公告栏 / 每日一言
      text: String((w && w.text) || '').slice(0, 2000),
      author: String((w && w.author) || '').slice(0, 60),
      todos: (Array.isArray(w && w.todos) ? w.todos : []).slice(0, 50).map(function (td) {
        return { text: String((td && td.text) || '').slice(0, 120), done: !!(td && td.done) };
      }).filter(function (td) { return td.text; }),
      style: normWidgetStyle(w.style) };
  });

  // v0.5：分组归一化。分组内标签只在 groups 内，不占顶层 order
  // v0.6：分组卡片大小 span / rowSpan（像小组件一样可缩放）
  // v1.0.7：分组样式（背景 / 外框 / 毛玻璃 / 圆角 / 阴影 / 特效 / 名称开关）随分组持久化
  page.groups = (Array.isArray(page.groups) ? page.groups : []).slice(0, 60).filter(Boolean).map((g, i) => {
    const id = String((g && g.id) || '').replace(/[^a-zA-Z0-9_-]/g, '') || ('g' + (i + 1));
    let span = parseInt(g.span, 10); if (!span || span < 1) span = 3; if (span > 12) span = 12;
    let rowSpan = parseInt(g.rowSpan, 10); if (!rowSpan || rowSpan < 1) rowSpan = 2; if (rowSpan > 6) rowSpan = 6;
    return { id: id, name: String((g && g.name) || '新建分组').slice(0, 40), span: span, rowSpan: rowSpan,
      style: normWidgetStyle(g.style) };
  });
  const gidSet = new Set();
  page.groups.forEach((g, i) => {
    if (gidSet.has(g.id)) g.id = g.id + '_' + (i + 1);
    gidSet.add(g.id);
  });
  page.tabs.forEach((t) => {
    t.group = gidSet.has(t.group) ? t.group : '';
  });
  // 清掉空分组（分组内没有任何标签时自动消失）
  page.groups = page.groups.filter((g) => page.tabs.some((t) => t.group === g.id));

  const valid = topLevelValid(page);
  const posted = (page.layout && Array.isArray(page.layout.order)) ? page.layout.order : [];
  let order = posted.filter((x) => typeof x === 'string' && valid.indexOf(x) > -1);
  order = order.filter((x, i) => order.indexOf(x) === i);
  valid.forEach((x) => { if (order.indexOf(x) < 0) order.push(x); });
  // v0.3：无论旧配置如何，排序都需登录；v0.5：保留「自动补位」开关
  // v1.0.7：layout.pos / layout.posMobile 必须保留（之前每次重启都会被剥掉，靠前端缓存回填兜底）
  const keepPos = (page.layout && page.layout.pos && typeof page.layout.pos === 'object' && !Array.isArray(page.layout.pos))
    ? page.layout.pos : {};
  const keepPosM = (page.layout && page.layout.posMobile && typeof page.layout.posMobile === 'object' && !Array.isArray(page.layout.posMobile))
    ? page.layout.posMobile : {};
  page.layout = {
    order: order,
    publicReorder: false,
    autoCompact: !(page.layout && page.layout.autoCompact === false),
    pos: keepPos,
    posMobile: keepPosM
  };
  return page;
}

// v0.7：整组分页面归一化（个人页保存 / 新建用户时复用）
// v1.0.10：整页复制时重映射坐标表 key（'t:id' / 'g:id' / 'w:id'）
function remapKeys(pos, remapT, remapG, remapW) {
  if (!pos || typeof pos !== 'object' || Array.isArray(pos)) return {};
  const out = {};
  Object.keys(pos).forEach((k) => {
    const pre = k.slice(0, 2);
    const id = k.slice(2);
    const table = pre === 't:' ? remapT : pre === 'g:' ? remapG : pre === 'w:' ? remapW : null;
    const nid = table ? (table[id] || id) : id;
    out[pre + nid] = pos[k];
  });
  return out;
}

function normalizePages(list, limit) {
  const ids = new Set();
  const cap = limit || 12;
  let out = (Array.isArray(list) ? list : []).slice(0, cap).filter(Boolean).map((p, i) => {
    let id = String((p && p.id) || '').replace(/[^a-zA-Z0-9_-]/g, '') || ('p' + (i + 1));
    if (ids.has(id)) id = id + '_' + (i + 1);
    ids.add(id);
    return normalizePage({
      id: id,
      name: String((p && p.name) || ('页面' + (i + 1))).slice(0, 24),
      icon: p && p.icon,
      tabs: p && p.tabs, widgets: p && p.widgets,
      groups: p && p.groups, layout: p && p.layout
    });
  });
  if (!out.length) out = [normalizePage({ id: 'p1', name: '首页', icon: 'preset:home' })];
  return out;
}

function migrateConfig(cfg) {
  // v0.6：把旧的扁平结构（tabs/widgets/groups/layout）迁移为单页 pages
  if (!Array.isArray(cfg.pages) || !cfg.pages.length) {
    const p1 = {
      id: 'p1', name: '首页',
      tabs: Array.isArray(cfg.tabs) ? cfg.tabs : JSON.parse(JSON.stringify(DEFAULT_PAGE.tabs)),
      widgets: Array.isArray(cfg.widgets) && cfg.widgets.length ? cfg.widgets : JSON.parse(JSON.stringify(DEFAULT_PAGE.widgets)),
      groups: Array.isArray(cfg.groups) ? cfg.groups : [],
      layout: cfg.layout || JSON.parse(JSON.stringify(DEFAULT_PAGE.layout))
    };
    cfg.pages = [p1];
  }
  const pids = new Set();
  cfg.pages = cfg.pages.slice(0, 20).filter(Boolean).map((p, i) => {
    let id = String((p && p.id) || '').replace(/[^a-zA-Z0-9_-]/g, '') || ('p' + (i + 1));
    if (pids.has(id)) id = id + '_' + (i + 1);
    pids.add(id);
    return normalizePage({
      id: id,
      name: String((p && p.name) || ('页面' + (i + 1))).slice(0, 24),
      icon: p && p.icon,
      tabs: p && p.tabs, widgets: p && p.widgets,
      groups: p && p.groups, layout: p && p.layout
    });
  });
  if (!cfg.pages.length) cfg.pages = [normalizePage({ id: 'p1', name: '首页', icon: 'preset:home' })];
  // 扁平字段已并入 pages，不再保留（避免控制台读到两套数据）
  delete cfg.tabs; delete cfg.widgets; delete cfg.groups; delete cfg.layout;

  // v0.7：普通用户列表（管理员账号仍在 cfg.account）
  if (!Array.isArray(cfg.users)) cfg.users = [];
  const uids = new Set();
  cfg.users = cfg.users.slice(0, 50).filter((u) => u && u.user && u.salt && u.hash).map((u) => {
    let id = String(u.id || '').replace(/[^a-zA-Z0-9_-]/g, '') || ('u' + crypto.randomBytes(4).toString('hex'));
    if (uids.has(id)) id = id + '_' + crypto.randomBytes(2).toString('hex');
    uids.add(id);
    let pages = Array.isArray(u.pages) && u.pages.length ? u.pages.slice(0, 12) : [];
    pages = pages.map((p, i) => normalizePage({
      id: String((p && p.id) || ('p' + (i + 1))).replace(/[^a-zA-Z0-9_-]/g, '') || ('p' + (i + 1)),
      name: String((p && p.name) || ('页面' + (i + 1))).slice(0, 24),
      icon: p && p.icon,
      tabs: p && p.tabs, widgets: p && p.widgets,
      groups: p && p.groups, layout: p && p.layout
    }));
    if (!pages.length) pages = [normalizePage({ id: 'p1', name: '首页', icon: 'preset:home' })];
    return {
      id: id,
      user: String(u.user).slice(0, 40),
      salt: String(u.salt), hash: String(u.hash),
      role: 'user',
      // v1.0.10：管理员协管 —— 开启后该用户拥有管理员权限（可进控制台、编辑全站与访客页）
      isAdmin: u.isAdmin === true,
      canEdit: u.canEdit !== false,
      canUpload: u.canUpload !== false,
      avatar: String(u.avatar || '').slice(0, 800), // v0.8：头像（图片 URL，空 = 用户名首字）
      createdAt: Number(u.createdAt) || Date.now(),
      pages: pages
    };
  });

  // v0.8：访客公开页（独立于管理员自己的分页面）。首次升级时复制当前页作为初始内容。
  if (!cfg.guest || typeof cfg.guest !== 'object') cfg.guest = {};
  const guestPages = Array.isArray(cfg.guest.pages) ? cfg.guest.pages : [];
  cfg.guest.pages = guestPages.length
    ? normalizePages(guestPages, 12)
    : normalizePages(JSON.parse(JSON.stringify(cfg.pages)), 12);

  // v0.8：注册申请（待管理员审批），只保留结构完整的记录
  cfg.registrations = (Array.isArray(cfg.registrations) ? cfg.registrations : [])
    .slice(0, 50).filter((r) => r && r.user && r.salt && r.hash).map((r) => ({
      id: String(r.id || '').replace(/[^a-zA-Z0-9_-]/g, '') || ('r' + crypto.randomBytes(5).toString('hex')),
      user: String(r.user).slice(0, 40),
      salt: String(r.salt), hash: String(r.hash),
      note: String(r.note || '').slice(0, 200),
      createdAt: Number(r.createdAt) || Date.now()
    }));

  // 管理员头像字段（老配置没有时补空）
  if (cfg.account && cfg.account.user) cfg.account.avatar = String(cfg.account.avatar || '').slice(0, 800);

  // v0.9：小组件 / 分组名称开关（布尔，缺省为显示）
  if (cfg.style) {
    cfg.style.showWidgetName = cfg.style.showWidgetName !== false;
    cfg.style.showGroupName = cfg.style.showGroupName !== false;
    // v0.10：全局图标底板背景 / 字体
    cfg.style.iconBg = hex6(cfg.style.iconBg);
    let ibo = parseInt(cfg.style.iconBgOpacity, 10);
    if (isNaN(ibo)) ibo = 22; if (ibo < 0) ibo = 0; if (ibo > 100) ibo = 100;
    cfg.style.iconBgOpacity = ibo;
    const famSafe = (v) => {
      const s = String(v || '').slice(0, 160);
      return /^[a-zA-Z0-9 ,'"\u4e00-\u9fa5_-]*$/.test(s) ? s : '';
    };
    cfg.style.fontFamily = famSafe(cfg.style.fontFamily);
    cfg.style.timeFont = famSafe(cfg.style.timeFont);
    // v1.0.11：时钟小组件的默认字重 / 字号 / 颜色（空值 = 保留默认）
    const clamped = (v, lo, hi, def) => { const n = parseInt(v, 10); return isNaN(n) ? def : Math.max(lo, Math.min(hi, n)); };
    cfg.style.timeFontWeight = clamped(cfg.style.timeFontWeight, 100, 900, 400);
    cfg.style.timeFontSize = clamped(cfg.style.timeFontSize, 32, 160, 80);
    cfg.style.mobileTimeSize = clamped(cfg.style.mobileTimeSize, 30, 80, 40);
    cfg.style.mobileTabFontSize = clamped(cfg.style.mobileTabFontSize, 10, 20, 12);
    cfg.style.timeColor = hex6(cfg.style.timeColor) || '#ffffff';
    cfg.style.tabColor = hex6(cfg.style.tabColor) || '#ffffff';
    let sp = parseInt(cfg.style.iconSpread, 10);
    if (!sp || sp < 1) sp = 3; if (sp > 12) sp = 12;
    cfg.style.iconSpread = sp;
    // v0.11：日间 / 夜间主题（模式 + 两套背景与文字颜色）
    cfg.style.theme = sanitizeTheme(cfg.style.theme);
  }
  // v0.9：可编辑预设图标库（名称 + 图片地址，最多 200 条）
  cfg.presets = (Array.isArray(cfg.presets) ? cfg.presets : []).slice(0, 200)
    .filter((p) => p && typeof p === 'object')
    .map((p) => ({
      name: String(p.name || '').slice(0, 30),
      url: /^(https?:\/\/|\/|data:image\/)/i.test(String(p.url || '')) ? String(p.url).slice(0, 800) : ''
    }))
    .filter((p) => p.name && p.url);

  // v1.0.11：原一次性时钟字重升级已无意义，只保留内部标记（删标记会让迁移重跑）
  cfg._v02 = true;
  // v0.3：老配置若仍停留在 openmeteo 且从未手动改过，切到国内公开源
  if (!cfg._v03) {
    if (cfg.weather && cfg.weather.provider === 'openmeteo') cfg.weather.provider = 'chinaweather';
    cfg._v03 = true;
  }
  // v0.4：版权默认文案升级（仅在仍是旧默认值、用户未自定义时替换）
  if (!cfg._v04) {
    if (cfg.site && cfg.site.copyright === '© 2026 OnlyTab') cfg.site.copyright = 'Fromeverywhere © 2026 OnlyTab';
    cfg._v04 = true;
  }
  // v1.0：版权信息改为通行的「产品名 © 年份 版权所有者」，旧默认值一并升级
  if (!cfg._v10) {
    if (cfg.site && cfg.site.copyright === 'Fromeverywhere © 2026 OnlyTab') {
      cfg.site.copyright = 'OnlyTab © 2026 Fromeverywhere';
    }
    cfg._v10 = true;
  }
  // v1.1：补一页「分组」演示页，展示分组功能（幂等：已存在 id=p2 或名为「分组」的页则跳过）。
  // 只补管理员 pages 与访客 guest.pages，不动普通用户自己的分页面。
  if (!cfg._v11) {
    const groupPageTpl = JSON.parse(JSON.stringify(DEFAULT_CONFIG.pages[1]));
    const hasGroupPage = (list) => (Array.isArray(list) && list.some((p) =>
      p && (p.id === 'p2' || String(p.name || '') === '分组')));
    if (!hasGroupPage(cfg.pages) && cfg.pages.length < 12) {
      cfg.pages.push(normalizePage(JSON.parse(JSON.stringify(groupPageTpl))));
    }
    if (!hasGroupPage(cfg.guest && cfg.guest.pages) && cfg.guest && Array.isArray(cfg.guest.pages) && cfg.guest.pages.length < 12) {
      cfg.guest.pages.push(normalizePage(JSON.parse(JSON.stringify(groupPageTpl))));
    }
    cfg._v11 = true;
  }
  // v1.0.1：内外网双地址。为每个已存在的标签补 urlLan/urlWan（幂等：已有字段不覆盖）。
  // 遍历管理员 pages、guest.pages、以及所有普通用户 pages。只加字段，不改分页面/分组结构。
  if (!cfg._v12) {
    const fillTab = (t) => {
      if (!t || typeof t !== 'object') return;
      if (typeof t.urlLan !== 'string') t.urlLan = String(t.url || '');
      if (typeof t.urlWan !== 'string') t.urlWan = String(t.url || '');
      if (typeof t.url !== 'string') t.url = String(t.urlWan || t.urlLan || '');
    };
    const fillPages = (list) => {
      if (!Array.isArray(list)) return;
      list.forEach((p) => { if (p && Array.isArray(p.tabs)) p.tabs.forEach(fillTab); });
    };
    fillPages(cfg.pages);
    fillPages(cfg.guest && cfg.guest.pages);
    if (Array.isArray(cfg.users)) cfg.users.forEach((u) => { if (u) fillPages(u.pages); });
    // netMode 默认值由 deepMerge 补齐，这里做范围钳制
    if (!cfg.netMode || typeof cfg.netMode !== 'object') cfg.netMode = JSON.parse(JSON.stringify(DEFAULT_CONFIG.netMode));
    cfg.netMode.enabled = cfg.netMode.enabled === true;
    cfg.netMode.ddnsHost = String(cfg.netMode.ddnsHost || '').slice(0, 253);
    cfg.netMode.ipv6Prefix = String(cfg.netMode.ipv6Prefix || '').slice(0, 100);
    cfg._v12 = true;
  }
  // v1.0.3 覆盖版：时间 / 搜索框小组件化。给没有时钟、搜索组件的页面各注入一个默认实例
  // （时钟 6×2、搜索框 10×1，插到混排最前面），已有对应组件的页面不动；删掉组件会回退到顶部固定显示。
  // 遍历管理员 pages、guest.pages、以及所有普通用户 pages。
  if (!cfg._v13) {
    const inject = (list) => {
      if (!Array.isArray(list)) return;
      list.forEach((p) => {
        if (!p || typeof p !== 'object') return;
        if (!Array.isArray(p.widgets)) p.widgets = [];
        const hasClock = p.widgets.some((w) => w && w.type === 'clock');
        const hasSearch = p.widgets.some((w) => w && w.type === 'search');
        const add = [];
        if (!hasSearch) add.push({ id: 'topsearch', type: 'search', span: 10, rowSpan: 1, name: '搜索', image: '', link: '', images: [], scroll: false, scrollInterval: 4, style: {} });
        if (!hasClock) add.push({ id: 'topclock', type: 'clock', span: 6, rowSpan: 2, name: '时间', image: '', link: '', images: [], scroll: false, scrollInterval: 4, style: {} });
        if (!add.length) return;
        // 同名 id 冲突时后缀化，避免覆盖已有实例
        const ids = new Set(p.widgets.map((w) => String(w && w.id || '')));
        add.forEach((w) => { if (ids.has(w.id)) w.id = w.id + '_x'; });
        p.widgets = add.concat(p.widgets);
        if (!p.layout || typeof p.layout !== 'object' || !Array.isArray(p.layout.order)) p.layout = { order: [], autoCompact: true };
        p.layout.order = add.map((w) => 'w:' + w.id).concat((p.layout.order || []).filter((x) => x !== 'w:topclock' && x !== 'w:topsearch'));
      });
    };
    inject(cfg.pages);
    inject(cfg.guest && cfg.guest.pages);
    if (Array.isArray(cfg.users)) cfg.users.forEach((u) => { if (u) inject(u.pages); });
    cfg._v13 = true;
  }
  // 归一化 v0.4 新增字段（deepMerge 已补默认，这里做范围钳制）
  if (cfg.style) {
    // v0.10：分散程度上限从 6 放宽到 12（与前端滑块一致）
    let sp = parseInt(cfg.style.iconSpread, 10); if (!sp || sp < 1) sp = 3; if (sp > 12) sp = 12;
    cfg.style.iconSpread = sp;
  }
  if (cfg.site) {
    if (['none', 'blur', 'rain'].indexOf(cfg.site.bgFxMode) < 0) cfg.site.bgFxMode = 'none';
    let fx = parseInt(cfg.site.bgFxIntensity, 10); if (isNaN(fx) || fx < 0) fx = 8; if (fx > 20) fx = 20;
    cfg.site.bgFxIntensity = fx;
    if (cfg.site.policeIcon === undefined) cfg.site.policeIcon = true;
    cfg.site.customCss = String(cfg.site.customCss || '').slice(0, 20000); // v0.5
    // v1.0：是否允许未登录访客调整访客公开页（只写浏览器 localStorage）
    cfg.site.guestEdit = cfg.site.guestEdit === true;
    // v1.0.7：手机端独立编辑布局开关（默认关，防手机 4 列坐标打乱电脑 16 列布局）
    cfg.site.allowMobileEdit = cfg.site.allowMobileEdit === true;
  }
  // v1.0：新手指引开关 —— home: off(关闭) | first(仅首次) | always(每次都显示)；admin: off | first
  if (!cfg.guide || typeof cfg.guide !== 'object') cfg.guide = { home: 'first', admin: 'first' };
  if (['off', 'first', 'always'].indexOf(cfg.guide.home) < 0) cfg.guide.home = 'first';
  if (['off', 'first'].indexOf(cfg.guide.admin) < 0) cfg.guide.admin = 'first';
  // v0.5：搜索引擎图标（老配置没有 icon 字段时按 key 补齐，保证首页用图标而非文字）
  const ENGINE_ICONS = {
    baidu: '/icons/baidu.png', bing: '/icons/engine-bing.svg',
    google: '/icons/google.png', sogou: '/icons/engine-sogou.svg', so: '/icons/engine-360.svg'
  };
  if (cfg.search && Array.isArray(cfg.search.engines)) {
    cfg.search.engines = cfg.search.engines.slice(0, 20).filter(Boolean).map((e) => ({
      key: String(e.key || '').slice(0, 40) || ('e' + Date.now()),
      name: String(e.name || '').slice(0, 40),
      url: String(e.url || '').slice(0, 500),
      icon: String(e.icon || ENGINE_ICONS[e.key] || '').slice(0, 500)
    }));
  }
  return cfg;
}
config = migrateConfig(config);
saveConfig(config);

// 公开配置：剔除账号、私钥与所有内部字段（不做分页面替换）
function sanitizeConfig(cfg) {
  const out = {};
  Object.keys(cfg).forEach((k) => { if (k.charAt(0) !== '_') out[k] = cfg[k]; });
  delete out.account; // 账号 salt/hash 绝不公开
  delete out.users;   // v0.7：普通用户（含 hash 与个人分页面）也不公开
  delete out.registrations; // v0.8：注册申请（含 hash）不公开
  if (out.weather) {
    const w = Object.assign({}, out.weather);
    delete w.qweatherPrivateKey;
    delete w.qweatherKey;
    out.weather = w;
  }
  // v1.0.11：icons+ 适配参数只保留四个字符串字段（token 只读且需在图片 URL 中下发）
  if (out.iconsplus && typeof out.iconsplus === 'object') {
    const ip = out.iconsplus;
    out.iconsplus = {
      base: String(ip.base || '').slice(0, 300),
      apiPath: String(ip.apiPath || '/api/icon').slice(0, 200),
      token: String(ip.token || '').slice(0, 300),
      format: String(ip.format || '').slice(0, 40)
    };
  }
  // v0.10：预设图标库。用户没自定义过时下发内置清单，首页的图标选择弹层 / 控制台的预设管理都能直接用
  out.presets = (Array.isArray(cfg.presets) && cfg.presets.length)
    ? cfg.presets.map((p) => ({ name: p.name, url: p.url }))
    : DEFAULT_PRESETS.map((p) => ({ name: p.name, url: p.url }));
  return out;
}
function cloneJSON(v) {
  try { return JSON.parse(JSON.stringify(v)); } catch (e) { return []; }
}
// v0.8：未登录 / 公开接口只输出「访客公开页」，管理员自己的分页面不外泄
function publicConfig(cfg) {
  const out = sanitizeConfig(cfg);
  out.pages = cloneJSON((cfg.guest && cfg.guest.pages) || []);
  out.guestMode = true;
  delete out.guest;
  return out;
}
// v0.8：已登录管理员视角 —— 自己的 pages + 访客公开页（控制台编辑用）
function adminConfigView(cfg) {
  const out = sanitizeConfig(cfg);
  out.pages = cloneJSON(cfg.pages || []);
  out.guest = { pages: cloneJSON((cfg.guest && cfg.guest.pages) || []) };
  out.guestMode = false;
  return out;
}

// ---------- 账号 / 会话（v0.7：管理员 + 普通用户） ----------
// 管理员账号仍是 config.account（默认 admin / OnlyTab，可在控制台修改）；
// 普通用户存放在 config.users[]，每人拥有独立 pages。
// 会话持久化到 DATA_DIR/sessions.json（180 天），并记录角色与用户 id。
const SESSIONS = new Map(); // token -> { exp, role, user, uid }

function loadSessions() {
  try {
    const arr = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8'));
    const now = Date.now();
    (Array.isArray(arr) ? arr : []).forEach((o) => {
      if (!o || typeof o.t !== 'string' || o.t.length < 16 || !(o.exp > now)) return;
      // 兼容 v0.6 及更早的 {t, exp} 纯过期时间格式：一律视为管理员会话
      let role = o.role === 'user' ? 'user' : 'admin';
      // v1.0.10：被设为管理员协管的普通用户，会话按管理员待遇加载
      if (role === 'user' && o.uid) {
        const u = (config.users || []).find((x) => x && x.id === String(o.uid));
        if (u && u.isAdmin === true) role = 'admin';
      }
      SESSIONS.set(o.t, {
        exp: o.exp,
        role: role,
        user: String(o.user || 'admin'),
        uid: String(o.uid || '')
      });
    });
  } catch (e) { /* 首次运行没有文件，忽略 */ }
}
function saveSessions() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const now = Date.now();
    const arr = [];
    SESSIONS.forEach((s, t) => {
      if (s && s.exp > now) arr.push({ t: t, exp: s.exp, role: s.role, user: s.user, uid: s.uid });
    });
    const tmp = SESSION_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(arr));
    fs.renameSync(tmp, SESSION_FILE);
  } catch (e) { /* 写盘失败不影响当前会话 */ }
}
function createSession(meta) {
  const token = crypto.randomBytes(24).toString('hex');
  const m = meta || {};
  SESSIONS.set(token, {
    exp: Date.now() + SESSION_TTL,
    role: m.role === 'user' ? 'user' : 'admin',
    user: String(m.user || 'admin'),
    uid: String(m.uid || '')
  });
  saveSessions();
  return token;
}
function destroySession(t) {
  if (SESSIONS.delete(t)) saveSessions();
}
loadSessions();

function sha256Hex(s) { return crypto.createHash('sha256').update(s, 'utf8').digest('hex'); }
// v0.8：头像地址只接受 http(s) / 站内路径 / data:image，挡掉 javascript: 等危险 scheme
function normAvatar(v) {
  const s = String(v == null ? '' : v).trim().slice(0, 800);
  if (!s) return '';
  return /^(https?:\/\/|\/|data:image\/)/i.test(s) ? s : '';
}
function makeAccount(user, pass) {
  const salt = crypto.randomBytes(8).toString('hex');
  return { user: user, salt: salt, hash: sha256Hex(salt + ':' + pass) };
}
function verifyAccount(acc, user, pass) {
  if (!acc || !acc.user || !acc.hash || !acc.salt) return false;
  if (user !== acc.user) return false;
  const h = sha256Hex(acc.salt + ':' + pass);
  try { return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(acc.hash, 'hex')); }
  catch (e) { return false; }
}

// 初始化账号：环境变量 > 已保存 > 内置默认
(function initAccount() {
  if (ADMIN_USER && ADMIN_PASSWORD) {
    config.account = makeAccount(ADMIN_USER, ADMIN_PASSWORD);
    saveConfig(config);
  } else if (!config.account || !config.account.user || !config.account.hash) {
    config.account = makeAccount('admin', 'OnlyTab');
    saveConfig(config);
  }
  if (!config.account.avatar) config.account.avatar = '';
})();

// ---------- 工具 ----------
function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj);
  // v1.0.12：API 一律 no-store —— 保存后立刻回读不能拿到缓存的旧配置（也是 EdgeOne 缓存的安全前提）
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

// ---------- v1.0.1：内外网自动判定辅助 ----------
// 取访问者公网出口 IP：XFF 首段 → X-Real-IP → socket。otab 的 nginx 已正确传 XFF/X-Real-IP。
function visitorIP(req) {
  const xff = String(req.headers['x-forwarded-for'] || '');
  let ip = xff ? xff.split(',')[0].trim() : '';
  if (!ip) ip = String(req.headers['x-real-ip'] || '').trim();
  if (!ip) ip = String((req.socket && req.socket.remoteAddress) || '').trim();
  if (ip.indexOf('::ffff:') === 0) ip = ip.slice(7); // IPv4-mapped IPv6
  return ip;
}
const DNS_CACHE = new Map(); // host -> { at, v4, v6 }
const DNS_TTL = 60 * 1000;
function validDdnsHost(h) {
  h = String(h || '').trim().toLowerCase().replace(/\.$/, '');
  if (!h || h.length > 253) return '';
  // 仅允许域名，拒绝 IP 字面量与非法字符（防 DNS 探测滥用）
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h) || h.includes(':')) return '';
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h)) return '';
  return h;
}
// 服务端 IPv6 前缀压缩比对（与前端 v6PrefixOf 同语义）：支持 /NN 掩码或前缀串。
// 前缀串至少按 4 组（/64）比对：只填 1~2 组是运营商级前缀，会把同运营商用户全部误判成内网。
function v6PrefixKey(addr, prefix) {
  addr = String(addr || '').toLowerCase().split('%')[0];
  if (!addr || addr.indexOf(':') < 0) return '';
  const half = addr.split('::');
  const head = half[0] ? half[0].split(':') : [];
  const tail = half.length > 1 && half[1] ? half[1].split(':') : [];
  let groups = head.concat(tail);
  const missing = 8 - groups.length;
  if (half.length > 1 && missing > 0) groups = head.concat(new Array(missing).fill('0')).concat(tail);
  let n = 4; // 缺省 /64：同一条宽带下所有设备共享 /64，接口标识不同
  const m = String(prefix || '').match(/\/(\d{1,3})/);
  if (m) n = Math.max(1, Math.min(8, Math.ceil(parseInt(m[1], 10) / 16)));
  else if (prefix && /^[0-9a-f:]+$/i.test(prefix)) {
    n = Math.max(4, Math.min(8, prefix.split(':').filter(Boolean).length));
  }
  return groups.slice(0, n).join(':');
}

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('dns timeout')), ms))]);
}
// 解析 DDNS 域名 A/AAAA；成功写缓存，失败用缓存兜底并标记 stale。
async function resolveDdns(host) {
  const h = validDdnsHost(host);
  if (!h) return { ok: false, error: 'invalid host', v4: '', v6: '' };
  const cached = DNS_CACHE.get(h);
  if (cached && Date.now() - cached.at < DNS_TTL) {
    return { ok: true, v4: cached.v4, v6: cached.v6, cached: true };
  }
  try {
    const res = await withTimeout(dns.lookup(h, { all: true, verbatim: true }), 2200);
    const v4 = (res.find((r) => r.family === 4) || {}).address || '';
    const v6 = (res.find((r) => r.family === 6) || {}).address || '';
    DNS_CACHE.set(h, { at: Date.now(), v4, v6 });
    // 顺带回写到 config 缓存（DNS 失败时永久兜底）
    if (config && config.netMode) {
      let dirty = false;
      if (v4 && config.netMode.ddnsV4 !== v4) { config.netMode.ddnsV4 = v4; dirty = true; }
      if (v6 && config.netMode.ddnsV6 !== v6) { config.netMode.ddnsV6 = v6; dirty = true; }
      if (dirty) { try { saveConfig(config); } catch (e) {} }
    }
    return { ok: true, v4, v6 };
  } catch (e) {
    if (cached) return { ok: true, v4: cached.v4, v6: cached.v6, stale: true };
    return {
      ok: false, error: e.message || 'resolve failed',
      v4: (config && config.netMode && config.netMode.ddnsV4) || '',
      v6: (config && config.netMode && config.netMode.ddnsV6) || ''
    };
  }
}

function readBody(req, limit = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('payload too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// 检查管理接口鉴权：需持有有效且未过期的会话 token（v0.5：持久化，重启后依然有效）
// v0.7：返回会话对象 { exp, role, user, uid }，未登录返回 null
function authInfo(req) {
  const t = String(req.headers['x-admin-token'] || '');
  if (!t) return null;
  const s = SESSIONS.get(t);
  if (!s) return null;
  if (s.exp < Date.now()) { destroySession(t); return null; }
  return s;
}
function authOK(req) { return !!authInfo(req); }
function isAdmin(req) { const s = authInfo(req); return !!s && s.role === 'admin'; }

// v0.7：会话对应的「可编辑分页面容器」。管理员改自己的 pages，普通用户改自己的 pages
// v0.8：scope='guest' 时改的是访客公开页（仅管理员可用）
function findUser(uid) {
  return (config.users || []).find((u) => u.id === String(uid || '')) || null;
}
// v1.0.3：普通用户权限（管理员不受限）。用户对象上 canEdit / canUpload 缺省视为允许，
// 管理员在「用户管理」里可随时开/关，改动即时生效（不需要该用户重新登录）。
function userPerms(sess) {
  if (!sess) return { edit: false, upload: false };
  if (sess.role === 'admin') return { edit: true, upload: true };
  const u = findUser(sess.uid);
  return {
    edit: !!u && u.canEdit !== false,
    upload: !!u && u.canUpload !== false
  };
}
// 写入端点统一拦截：普通用户没有编辑权限时返回 403
function denyNoEdit(sess, res) {
  if (sess && sess.role === 'user' && !userPerms(sess).edit) {
    sendJSON(res, 403, { error: '当前账号没有编辑权限，请联系管理员开启' });
    return true;
  }
  return false;
}
function pagesOf(sess, scope) {
  if (!sess) return null;
  if (scope === 'guest') {
    if (sess.role !== 'admin') return null;
    if (!config.guest) config.guest = { pages: [] };
    if (!Array.isArray(config.guest.pages) || !config.guest.pages.length) {
      config.guest.pages = normalizePages(cloneJSON(config.pages));
    }
    return config.guest.pages;
  }
  if (sess.role === 'admin') return config.pages;
  const u = findUser(sess.uid);
  if (!u) return null;
  if (!Array.isArray(u.pages) || !u.pages.length) {
    u.pages = [normalizePage({ id: 'p1', name: '首页', icon: 'preset:home' })];
  }
  return u.pages;
}
// 从请求体里取作用域（默认 'mine'）
function scopeOf(body) {
  return (body && body.scope === 'guest') ? 'guest' : 'mine';
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

// 安全地把请求路径映射到某个根目录下的真实文件，防止目录穿越
function safeResolve(rootDir, urlPath) {
  const decoded = decodeURIComponent(urlPath);
  const full = path.normalize(path.join(rootDir, decoded));
  if (!full.startsWith(rootDir)) return null;
  return full;
}

function serveStatic(res, filePath) {
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); res.end('Not Found'); return; }
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    };
    // 上传目录里可能残留历史 svg/html/js：即便被当文档打开也禁脚本，杜绝同源存储型 XSS。
    if (filePath.indexOf(UPLOAD_DIR) === 0 && ['.svg', '.html', '.htm', '.js', '.mjs'].indexOf(ext) > -1) {
      headers['Content-Security-Policy'] = "default-src 'none'; sandbox";
      headers['Content-Disposition'] = 'attachment';
    }
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
}

// ---------- 服务端对外请求（用于国内源天气 / IP 定位，避免浏览器跨域） ----------
const httpsMod = require('https');
const httpMod = require('http');

function fetchText(url, timeoutMs, extraHeaders) {
  return new Promise((resolve, reject) => {
    let redirects = 0;
    function go(u) {
      const mod = u.startsWith('https') ? httpsMod : httpMod;
      const req = mod.get(u, {
        headers: Object.assign({ 'User-Agent': 'OnlyTab/1.0', 'Accept': 'application/json' }, extraHeaders || {})
      }, (res) => {
        const loc = res.headers.location;
        if (res.statusCode >= 300 && res.statusCode < 400 && loc && redirects < 4) {
          redirects++; res.resume();
          return go(new URL(loc, u).toString());
        }
        if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (c) => { data += c; });
        res.on('end', () => resolve(data));
      });
      req.on('error', reject);
      req.setTimeout(timeoutMs || 8000, () => req.destroy(new Error('timeout')));
    }
    go(url);
  });
}

// 二进制拉取（用于图标代理）：返回 { buffer, contentType }
function fetchBuffer(url, timeoutMs, extraHeaders) {
  return new Promise((resolve, reject) => {
    let redirects = 0;
    function go(u) {
      const mod = u.startsWith('https') ? httpsMod : httpMod;
      const req = mod.get(u, {
        headers: Object.assign({ 'User-Agent': 'OnlyTab/1.0' }, extraHeaders || {})
      }, (res) => {
        const loc = res.headers.location;
        if (res.statusCode >= 300 && res.statusCode < 400 && loc && redirects < 4) {
          redirects++; res.resume();
          return go(new URL(loc, u).toString());
        }
        if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ buffer: Buffer.concat(chunks), contentType: res.headers['content-type'] || 'application/octet-stream' }));
      });
      req.on('error', reject);
      req.setTimeout(timeoutMs || 8000, () => req.destroy(new Error('timeout')));
    }
    go(url);
  });
}

// 缓存：loc / wx 均落盘持久化（v0.3），重启后首屏直接用缓存秒开；icon 仅内存 1h
const _cache = { loc: {}, wx: {}, icon: {} };
const CACHE_FILE = path.join(DATA_DIR, 'runtime-cache.json');

function loadPersistentCache() {
  try {
    const o = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    if (o && typeof o === 'object') {
      if (o.loc && typeof o.loc === 'object') Object.assign(_cache.loc, o.loc);
      if (o.wx && typeof o.wx === 'object') Object.assign(_cache.wx, o.wx);
    }
  } catch (e) {}
}
function savePersistentCache() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = CACHE_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ loc: _cache.loc, wx: _cache.wx }));
    fs.renameSync(tmp, CACHE_FILE);
  } catch (e) {}
}
// 启动时载入持久化缓存
loadPersistentCache();
// 定期把内存缓存刷盘（定位/天气成功时也会即时刷）；unref 避免阻止进程退出
try { setInterval(savePersistentCache, 10 * 60000).unref(); } catch (e) { setInterval(savePersistentCache, 10 * 60000); }

function cacheGet(type, key, fn, opts) {
  const c = _cache[type];
  const hit = c[key];
  const now = Date.now();
  const persistent = (type === 'wx' || type === 'loc');
  const ttl = (opts && opts.ttl) || (type === 'wx' ? 6 * 60 * 60000 : 60 * 60000);
  if (hit && now - hit.t < ttl) return Promise.resolve(hit.v);
  return fn().then((v) => {
    c[key] = { t: now, v };
    if (persistent) savePersistentCache();
    return v;
  }).catch((e) => { if (hit) return hit.v; throw e; });
}

// 国内 IP 定位（依次尝试国内源，最后回退 ipapi.co）
function pickIPCity(j) {
  const info = (j.ipdata && j.ipdata.info) || {};
  const city = j.city || info.city || (j.addr ? j.addr.replace(/^中国\s*/, '').trim().split(/\s+/)[0] : '');
  const province = j.province || info.province || j.region || '';
  if (!city) return '';
  return (province && city.indexOf(province) === -1 ? province + '·' + city : city);
}

// 多源并行，取最快成功者；单个源超时不再拖慢首屏天气（旧实现串行最坏 21s）
async function geoByIP() {
  const sources = [
    'https://www.ip.cn/api/index?ip=&type=0',
    'https://api.vore.top/api/IPdata',
    'https://ipapi.co/json/'
  ];
  const tasks = sources.map(async (s) => {
    const j = JSON.parse(await fetchText(s, 3000));
    const city = pickIPCity(j);
    if (!city) throw new Error('no city');
    return { city: city };
  });
  try { return await Promise.any(tasks); }
  catch (e) { return { city: '' }; }
}

// 生成和风天气 JWT（Ed25519 / EdDSA 签名，按官方规范）
function makeQweatherJWT(privatePem, kid, projectId) {
  const header = { alg: 'EdDSA', kid: kid };
  const now = Math.floor(Date.now() / 1000);
  const payload = { sub: projectId, iat: now - 30, exp: now + 900 };
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const data = b64(header) + '.' + b64(payload);
  const key = crypto.createPrivateKey(privatePem);
  const sig = crypto.sign(null, Buffer.from(data), key).toString('base64url');
  return data + '.' + sig;
}

// 和风天气是否已完成 JWT 配置（v0.2 起不再支持旧版 ?key=）
function qweatherReady(cfg) {
  const w = cfg.weather || {};
  return !!(w.qweatherPrivateKey && w.qweatherKid && w.qweatherProjectId);
}
function qweatherHeaders(cfg) {
  const w = cfg.weather || {};
  return { Authorization: 'Bearer ' + makeQweatherJWT(w.qweatherPrivateKey, w.qweatherKid, w.qweatherProjectId) };
}

// 生成 Ed25519 密钥对（用于和风 JWT）：返回 { privateKey(PEM), publicKey(PEM) }
function genQweatherKeyPair() {
  const pair = crypto.generateKeyPairSync('ed25519');
  return {
    privateKey: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }),
    publicKey: pair.publicKey.export({ type: 'spki', format: 'pem' })
  };
}

// 城市名 -> 经纬度（和风已配 JWT 时用和风地理编码，否则 Open-Meteo）
async function geocode(city, cfg) {
  if (qweatherReady(cfg)) {
    try {
      const j = JSON.parse(await fetchText(
        'https://geoapi.qweather.com/v2/city/lookup?location=' + encodeURIComponent(city), 7000, qweatherHeaders(cfg)));
      if (j.location && j.location[0]) {
        const l = j.location[0];
        return { name: l.name, lat: parseFloat(l.lat), lon: parseFloat(l.lon) };
      }
    } catch (e) {}
  }
  const j = JSON.parse(await fetchText(
    'https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(city) + '&count=1&language=zh', 7000));
  if (j.results && j.results[0]) {
    const r = j.results[0];
    return { name: r.name, lat: r.latitude, lon: r.longitude };
  }
  throw new Error('城市解析失败');
}

async function resolveLocation(cfg) {
  let cityName;
  if (cfg.weather.mode === 'custom' && cfg.weather.city) cityName = cfg.weather.city;
  else {
    let g = {};
    try { g = await geoByIP(); } catch (e) {}
    cityName = g.city || '';
    // 内网 / NAS 上 IP 定位常不可用：退回配置城市或默认城市，保证首页天气仍可用
    if (!cityName) cityName = cfg.weather.city || '北京';
  }
  // 中国天气网按城市码取数，不需要经纬度，也不依赖国际地理编码
  if (cfg.weather.provider === 'chinaweather') {
    return { name: cityName, city: cityName, lat: 0, lon: 0, cityOnly: true };
  }
  // 国际地理编码同样可能不可用；失败时退化成「仅城市」，由 /api/weather 自动切国内源
  try {
    const coords = await geocode(cityName, cfg);
    return { name: coords.name || cityName, city: cityName, lat: coords.lat, lon: coords.lon };
  } catch (e) {
    return { name: cityName, city: cityName, lat: 0, lon: 0, cityOnly: true, degraded: true };
  }
}

async function openMeteo(lat, lon) {
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
    '&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min' +
    '&timezone=auto&forecast_days=6';
  const j = JSON.parse(await fetchText(url, 8000));
  const d = j.daily;
  const daily = [];
  for (let i = 0; i < d.time.length; i++) {
    daily.push({ date: d.time[i], code: d.weather_code[i], min: d.temperature_2m_min[i], max: d.temperature_2m_max[i] });
  }
  return {
    city: '', temp: Math.round(j.current.temperature_2m), code: j.current.weather_code,
    high: Math.round(d.temperature_2m_max[0]), low: Math.round(d.temperature_2m_min[0]), daily: daily
  };
}

async function qweather(lat, lon, cfg) {
  const loc = lon + ',' + lat;
  const headers = qweatherHeaders(cfg);
  const base = 'https://devapi.qweather.com/v7/weather/';
  const [nowT, dT] = await Promise.all([
    fetchText(base + 'now?location=' + loc, 8000, headers),
    fetchText(base + '7d?location=' + loc, 8000, headers)
  ]);
  const now = JSON.parse(nowT).now;
  const daily = JSON.parse(dT).daily;
  const fc = daily.map((x) => ({ date: x.fxDate, code: x.iconDay, min: +x.tempMin, max: +x.tempMax, text: x.textDay }));
  return {
    city: '', temp: Math.round(+now.temp), code: now.icon, text: now.text,
    high: Math.round(+daily[0].tempMax), low: Math.round(+daily[0].tempMin), daily: fc
  };
}

// ---------- 中国天气网（国内源，免登录 / 免密钥） ----------
const CWC_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
  'Referer': 'http://www.weather.com.cn/'
};
// 中国天气网天气现象代码 -> 文案（首页据文案匹配表情）
const CWC_CODE = {
  '00': '晴', '01': '多云', '02': '阴', '03': '阵雨', '04': '雷阵雨', '05': '雷阵雨伴冰雹',
  '06': '雨夹雪', '07': '小雨', '08': '中雨', '09': '大雨', '10': '暴雨', '11': '大暴雨',
  '12': '特大暴雨', '13': '阵雪', '14': '小雪', '15': '中雪', '16': '大雪', '17': '暴雪',
  '18': '雾', '19': '冻雨', '20': '沙尘暴', '21': '小到中雨', '22': '中到大雨', '23': '大到暴雨',
  '24': '暴雨到大暴雨', '25': '大暴雨到特大暴雨', '26': '小到中雪', '27': '中到大雪',
  '28': '大到暴雪', '29': '浮尘', '30': '扬沙', '31': '强沙尘暴', '32': '浓雾',
  '49': '霾', '53': '中度霾', '54': '重度霾', '99': '未知'
};
function cwcText(code) {
  const c = String(code == null ? '' : code).replace(/^[dn]/, '').slice(0, 2);
  return CWC_CODE[c] || CWC_CODE[String(code)] || '未知';
}

// 城市名 -> 中国天气网 9 位城市码
async function chinaWeatherCityCode(city) {
  const name = String(city || '').split(/[·\s,，]/).pop().replace(/(市|地区|自治州)$/, '');
  if (!name) throw new Error('缺少城市名');
  const t = await fetchText('http://toy1.weather.com.cn/search?cityname=' + encodeURIComponent(name), 8000, CWC_HEADERS);
  const s = t.trim().replace(/^\(+/, '').replace(/\)+;?\s*$/, '');
  let arr;
  try { arr = JSON.parse(s); } catch (e) { throw new Error('城市码解析失败'); }
  for (const it of (arr || [])) {
    const code = String((it && it.ref) || '').split('~')[0];
    if (/^\d{9}$/.test(code)) return code;
  }
  throw new Error('未找到城市码：' + name);
}

// 从 "var name = {...};" 形式中提取 JSON 对象（按花括号配对，避免正则截断嵌套）
function extractJSObject(text, name) {
  const re = new RegExp('var\\s+' + name + '\\s*=\\s*');
  const m = re.exec(text);
  if (!m) return null;
  const start = m.index + m[0].length;
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) { try { return JSON.parse(text.slice(start, i + 1)); } catch (e) { return null; } } }
  }
  return null;
}

async function chinaWeather(city) {
  const code = await chinaWeatherCityCode(city);
  const t = await fetchText('http://d1.weather.com.cn/weather_index/' + code + '.html', 8000, CWC_HEADERS);
  const sk = extractJSObject(t, 'dataSK');
  const fc = extractJSObject(t, 'fc');
  if (!sk) throw new Error('中国天气网返回异常');
  const list = (fc && Array.isArray(fc.f)) ? fc.f : [];
  if (!list.length) throw new Error('无预报数据');
  const year = new Date().getFullYear();
  const daily = list.slice(0, 6).map((x) => {
    const md = String(x.fi || '').split('/');
    const mm = (md[0] || '1').padStart(2, '0');
    const dd = (md[1] || '1').padStart(2, '0');
    return {
      date: year + '-' + mm + '-' + dd,
      code: 0,
      text: cwcText(x.fa),
      min: Math.round(+x.fd),
      max: Math.round(+x.fc)
    };
  });
  return {
    city: sk.cityname || city,
    temp: Math.round(+sk.temp),
    code: 0,
    text: sk.weather || cwcText(list[0].fa),
    high: daily[0].max,
    low: daily[0].min,
    daily: daily
  };
}

// 城市名 -> 大致经纬度（仅在国内源失败且无经纬度时兜底 Open-Meteo 用）
const FALLBACK_COORDS = {
  '北京': [39.90, 116.41], '上海': [31.23, 121.47], '广州': [23.13, 113.26],
  '深圳': [22.54, 114.06], '杭州': [30.27, 120.15], '成都': [30.57, 104.07],
  '重庆': [29.56, 106.55], '武汉': [30.59, 114.30], '西安': [34.34, 108.94],
  '南京': [32.06, 118.80], '天津': [39.08, 117.20], '苏州': [31.30, 120.58]
};
function fallbackCoords(city) {
  const name = String(city || '').replace(/^.*·/, '').replace(/(市|地区)$/, '');
  return FALLBACK_COORDS[name] || null;
}

async function getWeather(cfg, lat, lon, city) {
  const provider = (cfg.weather && cfg.weather.provider) || 'chinaweather';
  const theCity = city || (cfg.weather && cfg.weather.city) || '北京';
  async function fallback() {
    // 主源失败：再试一次国内源（用兜底城市），随后 Open-Meteo（经纬度或城市兜底表）
    try { return await chinaWeather(theCity); } catch (e) { /* 下一源 */ }
    let la = +lat || 0, lo = +lon || 0;
    if (!la || !lo) {
      const fb = fallbackCoords(theCity);
      if (fb) { la = fb[0]; lo = fb[1]; }
    }
    if (la && lo) {
      try { return await openMeteo(la, lo); } catch (e) { /* 全失败 */ }
    }
    throw new Error('所有天气源均不可用');
  }
  try {
    if (provider === 'chinaweather') return await chinaWeather(theCity);
    if (provider === 'qweather') {
      if (qweatherReady(cfg) && lat && lon) return await qweather(lat, lon, cfg);
      return await chinaWeather(theCity); // JWT 未配置完整时给可用的国内源
    }
    // 定位退化（lat/lon 为 0）时不要拿 (0,0) 去查赤道天气，直接走国内源
    if (!lat || !lon) return await fallback();
    return await openMeteo(lat, lon);
  } catch (e) {
    return await fallback();
  }
}

// ---------- 路由 ----------
// v0.8：注册提交的简单节流（同一 IP 10 分钟内最多 5 次）
const REG_RATE = new Map(); // ip -> { n, t }
const server = http.createServer(async (req, res) => {
  const parsed = new URL(req.url, 'http://localhost');
  const pathname = parsed.pathname;

  try {
    // 健康检查
    if (pathname === '/healthz') { sendJSON(res, 200, { ok: true }); return; }

    // 配置读取（公开：供首页使用）。
    // v0.8：未登录返回「访客公开页」；管理员会话返回自己的 pages + guest（控制台编辑用）。
    if (pathname === '/api/config' && req.method === 'GET') {
      const view = isAdmin(req) ? adminConfigView(config) : publicConfig(config);
      view.ver = APP_VERSION; // v1.0.3：前端展示版本号（控制台左上角标签）
      sendJSON(res, 200, view);
      return;
    }

    // 登录：用户名 + 密码 -> 会话 token
    if (pathname === '/api/login' && req.method === 'POST') {
      const buf = await readBody(req, 1 * 1024 * 1024);
      let posted;
      try { posted = JSON.parse(buf.toString('utf8')); }
      catch { sendJSON(res, 400, { ok: false, error: 'invalid json' }); return; }
      const user = (posted && posted.user || '').toString();
      const pass = (posted && posted.pass || '').toString();
      let hit = null;
      if (verifyAccount(config.account, user, pass)) {
        hit = { role: 'admin', user: config.account.user, uid: '' };
      } else {
        const u = (config.users || []).find((x) => verifyAccount(x, user, pass));
        // v1.0.10：被设为「管理员」的用户按管理员待遇登录（uid 保留，控制台里可随时收回）
        if (u) hit = { role: u.isAdmin === true ? 'admin' : 'user', user: u.user, uid: u.id };
      }
      if (hit) {
        const token = createSession(hit);
        sendJSON(res, 200, { ok: true, token: token, user: hit.user, role: hit.role });
      } else {
        sendJSON(res, 200, { ok: false });
      }
      return;
    }

    // v0.5：退出登录（使当前 token 失效）
    if (pathname === '/api/logout' && req.method === 'POST') {
      destroySession(String(req.headers['x-admin-token'] || ''));
      sendJSON(res, 200, { ok: true });
      return;
    }

    // 当前登录账号查询（需鉴权）：返回用户名与角色，供前端预填
    if (pathname === '/api/account' && req.method === 'GET') {
      const sess = authInfo(req);
      if (!sess) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      sendJSON(res, 200, { user: sess.user, role: sess.role });
      return;
    }

    // v0.7：当前会话的完整身份（含个人分页面）。首页登录后用它替换公开页
    if (pathname === '/api/me' && req.method === 'GET') {
      const sess = authInfo(req);
      if (!sess) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      const ps = pagesOf(sess) || [];
      let avatar = '';
      if (sess.role === 'admin') avatar = String((config.account && config.account.avatar) || '');
      else { const u = findUser(sess.uid); avatar = u ? String(u.avatar || '') : ''; }
      sendJSON(res, 200, {
        ok: true,
        user: sess.user,
        role: sess.role,
        ver: APP_VERSION,
        perms: userPerms(sess), // v1.0.3：普通用户的编辑/上传权限，首页据此隐藏入口
        avatar: avatar,
        pages: cloneJSON(ps)
      });
      return;
    }

    // 配置保存（v0.7：管理员保存全站；普通用户只保存自己的分页面）
    if (pathname === '/api/config' && req.method === 'POST') {
      const sess = authInfo(req);
      if (!sess) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      const buf = await readBody(req);
      let posted;
      try { posted = JSON.parse(buf.toString('utf8')); }
      catch { sendJSON(res, 400, { error: 'invalid json' }); return; }

      if (sess.role === 'user') {
        const u = findUser(sess.uid);
        if (!u) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
        if (denyNoEdit(sess, res)) return;
        if (Array.isArray(posted && posted.pages) && posted.pages.length) {
          u.pages = normalizePages(posted.pages, 12);
          saveConfig(config);
        }
        sendJSON(res, 200, { ok: true, scope: 'user', pages: u.pages });
        return;
      }

      const prevAccount = config.account;
      const prevPages = config.pages; // v0.6：分页数据（标签/组件/分组/顺序）都在这
      const prevUsers = config.users; // v0.7：普通用户由 /api/users 维护，普通保存不覆盖
      const prevGuest = config.guest; // v0.8：访客公开页由 /api/config 的 guest 字段维护
      const prevRegs = config.registrations; // v0.8：注册申请只能由审批接口处理
      const prevNetMode = config.netMode; // v1.0.1：内外网配置只能由 /api/netconfig 修改，全局保存不覆盖
      const oldPriv = (config.weather && config.weather.qweatherPrivateKey) || '';
      const wasMigrated = config._v02;
      const wasV03 = config._v03;
      // v1.0.5 bug 修复：控制台的 CONFIG 来自 sanitizeConfig（已剥掉 _v02~_v13 等内部标记），
      // 直接 deepMerge 会让这些标记回退为 false，migrateConfig 每次保存都重跑 ——
      // _v11 会把「分组」演示页重新加回 pages / guest.pages（删掉的访客页「又出现」的根因）。
      // 保存前先把服务端已有的内部标记记下来，合并后原样恢复。
      const prevFlags = {};
      Object.keys(config).forEach((k) => { if (k.charAt(0) === '_') prevFlags[k] = config[k]; });
      config = deepMerge(DEFAULT_CONFIG, posted);
      Object.keys(prevFlags).forEach((k) => { config[k] = prevFlags[k]; });
      // 账号只允许通过 /api/account 修改，普通保存不覆盖
      config.account = (posted && posted.account) || prevAccount;
      // 客户端未提交 pages 时保留服务端已有分页，避免整页数据丢失
      if (!posted || !Array.isArray(posted.pages) || !posted.pages.length) config.pages = prevPages;
      else config.pages = normalizePages(posted.pages, 12);
      // v0.8：访客公开页（管理员自己的 pages 与访客页是两套独立数据）
      if (posted && posted.guest && Array.isArray(posted.guest.pages) && posted.guest.pages.length) {
        config.guest = { pages: normalizePages(posted.guest.pages, 12) };
      } else {
        config.guest = prevGuest;
      }
      config.users = prevUsers;
      config.registrations = prevRegs;
      config.netMode = prevNetMode; // v1.0.1：避免全局保存把独立配置回退
      config.widgetDefaults = normTypeStyles(posted && posted.widgetDefaults); // v1.0.4：类型默认样式
      // 保护 JWT 私钥：客户端未传（或传占位/清除令牌）时保留服务端已有值
      const newPriv = (posted.weather && posted.weather.qweatherPrivateKey) || '';
      if (newPriv === '__CLEAR__') config.weather.qweatherPrivateKey = '';
      else if (!newPriv) config.weather.qweatherPrivateKey = (oldPriv && oldPriv !== '__CLEAR__') ? oldPriv : '';
      // 旧版 ?key= 字段即使被老客户端带上来也丢弃
      delete config.weather.qweatherKey;
      config._v02 = wasMigrated || true;
      config._v03 = wasV03 || true; // 保留迁移标记，避免覆盖用户已选定的天气源
      config = migrateConfig(config); // 新增标签补 id、补齐混排顺序、同步 widgets
      saveConfig(config);
      sendJSON(res, 200, { ok: true, scope: 'admin' });
      return;
    }

    // v0.4：读取「全局默认」（恢复默认 / 设为全局默认用），需登录
    if (pathname === '/api/default' && req.method === 'GET') {
      if (!isAdmin(req)) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      const def = effectiveDefault();
      const out = sanitizeConfig(def);
      out.pages = cloneJSON(def.pages || []);
      out.guest = { pages: cloneJSON((def.guest && def.guest.pages && def.guest.pages.length) ? def.guest.pages : (def.pages || [])) };
      out.guestMode = false;
      sendJSON(res, 200, out);
      return;
    }
    // v0.4：把当前配置存为「全局默认」（需登录）。只存公开字段，剔除账号/私钥/内部字段。
    if (pathname === '/api/default' && req.method === 'POST') {
      if (!isAdmin(req)) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      const buf = await readBody(req);
      let posted;
      try { posted = JSON.parse(buf.toString('utf8')); }
      catch { sendJSON(res, 400, { error: 'invalid json' }); return; }
      const safe = sanitizeConfig(deepMerge(DEFAULT_CONFIG, posted || {}));
      // 只保留与「样式 / 分页（标签+组件+分组+顺序）/ 访客公开页 / 搜索」相关的部分作为全局默认
      const pick = {};
      ['site', 'style', 'pages', 'guest', 'search'].forEach(function (k) {
        if (safe[k] !== undefined) pick[k] = safe[k];
      });
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = DEFAULT_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(pick, null, 2));
      fs.renameSync(tmp, DEFAULT_FILE);
      sendJSON(res, 200, { ok: true });
      return;
    }

    // 首页混排排序保存：v0.3 起必须登录（管理员会话）才能调整；v0.6 按页保存
    if (pathname === '/api/order' && req.method === 'POST') {
      const sess = authInfo(req);
      const buf = await readBody(req, 128 * 1024);
      let posted;
      try { posted = JSON.parse(buf.toString('utf8')); }
      catch { sendJSON(res, 400, { error: 'invalid json' }); return; }
      const scope = scopeOf(posted);
      const myPages = pagesOf(sess, scope);
      if (!myPages) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      if (denyNoEdit(sess, res)) return;
      const order = posted && posted.order;
      const page = getPage(myPages, posted && posted.pageId);
      const valid = topLevelValid(page); // 分组占一个位置，分组内标签不在顶层
      if (Array.isArray(order)) {
        if (order.length > 400 || order.length !== valid.length ||
            !order.every((x) => typeof x === 'string' && valid.indexOf(x) > -1) ||
            !valid.every((x) => order.indexOf(x) > -1)) {
          sendJSON(res, 400, { error: 'invalid order' }); return;
        }
        page.layout.order = order;
      }
      // v1.0.3 自由摆放：可选 pos 坐标表 { 'w:id'|'g:id'|'t:id': {x,y} }
      // v1.0.7：手机端独立坐标表 posMobile（4 列坐标系，与桌面端 pos 互不影响）
      const cleanPos = (raw) => {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
        const clean = {};
        let n = 0;
        for (const k of Object.keys(raw)) {
          if (n >= 400) break;
          if (valid.indexOf(k) === -1) continue;
          const v = raw[k] || {};
          const x = parseInt(v.x, 10), y = parseInt(v.y, 10);
          if (!(x >= 1 && x <= 32 && y >= 1 && y <= 96)) continue;
          clean[k] = { x, y }; n++;
        }
        return clean;
      };
      const cleanPosD = cleanPos(posted && posted.pos);
      if (cleanPosD) page.layout.pos = cleanPosD;
      const cleanPosM = cleanPos(posted && posted.posMobile);
      if (cleanPosM) page.layout.posMobile = cleanPosM;
      saveConfig(config);
      sendJSON(res, 200, { ok: true, scope: sess.role, pageScope: scope, pageId: page.id,
        pos: page.layout.pos || {}, posMobile: page.layout.posMobile || {} });
      return;
    }

    // 小组件增删改/调整大小（需登录）：接收完整 widgets 数组，服务端校验并同步排序
    if (pathname === '/api/widgets' && req.method === 'POST') {
      const sess = authInfo(req);
      const buf = await readBody(req, 256 * 1024);
      let posted;
      try { posted = JSON.parse(buf.toString('utf8')); }
      catch { sendJSON(res, 400, { error: 'invalid json' }); return; }
      const myPages = pagesOf(sess, scopeOf(posted));
      if (!myPages) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      if (denyNoEdit(sess, res)) return;
      const list = posted && posted.widgets;
      if (!Array.isArray(list) || list.length > 60) { sendJSON(res, 400, { error: 'invalid widgets' }); return; }
      const page = getPage(myPages, posted && posted.pageId);
      const wids = new Set();
      const widgets = list.map((w, i) => {
        let id = String((w && w.id) || '').replace(/[^a-zA-Z0-9_-]/g, '') || ('w' + (i + 1));
        if (wids.has(id)) id = id + '_' + (i + 1);
        wids.add(id);
        // v1.0.12：类型白名单与 WIDGET_TYPES 对齐（新增 todo/anniv/notice/quote）
        const type = WIDGET_TYPES.indexOf(w && w.type) > -1 ? w.type : 'calendar';
        let span = parseInt(w && w.span, 10); if (!span || span < 1) span = 4; if (span > 16) span = 16;
        let rowSpan = parseInt(w && w.rowSpan, 10); if (!rowSpan) rowSpan = 2; if (rowSpan < 1) rowSpan = 1; if (rowSpan > 8) rowSpan = 8;
        let images = [];
        if (w && Array.isArray(w.images)) {
          images = w.images.slice(0, 30).filter(Boolean).map(function (im) {
            return { url: String((im && im.url) || ''), link: String((im && im.link) || '') };
          });
        }
        const scroll = !!(w && w.scroll);
        let scrollInterval = parseInt(w && w.scrollInterval, 10);
        if (!scrollInterval || scrollInterval < 1) scrollInterval = 4;
        if (scrollInterval > 60) scrollInterval = 60;
        // v1.0.12：待办清单 / 公告栏 / 每日一言字段
        let todos = [];
        if (w && Array.isArray(w.todos)) {
          todos = w.todos.slice(0, 50).map(function (td) {
            return { text: String((td && td.text) || '').slice(0, 120), done: !!(td && td.done) };
          }).filter(function (td) { return td.text; });
        }
        return { id, type, span, rowSpan,
          name: String((w && w.name) || '').slice(0, 40),
          image: String((w && w.image) || ''), link: String((w && w.link) || ''),
          images, scroll, scrollInterval,
          title: String((w && w.title) || '').slice(0, 60),
          target: String((w && w.target) || '').slice(0, 32),
          text: String((w && w.text) || '').slice(0, 2000),
          author: String((w && w.author) || '').slice(0, 60),
          todos,
          style: normWidgetStyle(w && w.style) };
      });
      page.widgets = widgets;
      // 同步 order：保留仍存在的，移除已删除的，新增的补末尾（标签位置不动）
      const valid = topLevelValid(page);
      let order = (page.layout.order || []).filter((x) => valid.indexOf(x) > -1);
      order = order.filter((x, i) => order.indexOf(x) === i);
      valid.forEach((x) => { if (order.indexOf(x) < 0) order.push(x); });
      page.layout.order = order;
      saveConfig(config);
      sendJSON(res, 200, { ok: true, widgets: widgets, order: order, pageId: page.id });
      return;
    }

    // v0.5：分组与成员关系保存（首页拖动图标重叠建组 / 控制台改分组 都走这里）
    // v0.6：支持分组卡片大小 span/rowSpan，并按页保存
    if (pathname === '/api/groups' && req.method === 'POST') {
      const sess = authInfo(req);
      const buf = await readBody(req, 128 * 1024);
      let posted;
      try { posted = JSON.parse(buf.toString('utf8')); }
      catch { sendJSON(res, 400, { error: 'invalid json' }); return; }
      const myPages = pagesOf(sess, scopeOf(posted));
      if (!myPages) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      if (denyNoEdit(sess, res)) return;
      const page = getPage(myPages, posted && posted.pageId);
      const glist = Array.isArray(posted && posted.groups) ? posted.groups.slice(0, 60) : [];
      const tlist = Array.isArray(posted && posted.tabs) ? posted.tabs : [];
      const gidSet = new Set();
      const groups = [];
      glist.forEach((g, i) => {
        let id = String((g && g.id) || '').replace(/[^a-zA-Z0-9_-]/g, '') || ('g' + (i + 1));
        if (gidSet.has(id)) id = id + '_' + (i + 1);
        gidSet.add(id);
        let span = parseInt(g && g.span, 10); if (!span || span < 1) span = 3; if (span > 12) span = 12;
        let rowSpan = parseInt(g && g.rowSpan, 10); if (!rowSpan || rowSpan < 1) rowSpan = 2; if (rowSpan > 6) rowSpan = 6;
        groups.push({ id: id, name: String((g && g.name) || '新建分组').slice(0, 40), span: span, rowSpan: rowSpan,
          style: normWidgetStyle(g && g.style) });
      });
      const assign = {};
      tlist.forEach((t) => {
        if (!t || !t.id) return;
        const g = String(t.group || '');
        if (gidSet.has(g)) assign[String(t.id)] = g;
      });
      page.tabs.forEach((t) => { t.group = assign[t.id] || ''; });
      // 空分组清理 + 顺序重建
      page.groups = groups.filter((g) => page.tabs.some((t) => t.group === g.id));
      const postedOrder = Array.isArray(posted && posted.order) ? posted.order : null;
      const valid = topLevelValid(page);
      let order = (postedOrder || page.layout.order || []).filter((x) => valid.indexOf(x) > -1);
      order = order.filter((x, i) => order.indexOf(x) === i);
      valid.forEach((x) => { if (order.indexOf(x) < 0) order.push(x); });
      page.layout.order = order;
      saveConfig(config);
      sendJSON(res, 200, { ok: true, groups: page.groups, order: order, pageId: page.id });
      return;
    }

    // v0.6：分页面管理（新增 / 改名 / 删除 / 调整位置）
    // v0.7：管理员改公开页，普通用户改自己的页；支持改名、图标、排序
    if (pathname === '/api/pages' && req.method === 'POST') {
      const sess = authInfo(req);
      const buf = await readBody(req, 128 * 1024);
      let posted;
      try { posted = JSON.parse(buf.toString('utf8')); }
      catch { sendJSON(res, 400, { error: 'invalid json' }); return; }
      const scope = scopeOf(posted);
      const myPages = pagesOf(sess, scope);
      if (!myPages) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      if (denyNoEdit(sess, res)) return;
      const action = String((posted && posted.action) || '');
      const nameOf = (v, fb) => String(v || fb).trim().slice(0, 24) || fb;

      if (action === 'add') {
        if (myPages.length >= 12) { sendJSON(res, 400, { error: '页面数量已达上限（12）' }); return; }
        let n = myPages.length + 1, id;
        do { id = 'p' + n++; } while (myPages.some((p) => p.id === id));
        const page = normalizePage({
          id: id, name: nameOf(posted && posted.name, '页面' + myPages.length + 1),
          icon: String((posted && posted.icon) || '') || 'preset:grid',
          tabs: [], widgets: [], groups: [], layout: { order: [], autoCompact: true }
        });
        // 新页面默认给两个小组件，避免空白
        page.widgets = JSON.parse(JSON.stringify(DEFAULT_PAGE.widgets)).slice(0, 2);
        page.layout.order = page.widgets.map((w) => 'w:' + w.id);
        myPages.push(page);
        saveConfig(config);
        sendJSON(res, 200, { ok: true, pages: myPages, pageId: page.id });
        return;
      }
      if (action === 'rename' || action === 'update') {
        const p = myPages.find((x) => x.id === String((posted && posted.pageId) || ''));
        if (!p) { sendJSON(res, 404, { error: 'page not found' }); return; }
        if (posted && posted.name !== undefined) p.name = nameOf(posted.name, p.name);
        if (posted && posted.icon !== undefined) p.icon = String(posted.icon || '').slice(0, 500);
        saveConfig(config);
        sendJSON(res, 200, { ok: true, pages: myPages });
        return;
      }
      if (action === 'delete') {
        if (myPages.length <= 1) { sendJSON(res, 400, { error: '至少保留一个页面' }); return; }
        const id = String((posted && posted.pageId) || '');
        const idx = myPages.findIndex((x) => x.id === id);
        if (idx < 0) { sendJSON(res, 404, { error: 'page not found' }); return; }
        myPages.splice(idx, 1);
        saveConfig(config);
        sendJSON(res, 200, { ok: true, pages: myPages });
        return;
      }
      if (action === 'move') {
        const id = String((posted && posted.pageId) || '');
        const dir = parseInt(posted && posted.dir, 10) === -1 ? -1 : 1;
        const idx = myPages.findIndex((x) => x.id === id);
        const to = idx + dir;
        if (idx < 0 || to < 0 || to >= myPages.length) {
          sendJSON(res, 400, { error: '无法移动' }); return;
        }
        const [p] = myPages.splice(idx, 1);
        myPages.splice(to, 0, p);
        saveConfig(config);
        sendJSON(res, 200, { ok: true, pages: myPages });
        return;
      }
      if (action === 'copy') {
        // v1.0.10：整页复制（含标签 / 小组件 / 分组 / 坐标），支持跨作用域（我的页 ↔ 访客页）
        // posted.scope = 目标作用域；posted.srcScope = 源作用域（缺省 = 目标作用域）
        if (myPages.length >= 12) { sendJSON(res, 400, { error: '页面数量已达上限（12）' }); return; }
        const tgtScope = scope;
        const srcScope = (posted && (posted.srcScope === 'guest' || posted.srcScope === 'mine')) ? posted.srcScope : tgtScope;
        const srcPages = (srcScope === tgtScope) ? myPages : pagesOf(sess, srcScope);
        if (!srcPages) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
        const src = srcPages.find((x) => x.id === String((posted && posted.srcId) || ''));
        if (!src) { sendJSON(res, 404, { error: '源页面不存在' }); return; }
        let n = myPages.length + 1, id;
        do { id = 'p' + n++; } while (myPages.some((p) => p.id === id));
        const dupe = JSON.parse(JSON.stringify(src));
        dupe.id = id;
        dupe.name = nameOf(posted && posted.name, (src.name || '页面') + ' 副本').slice(0, 24);
        // 重编 id，避免与源页/目标页的标签组件分组 id 冲突
        const remapT = {}, remapG = {}, remapW = {};
        dupe.tabs = (dupe.tabs || []).map((t, i) => {
          const nid = id + 't' + (i + 1); remapT[t.id] = nid; t.id = nid; return t;
        });
        dupe.widgets = (dupe.widgets || []).map((w, i) => {
          const nid = id + 'w' + (i + 1); remapW[w.id] = nid; w.id = nid; return w;
        });
        dupe.groups = (dupe.groups || []).map((g, i) => {
          const nid = id + 'g' + (i + 1); remapG[g.id] = nid; g.id = nid;
          g.name = String(g.name || '新建分组');
          return g;
        });
        (dupe.tabs || []).forEach((t) => { if (t.group && remapG[t.group]) t.group = remapG[t.group]; });
        dupe.layout = dupe.layout || {};
        const srcOrder = dupe.layout.order || [];
        dupe.layout.order = srcOrder.map((k) => {
          if (k.indexOf('t:') === 0) return 't:' + (remapT[k.slice(2)] || k.slice(2));
          if (k.indexOf('g:') === 0) return 'g:' + (remapG[k.slice(2)] || k.slice(2));
          if (k.indexOf('w:') === 0) return 'w:' + (remapW[k.slice(2)] || k.slice(2));
          return k;
        });
        dupe.layout.pos = remapKeys(dupe.layout.pos, remapT, remapG, remapW);
        dupe.layout.posMobile = remapKeys(dupe.layout.posMobile, remapT, remapG, remapW);
        const at = Math.min(myPages.length, Math.max(0, parseInt(posted && posted.at, 10) || myPages.length));
        myPages.splice(at, 0, dupe);
        saveConfig(config);
        sendJSON(res, 200, { ok: true, pages: myPages, pageId: id });
        return;
      }
      sendJSON(res, 400, { error: 'unknown action' });
      return;
    }

    // ---------- v0.9：图标清单 Excel 导出 / 导入 / 模板 ----------
    // 导出：把（当前作用域的）所有分页面里的标签导成一张表，列：分页 / 分组 / 名称 / 网址 / 图标
    if (pathname === '/api/tabs/export.xlsx' && req.method === 'GET') {
      const sess = authInfo(req);
      const scope = scopeOf({ scope: parsed.searchParams.get('scope') || '' });
      const myPages = pagesOf(sess, scope);
      if (!myPages) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      const rows = [['分页', '分组', '名称', '网址', '图标']];
      myPages.forEach((p) => {
        const gname = {};
        (p.groups || []).forEach((g) => { gname[g.id] = g.name; });
        (p.tabs || []).forEach((t) => {
          rows.push([p.name || p.id, gname[t.group] || '', t.name || '', t.url || '', t.icon || '']);
        });
      });
      let buf;
      try {
        buf = xlsx.build({ sheets: [{ name: '图标', rows: rows, widths: [16, 16, 22, 46, 38] }] });
      } catch (e) { sendJSON(res, 500, { error: '生成失败：' + e.message }); return; }
      const d = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const name = `onlytab-icons-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.xlsx`;
      res.writeHead(200, {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${name}"`,
        'Content-Length': buf.length,
        'Cache-Control': 'no-store'
      });
      res.end(buf);
      return;
    }
    // 模板下载：表头 + 两行示例 + 一个「填写说明」工作表
    if (pathname === '/api/tabs/template.xlsx' && req.method === 'GET') {
      if (!authOK(req)) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      const head = ['分页', '分组', '名称', '网址', '图标'];
      const sample = [
        ['首页', '', '百度', 'https://www.baidu.com', '/icons/baidu.png'],
        ['首页', 'AI 工具', 'ChatGPT', 'https://chatgpt.com', 'https://example.com/icon.png']
      ];
      const help = [
        ['OnlyTab 图标 Excel 填写说明'],
        ['1. 只在「图标」这个工作表里填写，第一行表头请勿删除。'],
        ['2. 分页：填分页面名称（如「首页」）。留空则导入到当前正在编辑的分页面；名称不存在时会自动新建分页面（上限 12 页）。'],
        ['3. 分组：留空表示不分组；填了名称会自动创建分组（同名的归到一起）。'],
        ['4. 名称 / 网址：标签文字与跳转地址，网址建议以 https:// 开头。'],
        ['5. 图标：可填 /icons/xxx.png 站内路径、https:// 图片地址，或留空（显示名称首字）。'],
        ['6. 导入会按分页名称「整页替换」该页的标签，导入前请先导出备份。']
      ];
      let buf;
      try {
        buf = xlsx.build({ sheets: [
          { name: '图标', rows: [head].concat(sample), widths: [16, 16, 22, 46, 38] },
          { name: '填写说明', rows: help, widths: [110], header: true, freeze: false }
        ] });
      } catch (e) { sendJSON(res, 500, { error: '生成失败：' + e.message }); return; }
      res.writeHead(200, {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="onlytab-icons-template.xlsx"',
        'Content-Length': buf.length,
        'Cache-Control': 'no-store'
      });
      res.end(buf);
      return;
    }
    // 解析导入文件：只解析并回吐结构化数据，真正写入由前端确认后走 /api/config
    if (pathname === '/api/tabs/import' && req.method === 'POST') {
      const sess = authInfo(req);
      if (!sess) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      if (denyNoEdit(sess, res)) return;
      const buf = await readBody(req, 8 * 1024 * 1024);
      let posted;
      try { posted = JSON.parse(buf.toString('utf8')); }
      catch { sendJSON(res, 400, { error: 'invalid json' }); return; }
      const b64 = String((posted && posted.data) || '').replace(/^data:[^;]*;base64,/, '');
      if (!b64) { sendJSON(res, 400, { error: '缺少文件内容' }); return; }
      let bin;
      try { bin = Buffer.from(b64, 'base64'); } catch (e) { sendJSON(res, 400, { error: '文件解码失败' }); return; }
      if (!bin.length) { sendJSON(res, 400, { error: '文件为空' }); return; }
      let rows;
      try { rows = xlsx.parse(bin).rows; }
      catch (e) { sendJSON(res, 400, { error: '解析失败：' + e.message }); return; }
      rows = rows.filter((r) => r && r.some((c) => String(c || '').trim()));
      if (!rows.length) { sendJSON(res, 400, { error: '表格是空的' }); return; }
      // 表头识别：含「分页 / 名称」等字样时跳过首行
      const first = rows[0].map((c) => String(c || '').trim());
      const hasHead = first.some((c) => /^(分页|分组|名称|网址|图标|page|group|name|url|icon)$/i.test(c));
      const body = hasHead ? rows.slice(1) : rows;
      if (body.length > 600) { sendJSON(res, 400, { error: '行数过多（上限 600 行）' }); return; }
      const out = [];
      body.forEach((r) => {
        const pageName = String(r[0] || '').trim().slice(0, 24);
        const groupName = String(r[1] || '').trim().slice(0, 40);
        const name = String(r[2] || '').trim().slice(0, 60);
        const url = String(r[3] || '').trim().slice(0, 800);
        let icon = String(r[4] || '').trim().slice(0, 800);
        if (icon && !/^(https?:\/\/|\/|data:image\/)/i.test(icon)) icon = '';
        if (!name && !url) return;
        out.push({ page: pageName, group: groupName, name: name || url, url, icon });
      });
      if (!out.length) { sendJSON(res, 400, { error: '没有读到有效数据行' }); return; }
      sendJSON(res, 200, { ok: true, total: out.length, tabs: out });
      return;
    }

    // ---------- v0.10：首页直接编辑单个图标（新增 / 修改 / 删除） ----------
    // 首页编辑模式下右键空白处选预设图标 → add；单击图标 → update；弹窗里删除 → delete
    if (pathname === '/api/tabs' && req.method === 'POST') {
      const sess = authInfo(req);
      const buf = await readBody(req, 256 * 1024);
      let posted;
      try { posted = JSON.parse(buf.toString('utf8')); }
      catch { sendJSON(res, 400, { error: 'invalid json' }); return; }
      const myPages = pagesOf(sess, scopeOf(posted));
      if (!myPages) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      if (denyNoEdit(sess, res)) return;
      const page = getPage(myPages, posted && posted.pageId);
      const action = String((posted && posted.action) || '');
      const src = (posted && posted.tab) || {};
      const gidSet = new Set((page.groups || []).map((g) => g.id));
      const gid = gidSet.has(String(src.group || '')) ? String(src.group) : '';

      const pick = (v, len) => String(v == null ? '' : v).trim().slice(0, len);
      const iconOf = (v) => { const s = pick(v, 800); return (!s || /^(https?:\/\/|\/|data:image\/)/i.test(s)) ? s : ''; };
      const applyTab = (t) => {
        t.name = pick(src.name, 60) || t.name || '未命名';
        // v1.0.1：内外网双地址。至少一份非空；url 作为兼容字段 = urlWan || urlLan。
        let ul = pick(src.urlLan, 800), uw = pick(src.urlWan, 800);
        if (!ul && !uw) { // 未开启功能 / 老客户端：单 url 同时回填
          const single = pick(src.url, 800);
          ul = single; uw = single;
        }
        t.urlLan = ul; t.urlWan = uw;
        t.url = uw || ul;
        if (src.icon !== undefined) t.icon = iconOf(src.icon);
        t.iconBg = hex6(src.iconBg);
        let op = parseInt(src.iconBgOpacity, 10);
        if (isNaN(op)) op = -1; if (op > 100) op = 100;
        t.iconBgOpacity = op;
        t.group = gid;
      };

      if (action === 'add') {
        if ((page.tabs || []).length >= 400) { sendJSON(res, 400, { error: '图标数量已达上限' }); return; }
        const used = new Set((page.tabs || []).map((t) => t.id));
        let n = (page.tabs || []).length + 1, id = 't' + n;
        while (used.has(id)) { n++; id = 't' + n; }
        const t = { id: id, name: '', url: '', icon: '', group: gid, iconBg: '', iconBgOpacity: -1 };
        applyTab(t);
        page.tabs = (page.tabs || []).concat([t]);
        const valid = topLevelValid(page);
        let order = (page.layout.order || []).filter((x) => valid.indexOf(x) > -1);
        valid.forEach((x) => { if (order.indexOf(x) < 0) order.push(x); });
        const pos = order.indexOf('t:' + id);
        if (!gid && pos > -1) { order.splice(pos, 1); order.push('t:' + id); }
        page.layout.order = order;
      } else if (action === 'update') {
        const id = pick(src.id, 40);
        const t = (page.tabs || []).find((x) => x.id === id);
        if (!t) { sendJSON(res, 404, { error: '图标不存在' }); return; }
        const oldGroup = t.group;
        applyTab(t);
        // 换组后要重建顶层顺序（进组不再占顶层位置，出组补回末尾）
        if (oldGroup !== t.group) {
          const valid = topLevelValid(page);
          let order = (page.layout.order || []).filter((x) => valid.indexOf(x) > -1);
          valid.forEach((x) => { if (order.indexOf(x) < 0) order.push(x); });
          page.layout.order = order;
        }
      } else if (action === 'delete') {
        const id = pick(src.id, 40);
        const i = (page.tabs || []).findIndex((x) => x.id === id);
        if (i < 0) { sendJSON(res, 404, { error: '图标不存在' }); return; }
        page.tabs.splice(i, 1);
        page.groups = (page.groups || []).filter((g) => page.tabs.some((t) => t.group === g.id));
        const valid = topLevelValid(page);
        page.layout.order = (page.layout.order || []).filter((x) => valid.indexOf(x) > -1);
        valid.forEach((x) => { if (page.layout.order.indexOf(x) < 0) page.layout.order.push(x); });
      } else if (action === 'reorder') {
        // v1.0.11：分组浮层内拖动排序 —— 只重排 tabs 数组顺序，不改动归属与顶层顺序
        const ids = Array.isArray(posted.ids) ? posted.ids.map((x) => String(x || '')) : [];
        const byId = new Map((page.tabs || []).map((t) => [String(t.id), t]));
        const seen = new Set();
        const next = [];
        ids.forEach((id) => {
          const t = byId.get(id);
          if (t && !seen.has(id)) { next.push(t); seen.add(id); }
        });
        (page.tabs || []).forEach((t) => {
          if (!seen.has(String(t.id))) { next.push(t); seen.add(String(t.id)); }
        });
        page.tabs = next;
      } else {
        sendJSON(res, 400, { error: 'unknown action' }); return;
      }
      saveConfig(config);
      sendJSON(res, 200, {
        ok: true, action: action, pageId: page.id,
        tabs: page.tabs, groups: page.groups, order: page.layout.order
      });
      return;
    }

    // ---------- v0.10：预设图标 Excel（导出 / 模板 / 导入） ----------
    if (pathname === '/api/presets/export.xlsx' && req.method === 'GET') {
      if (!authOK(req)) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      const list = (config.presets && config.presets.length) ? config.presets : DEFAULT_PRESETS;
      const rows = [['名称', '图标地址']].concat(list.map((p) => [p.name, p.url]));
      let buf;
      try { buf = xlsx.build({ sheets: [{ name: '预设图标', rows: rows, widths: [24, 56] }] }); }
      catch (e) { sendJSON(res, 500, { error: '生成失败：' + e.message }); return; }
      const d = new Date(), pad = (n) => String(n).padStart(2, '0');
      const name = `onlytab-presets-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}.xlsx`;
      res.writeHead(200, {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${name}"`,
        'Content-Length': buf.length,
        'Cache-Control': 'no-store'
      });
      res.end(buf);
      return;
    }
    if (pathname === '/api/presets/template.xlsx' && req.method === 'GET') {
      if (!authOK(req)) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      const head = ['名称', '图标地址'];
      const sample = [
        ['我的 NAS', 'https://example.com/nas.png'],
        ['内网面板', '/icons/1panel.png']
      ];
      const help = [
        ['OnlyTab 预设图标模板说明'],
        ['1. 只在「预设图标」工作表填写，第一行表头请勿删除。'],
        ['2. 名称：显示在图标选择弹层里的文字，最多 30 字。'],
        ['3. 图标地址：https:// 图片地址、/icons/xxx.png 站内路径，或 /uploads/... 上传地址。'],
        ['4. 导入后会整体替换当前预设图标库（上限 200 条），导入前建议先「导出预设」。'],
        ['5. 留空的「名称」或「图标地址」行会被忽略。']
      ];
      let buf;
      try {
        buf = xlsx.build({ sheets: [
          { name: '预设图标', rows: [head].concat(sample), widths: [24, 56] },
          { name: '填写说明', rows: help, widths: [110], header: true, freeze: false }
        ] });
      } catch (e) { sendJSON(res, 500, { error: '生成失败：' + e.message }); return; }
      res.writeHead(200, {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': 'attachment; filename="onlytab-presets-template.xlsx"',
        'Content-Length': buf.length,
        'Cache-Control': 'no-store'
      });
      res.end(buf);
      return;
    }
    if (pathname === '/api/presets/import' && req.method === 'POST') {
      if (!authOK(req)) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      const buf = await readBody(req, 8 * 1024 * 1024);
      let posted;
      try { posted = JSON.parse(buf.toString('utf8')); }
      catch { sendJSON(res, 400, { error: 'invalid json' }); return; }
      const b64 = String((posted && posted.data) || '').replace(/^data:[^;]*;base64,/, '');
      if (!b64) { sendJSON(res, 400, { error: '缺少文件内容' }); return; }
      let rows;
      try { rows = xlsx.parse(Buffer.from(b64, 'base64')).rows; }
      catch (e) { sendJSON(res, 400, { error: '解析失败：' + e.message }); return; }
      rows = rows.filter((r) => r && r.some((c) => String(c || '').trim()));
      if (!rows.length) { sendJSON(res, 400, { error: '表格是空的' }); return; }
      const first = rows[0].map((c) => String(c || '').trim());
      const hasHead = first.some((c) => /^(名称|图标地址|图标|name|url|icon)$/i.test(c));
      const body = (hasHead ? rows.slice(1) : rows).slice(0, 200);
      const out = [];
      body.forEach((r) => {
        const name = String(r[0] || '').trim().slice(0, 30);
        let url = String(r[1] || '').trim().slice(0, 800);
        if (url && !/^(https?:\/\/|\/|data:image\/)/i.test(url)) url = '';
        if (!name || !url) return;
        out.push({ name: name, url: url });
      });
      if (!out.length) { sendJSON(res, 400, { error: '没有读到有效的预设（名称 + 图标地址）' }); return; }
      config.presets = out;
      saveConfig(config);
      sendJSON(res, 200, { ok: true, total: out.length, presets: out });
      return;
    }

    // 修改登录账号 / 密码 / 头像（需登录）。管理员改管理员账号；普通用户改自己的账号
    if (pathname === '/api/account' && req.method === 'POST') {
      const sess = authInfo(req);
      if (!sess) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      const buf = await readBody(req, 1 * 1024 * 1024);
      let posted;
      try { posted = JSON.parse(buf.toString('utf8')); }
      catch { sendJSON(res, 400, { error: 'invalid json' }); return; }
      const nu = (posted && posted.user || '').toString().trim().slice(0, 40);
      const np = (posted && posted.pass || '').toString();
      if (np && np.length < 6) { sendJSON(res, 400, { error: '密码至少 6 位' }); return; }
      // v0.8：头像（http(s) / 站内路径 / data:image）。只改头像时不清会话
      const hasAvatar = !!(posted && typeof posted.avatar === 'string');
      const navatar = hasAvatar ? normAvatar(posted.avatar) : '';

      const taken = (name, selfId) => {
        if (name === (config.account && config.account.user) && selfId !== 'admin') return true;
        return (config.users || []).some((u) => u.user === name && u.id !== selfId);
      };

      if (sess.role === 'admin') {
        const cur = config.account;
        const newUser = nu || (cur && cur.user) || 'admin';
        if (!newUser) { sendJSON(res, 400, { error: '用户名不能为空' }); return; }
        if (taken(newUser, 'admin')) { sendJSON(res, 400, { error: '用户名已被占用' }); return; }
        const relogin = (newUser !== (cur && cur.user)) || !!np;
        const acc = np ? makeAccount(newUser, np) : { salt: cur.salt, hash: cur.hash };
        config.account = {
          user: newUser, salt: acc.salt, hash: acc.hash,
          avatar: hasAvatar ? navatar : ((cur && cur.avatar) || '')
        };
        saveConfig(config);
        // 只有账号或密码变化才让管理员会话失效；仅换头像保持登录
        if (relogin) {
          SESSIONS.forEach((v, t) => { if (v.role === 'admin') SESSIONS.delete(t); });
          saveSessions();
        }
        sendJSON(res, 200, { ok: true, role: 'admin', avatar: config.account.avatar, relogin: relogin });
        return;
      }

      const u = findUser(sess.uid);
      if (!u) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      const newUser = nu || u.user;
      if (taken(newUser, u.id)) { sendJSON(res, 400, { error: '用户名已被占用' }); return; }
      const relogin = (newUser !== u.user) || !!np;
      u.user = newUser;
      if (np) { const acc = makeAccount(newUser, np); u.salt = acc.salt; u.hash = acc.hash; }
      if (hasAvatar) u.avatar = navatar;
      saveConfig(config);
      // 该用户的所有会话失效（含当前），需要重新登录（仅改头像除外）
      if (relogin) {
        SESSIONS.forEach((v, t) => { if (v.role === 'user' && v.uid === u.id) SESSIONS.delete(t); });
        saveSessions();
      }
      sendJSON(res, 200, { ok: true, role: 'user', avatar: u.avatar || '', relogin: relogin });
      return;
    }

    // v0.7：普通用户管理（仅管理员）
    if (pathname === '/api/users' && (req.method === 'GET' || req.method === 'POST')) {
      if (!isAdmin(req)) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      const brief = (u) => ({
        id: u.id, user: u.user, role: 'user', createdAt: u.createdAt,
        avatar: u.avatar || '',
        isAdmin: u.isAdmin === true,   // v1.0.10：管理员协管标记
        canEdit: u.canEdit !== false,    // v1.0.3：权限开关（缺省允许）
        canUpload: u.canUpload !== false,
        pages: (u.pages || []).length,
        tabs: (u.pages || []).reduce((n, p) => n + (p.tabs || []).length, 0)
      });
      if (req.method === 'GET') {
        sendJSON(res, 200, {
          ok: true,
          admin: { user: config.account.user, role: 'admin', avatar: config.account.avatar || '' },
          users: (config.users || []).map(brief),
          registrations: (config.registrations || []).map((r) => ({
            id: r.id, user: r.user, note: r.note, createdAt: r.createdAt
          }))
        });
        return;
      }
      const buf = await readBody(req, 256 * 1024);
      let posted;
      try { posted = JSON.parse(buf.toString('utf8')); }
      catch { sendJSON(res, 400, { ok: false, error: 'invalid json' }); return; }
      const action = String((posted && posted.action) || '');
      const name = String((posted && posted.user) || '').trim().slice(0, 40);
      const pass = String((posted && posted.pass) || '');
      const exists = (n, selfId) => n === config.account.user ||
        (config.users || []).some((u) => u.user === n && u.id !== selfId);

      if (action === 'add') {
        if (!name) { sendJSON(res, 400, { ok: false, error: '用户名不能为空' }); return; }
        if (pass.length < 6) { sendJSON(res, 400, { ok: false, error: '密码至少 6 位' }); return; }
        if ((config.users || []).length >= 40) { sendJSON(res, 400, { ok: false, error: '用户数量已达上限（40）' }); return; }
        if (exists(name)) { sendJSON(res, 400, { ok: false, error: '用户名已存在' }); return; }
        const acc = makeAccount(name, pass);
        // v0.8：新用户从「访客公开页」复制一份作为初始页面，登录后即可直接使用/修改
        const starter = cloneJSON(normalizePages(
          (config.guest && config.guest.pages && config.guest.pages.length) ? config.guest.pages : config.pages, 12));
        const u = {
          id: 'u' + crypto.randomBytes(6).toString('hex'),
          user: name, salt: acc.salt, hash: acc.hash, role: 'user',
          avatar: '', createdAt: Date.now(), pages: starter
        };
        config.users.push(u);
        // 同名注册申请一并清掉，避免重复审批
        config.registrations = (config.registrations || []).filter((r) => r.user !== name);
        saveConfig(config);
        sendJSON(res, 200, { ok: true, id: u.id, users: config.users.map(brief) });
        return;
      }
      if (action === 'pass') {
        const u = findUser(posted && posted.id);
        if (!u) { sendJSON(res, 404, { ok: false, error: '用户不存在' }); return; }
        if (pass.length < 6) { sendJSON(res, 400, { ok: false, error: '密码至少 6 位' }); return; }
        const acc = makeAccount(u.user, pass);
        u.salt = acc.salt; u.hash = acc.hash;
        if (name && name !== u.user) {
          if (exists(name, u.id)) { sendJSON(res, 400, { ok: false, error: '用户名已存在' }); return; }
          u.user = name;
        }
        saveConfig(config);
        SESSIONS.forEach((v, t) => { if (v.role === 'user' && v.uid === u.id) SESSIONS.delete(t); });
        saveSessions();
        sendJSON(res, 200, { ok: true, users: config.users.map(brief) });
        return;
      }
      if (action === 'rename') {
        const u = findUser(posted && posted.id);
        if (!u) { sendJSON(res, 404, { ok: false, error: '用户不存在' }); return; }
        if (!name) { sendJSON(res, 400, { ok: false, error: '用户名不能为空' }); return; }
        if (exists(name, u.id)) { sendJSON(res, 400, { ok: false, error: '用户名已存在' }); return; }
        u.user = name;
        saveConfig(config);
        sendJSON(res, 200, { ok: true, users: config.users.map(brief) });
        return;
      }
      if (action === 'perms') {
        // v1.0.3：设置用户权限（编辑 / 上传），即时生效，无需对方重新登录
        // v1.0.10：isAdmin —— 管理员协管；切换后使该用户会话失效，重新登录生效
        const u = findUser(posted && posted.id);
        if (!u) { sendJSON(res, 404, { ok: false, error: '用户不存在' }); return; }
        if (typeof posted.canEdit === 'boolean') u.canEdit = posted.canEdit;
        if (typeof posted.canUpload === 'boolean') u.canUpload = posted.canUpload;
        let roleChanged = false;
        if (typeof posted.isAdmin === 'boolean' && u.isAdmin !== posted.isAdmin) {
          u.isAdmin = posted.isAdmin;
          roleChanged = true;
        }
        saveConfig(config);
        if (roleChanged) {
          // 该用户的所有会话（含曾以管理员待遇登录的）全部失效，重新登录按新角色生效
          SESSIONS.forEach((v, t) => { if (v.uid && v.uid === u.id) SESSIONS.delete(t); });
          saveSessions();
        }
        sendJSON(res, 200, { ok: true, users: config.users.map(brief) });
        return;
      }
      if (action === 'delete') {
        const id = String((posted && posted.id) || '');
        const idx = (config.users || []).findIndex((u) => u.id === id);
        if (idx < 0) { sendJSON(res, 404, { ok: false, error: '用户不存在' }); return; }
        config.users.splice(idx, 1);
        saveConfig(config);
        SESSIONS.forEach((v, t) => { if (v.role === 'user' && v.uid === id) SESSIONS.delete(t); });
        saveSessions();
        sendJSON(res, 200, { ok: true, users: config.users.map(brief) });
        return;
      }
      sendJSON(res, 400, { ok: false, error: 'unknown action' });
      return;
    }

    // v0.8：注册申请（登录页公开提交，需管理员审批后才创建账号）
    if (pathname === '/api/register' && req.method === 'POST') {
      const buf = await readBody(req, 32 * 1024);
      let posted;
      try { posted = JSON.parse(buf.toString('utf8')); }
      catch { sendJSON(res, 200, { ok: false, error: 'invalid json' }); return; }
      const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
      const now = Date.now();
      const rate = REG_RATE.get(ip) || { n: 0, t: now };
      if (now - rate.t > 10 * 60000) { rate.n = 0; rate.t = now; }
      rate.n++;
      REG_RATE.set(ip, rate);
      if (rate.n > 5) { sendJSON(res, 200, { ok: false, error: '提交过于频繁，请稍后再试' }); return; }

      const name = String((posted && posted.user) || '').trim();
      const pass = String((posted && posted.pass) || '');
      const note = String((posted && posted.note) || '').trim().slice(0, 200);
      if (!/^[A-Za-z0-9_\u4e00-\u9fa5.\-]{2,40}$/.test(name)) {
        sendJSON(res, 200, { ok: false, error: '用户名 2~40 位，仅支持中英文、数字、下划线、点、短横线' }); return;
      }
      if (pass.length < 6) { sendJSON(res, 200, { ok: false, error: '密码至少 6 位' }); return; }
      if (pass.length > 200) { sendJSON(res, 200, { ok: false, error: '密码过长' }); return; }
      const taken = name === (config.account && config.account.user) ||
        (config.users || []).some((u) => u.user === name) ||
        (config.registrations || []).some((r) => r.user === name);
      if (taken) { sendJSON(res, 200, { ok: false, error: '用户名已被占用，换一个试试' }); return; }
      if ((config.registrations || []).length >= 50) {
        sendJSON(res, 200, { ok: false, error: '待审批申请已满，请稍后再试' }); return;
      }
      const acc = makeAccount(name, pass);
      config.registrations.push({
        id: 'r' + crypto.randomBytes(5).toString('hex'),
        user: name, salt: acc.salt, hash: acc.hash, note: note, createdAt: Date.now()
      });
      saveConfig(config);
      sendJSON(res, 200, { ok: true });
      return;
    }

    // v0.8：审批注册申请（仅管理员）
    if (pathname === '/api/registrations' && (req.method === 'GET' || req.method === 'POST')) {
      if (!isAdmin(req)) { sendJSON(res, 401, { ok: false, error: 'unauthorized' }); return; }
      const list = () => (config.registrations || []).map((r) => ({
        id: r.id, user: r.user, note: r.note, createdAt: r.createdAt
      }));
      if (req.method === 'GET') { sendJSON(res, 200, { ok: true, registrations: list() }); return; }

      const buf = await readBody(req, 64 * 1024);
      let posted;
      try { posted = JSON.parse(buf.toString('utf8')); }
      catch { sendJSON(res, 400, { ok: false, error: 'invalid json' }); return; }
      const action = String((posted && posted.action) || '');
      const id = String((posted && posted.id) || '');
      const idx = (config.registrations || []).findIndex((r) => r.id === id);
      if (idx < 0) { sendJSON(res, 404, { ok: false, error: '申请不存在或已处理' }); return; }
      const r = config.registrations[idx];

      if (action === 'reject') {
        config.registrations.splice(idx, 1);
        saveConfig(config);
        sendJSON(res, 200, { ok: true, registrations: list() });
        return;
      }
      if (action === 'approve') {
        if ((config.users || []).length >= 40) {
          sendJSON(res, 400, { ok: false, error: '用户数量已达上限（40）' }); return;
        }
        const dup = r.user === config.account.user || (config.users || []).some((u) => u.user === r.user);
        if (dup) { sendJSON(res, 400, { ok: false, error: '同名用户已存在，请先拒绝该申请' }); return; }
        const starter = cloneJSON(normalizePages(
          (config.guest && config.guest.pages && config.guest.pages.length) ? config.guest.pages : config.pages, 12));
        config.users.push({
          id: 'u' + crypto.randomBytes(6).toString('hex'),
          user: r.user, salt: r.salt, hash: r.hash, role: 'user',
          avatar: '', createdAt: Date.now(), pages: starter
        });
        config.registrations.splice(idx, 1);
        saveConfig(config);
        sendJSON(res, 200, {
          ok: true, registrations: list(),
          users: config.users.map((u) => ({
            id: u.id, user: u.user, role: 'user', createdAt: u.createdAt, avatar: u.avatar || '',
            pages: (u.pages || []).length,
            tabs: (u.pages || []).reduce((n, p) => n + (p.tabs || []).length, 0)
          }))
        });
        return;
      }
      sendJSON(res, 400, { ok: false, error: 'unknown action' });
      return;
    }

    // ---------- v1.0.1：内外网自动判定 ----------
    // GET /api/netcheck：公开接口（访客也要判定）。返回站点级配置 + 服务端解析的 DDNS IP + 访问者出口 IP。
    // 前端据此 + WebRTC 本机 IP + 本机记忆做融合，最终 result 在前端算出（WebRTC 只有浏览器拿得到）。
    if (pathname === '/api/netcheck' && req.method === 'GET') {
      const nm = config.netMode || {};
      const host = validDdnsHost(nm.ddnsHost);
      let ddns = { ok: false, v4: '', v6: '' };
      if (host && nm.enabled) ddns = await resolveDdns(host);
      const vip = visitorIP(req);
      const fam = (vip.includes(':') && !vip.startsWith('::ffff:')) ? 6 : 4;
      sendJSON(res, 200, {
        enabled: nm.enabled === true,
        ddnsHost: host,
        lanSubnets: Array.isArray(nm.lanSubnets) ? nm.lanSubnets.slice(0, 100) : [],
        ipv6Prefix: String(nm.ipv6Prefix || ''),
        // v1.0.5：判定方式与路由器地址（前端按顺序评估 + 路由器连通探测）
        methods: Array.isArray(nm.methods) && nm.methods.length ? nm.methods : ['ddns', 'subnet', 'gateway'],
        routerHost: String(nm.routerHost || ''),
        visitorIp: vip,
        visitorFamily: fam,
        ddnsV4: ddns.v4 || '',
        ddnsV6: ddns.v6 || '',
        ddnsOk: ddns.ok === true,
        ddnsError: ddns.error || '',
        at: Date.now()
      });
      return;
    }
    // /api/nettest：管理员「测试解析」。GET 用已保存配置；POST 用表单当前值（先测试、后保存，不落盘）。
    if (pathname === '/api/nettest' && (req.method === 'GET' || req.method === 'POST')) {
      if (!isAdmin(req)) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      let posted = null;
      if (req.method === 'POST') {
        const buf = await readBody(req, 16 * 1024);
        try { posted = JSON.parse(buf.toString('utf8')); } catch { posted = null; }
      }
      const nm = config.netMode || {};
      const hostRaw = posted && posted.ddnsHost != null ? String(posted.ddnsHost) : nm.ddnsHost;
      const host = validDdnsHost(hostRaw);
      if (host) DNS_CACHE.delete(host); // 强制刷新
      const ddns = host ? await resolveDdns(host) : { ok: false, error: '未配置域名', v4: '', v6: '' };
      const vip = visitorIP(req);
      const fam = (vip.includes(':') && !vip.startsWith('::ffff:')) ? 6 : 4;
      const pf = String(posted && posted.ipv6Prefix != null ? posted.ipv6Prefix : (nm.ipv6Prefix || '')).trim();
      const pkDdns = v6PrefixKey(ddns.v6, pf);
      const match6 = !!(pkDdns && vip && fam === 6 && pkDdns === v6PrefixKey(vip, pf));
      sendJSON(res, 200, {
        host: host || String(hostRaw || ''),
        ok: ddns.ok === true,
        v4: ddns.v4 || '', v6: ddns.v6 || '',
        error: ddns.error || '',
        visitorIp: vip,
        visitorFamily: fam,
        ipv6Prefix: pf,
        match4: !!(ddns.v4 && ddns.v4 === vip),
        match6: match6,
        at: Date.now()
      });
      return;
    }
    // POST /api/netconfig：管理员保存站点级内外网配置
    if (pathname === '/api/netconfig' && req.method === 'POST') {
      if (!isAdmin(req)) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      const buf = await readBody(req, 64 * 1024);
      let posted;
      try { posted = JSON.parse(buf.toString('utf8')); }
      catch { sendJSON(res, 400, { error: 'invalid json' }); return; }
      const nm = config.netMode || (config.netMode = JSON.parse(JSON.stringify(DEFAULT_CONFIG.netMode)));
      nm.enabled = posted && posted.enabled === true;
      nm.ddnsHost = validDdnsHost(posted && posted.ddnsHost); // 非法域名会被清成空
      nm.ipv6Prefix = String((posted && posted.ipv6Prefix) || '').trim().slice(0, 100);
      // 内网段白名单：不限条数（仅防滥用上限 100），基础格式校验（CIDR 或内网 IP）
      const subs = Array.isArray(posted && posted.lanSubnets) ? posted.lanSubnets : [];
      nm.lanSubnets = subs.slice(0, 100).map((s) => String(s || '').trim().slice(0, 60))
        .filter((s) => /^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$/.test(s) || /^[0-9a-f:]+(\/\d{1,3})?$/i.test(s));
      // v1.0.5：判定方式（勾选 + 优先级）与路由器连通地址
      const NET_METHOD_KEYS = ['ddns', 'subnet', 'gateway'];
      const mts = Array.isArray(posted && posted.methods) ? posted.methods : null;
      nm.methods = mts
        ? mts.map((m) => String(m || '')).filter((m) => NET_METHOD_KEYS.indexOf(m) > -1)
            .filter((m, i, arr) => arr.indexOf(m) === i).slice(0, 8)
        : NET_METHOD_KEYS.slice();
      nm.routerHost = String((posted && posted.routerHost) || '').trim().slice(0, 200)
        .split(/[,，\s]+/).filter(Boolean).map((h) => h.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').slice(0, 80)).slice(0, 6).join(',');
      if (nm.ddnsHost) DNS_CACHE.delete(nm.ddnsHost); // 域名变更，清缓存
      saveConfig(config);
      sendJSON(res, 200, { ok: true, netMode: nm });
      return;
    }

    // 定位：根据配置（自动IP / 指定城市）解析出经纬度与城市名
    if (pathname === '/api/location' && req.method === 'GET') {
      try {
        const loc = await cacheGet('loc', config.weather.mode + '|' + config.weather.city + '|' + config.weather.provider, () => resolveLocation(config));
        sendJSON(res, 200, loc);
      } catch (e) {
        sendJSON(res, 200, { error: true, msg: String(e && e.message || e) });
      }
      return;
    }

    // 天气：按配置的数据源取数（中国天气网 / 和风 JWT / Open-Meteo，自动兜底）
    if (pathname === '/api/weather' && req.method === 'GET') {
      const lat = parsed.searchParams.get('lat');
      const lon = parsed.searchParams.get('lon');
      const city = parsed.searchParams.get('city') || '';
      const onlyCity = config.weather.provider === 'chinaweather';
      if ((!lat || !lon) && !onlyCity) { sendJSON(res, 400, { error: 'missing lat/lon' }); return; }
      try {
        const key = (lat || '0') + ',' + (lon || '0') + '|' + city + '|' + config.weather.provider;
        const w = await cacheGet('wx', key, () => getWeather(config, +lat || 0, +lon || 0, city));
        sendJSON(res, 200, w);
      } catch (e) {
        sendJSON(res, 200, { error: true, msg: String(e && e.message || e) });
      }
      return;
    }

    // 上传（base64 JSON: {filename, data, mime}）
    if (pathname === '/api/upload' && req.method === 'POST') {
      if (!authOK(req)) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      // v1.0.3：普通用户可被单独关闭「上传图标」权限
      const _ups = authInfo(req);
      if (_ups && _ups.role === 'user' && !userPerms(_ups).upload) {
        sendJSON(res, 403, { error: '当前账号没有上传权限，请联系管理员开启' });
        return;
      }
      const buf = await readBody(req);
      let body;
      try { body = JSON.parse(buf.toString('utf8')); }
      catch { sendJSON(res, 400, { error: 'invalid json' }); return; }
      const data = body && body.data;
      let filename = (body && body.filename) || '';
      if (!data || typeof data !== 'string') { sendJSON(res, 400, { error: 'missing data' }); return; }
      const m = /^data:([^;]+);base64,(.*)$/.exec(data) || /^([^;]*);base64,(.*)$/.exec(data);
      let b64, mime;
      if (m) { mime = m[1] || body.mime || 'application/octet-stream'; b64 = m[2]; }
      else { b64 = data; mime = body.mime || 'application/octet-stream'; }
      const bin = Buffer.from(b64, 'base64');
      if (bin.length > 8 * 1024 * 1024) { sendJSON(res, 413, { error: 'file too large' }); return; }

      // 文件名安全化：上传只允许栅格图片白名单，svg 可内嵌脚本会造成同源存储型 XSS，拒绝。
      const extMap = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/gif': '.gif', 'image/webp': '.webp', 'image/x-icon': '.ico' };
      let ext = extMap[mime] || path.extname(filename).toLowerCase() || '';
      const IMG_EXT = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico'];
      if (IMG_EXT.indexOf(ext) < 0) { sendJSON(res, 400, { error: '仅支持 png/jpg/gif/webp/ico 图片' }); return; }
      const safeName = (crypto.randomBytes(8).toString('hex') + ext).replace(/[^a-zA-Z0-9._-]/g, '');
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      fs.writeFileSync(path.join(UPLOAD_DIR, safeName), bin);
      sendJSON(res, 200, { ok: true, url: '/uploads/' + safeName });
      return;
    }

    // 生成和风 JWT 密钥对（需鉴权）：私钥存服务端并返回给管理员（已登录），公钥用于上传到和风控制台
    if (pathname === '/api/qweather-keygen' && req.method === 'POST') {
      if (!authOK(req)) { sendJSON(res, 401, { error: 'unauthorized' }); return; }
      try {
        const kp = genQweatherKeyPair();
        config.weather = config.weather || {};
        config.weather.qweatherPrivateKey = kp.privateKey;
        saveConfig(config);
        sendJSON(res, 200, { ok: true, publicKey: kp.publicKey, privateKey: kp.privateKey });
      } catch (e) {
        sendJSON(res, 500, { error: String(e && e.message || e) });
      }
      return;
    }

    // 图标代理：服务端拉取图标 hub 图片并流式返回，规避图床防盗链（仅允许 iconHub 域名）
    if (pathname === '/api/icon' && req.method === 'GET') {
      const u = parsed.searchParams.get('u');
      if (!u) { sendJSON(res, 400, { error: 'missing u' }); return; }
      let target;
      try { target = new URL(decodeURIComponent(u)); } catch (e) { sendJSON(res, 400, { error: 'bad url' }); return; }
      let allowedHost;
      try { allowedHost = new URL(config.iconHub || 'http://192.168.9.126:28080').host; } catch (e) { allowedHost = '192.168.9.126:28080'; }
      if (target.protocol !== 'http:' && target.protocol !== 'https:') { sendJSON(res, 403, { error: 'forbidden' }); return; }
      if (target.host !== allowedHost) { sendJSON(res, 403, { error: 'forbidden host' }); return; }
      try {
        const cached = _cache.icon[target.href];
        if (cached && Date.now() - cached.t < 3600000) {
          res.writeHead(200, { 'Content-Type': cached.type, 'Cache-Control': 'public, max-age=3600' });
          return res.end(cached.buf);
        }
        const r = await fetchBuffer(target.href, 10000);
        _cache.icon[target.href] = { t: Date.now(), buf: r.buffer, type: r.contentType };
        res.writeHead(200, { 'Content-Type': r.contentType, 'Cache-Control': 'public, max-age=3600' });
        res.end(r.buffer);
      } catch (e) {
        sendJSON(res, 502, { error: 'fetch failed: ' + String(e && e.message || e) });
      }
      return;
    }

    // 上传文件静态服务
    if (pathname.startsWith('/uploads/')) {
      const fp = safeResolve(UPLOAD_DIR, pathname.slice('/uploads'.length));
      if (!fp) { res.writeHead(403); res.end('Forbidden'); return; }
      serveStatic(res, fp);
      return;
    }

    // 管理页
    if (pathname === '/admin' || pathname === '/admin.html') {
      serveStatic(res, path.join(PUBLIC_DIR, 'admin.html'));
      return;
    }
    // v0.7：独立登录页
    if (pathname === '/login' || pathname === '/login.html') {
      serveStatic(res, path.join(PUBLIC_DIR, 'login.html'));
      return;
    }
    // v0.9：宣传落地页（公开展示页，底部版权与首页一致）
    if (pathname === '/ad' || pathname === '/ad.html') {
      serveStatic(res, path.join(PUBLIC_DIR, 'ad.html'));
      return;
    }

    // 首页 / 静态资源
    if (pathname === '/' ) {
      serveStatic(res, path.join(PUBLIC_DIR, 'index.html'));
      return;
    }
    const fp = safeResolve(PUBLIC_DIR, pathname);
    if (!fp) { res.writeHead(403); res.end('Forbidden'); return; }
    serveStatic(res, fp);
  } catch (e) {
    sendJSON(res, 500, { error: String(e && e.message || e) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`OnlyTab running at http://${HOST}:${PORT}  (data: ${DATA_DIR})`);
});
