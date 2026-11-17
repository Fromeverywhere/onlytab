'use strict';
/* v0.7 UI 测试：首页分页栏 / 滚轮翻页 / 顶部锁定 / 登录页 / 控制台多用户 */
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 3312, CDP_PORT = 9337;
const DATA = path.join(os.tmpdir(), 'ot07ui_' + Date.now());
const PROF = path.join(os.tmpdir(), 'ot07prof_' + Date.now());
const SHOT = path.join(os.tmpdir(), 'ot07shot');
fs.mkdirSync(DATA, { recursive: true });
fs.mkdirSync(SHOT, { recursive: true });

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n, extra) {
  if (c) { pass++; console.log('  OK   ' + n); }
  else { fail++; console.log('  FAIL ' + n + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); }
}
function eq(n, a, b) { ok(a === b, n, a); }

function req(method, p, body, token) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const r = http.request({ host: '127.0.0.1', port: PORT, path: p, method, headers: Object.assign(
      { 'Content-Type': 'application/json' },
      data ? { 'Content-Length': data.length } : {},
      token ? { 'x-admin-token': token } : {}
    ) }, (res) => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const t = Buffer.concat(chunks).toString('utf8');
        let j = null; try { j = JSON.parse(t); } catch (e) {}
        resolve({ status: res.statusCode, body: j });
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

function CDP(url) {
  const ws = new WebSocket(url);
  let id = 0; const pend = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  };
  return {
    ready: new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; }),
    send: (method, params) => new Promise(res => {
      const i = ++id; pend.set(i, x => res(x.result || {}));
      ws.send(JSON.stringify({ id: i, method, params: params || {} }));
    }),
    close: () => ws.close()
  };
}

(async () => {
  let _srv = null, _edge = null;
  process.on('exit', () => {
    try { if (_edge) _edge.kill(); } catch (e) {}
    try { if (_srv) _srv.kill(); } catch (e) {}
  });
  const srv = _srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    env: Object.assign({}, process.env, { PORT: String(PORT), DATA_DIR: DATA }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  srv.stderr.on('data', d => process.stderr.write('[srv] ' + d));
  for (let i = 0; i < 80; i++) {
    try { if ((await req('GET', '/healthz')).status === 200) break; } catch (e) {}
    await sleep(120);
  }

  // ---------- 造数据 ----------
  const ADMIN = (await req('POST', '/api/login', { user: 'admin', pass: 'OnlyTab' })).body.token;
  let cfg = (await req('GET', '/api/config')).body;
  cfg.site.police = '京公网安备11010502000000号';
  cfg.site.icp = '京ICP备00000000号';
  await req('POST', '/api/config', cfg, ADMIN);
  const add = (await req('POST', '/api/pages', { action: 'add', name: '工作', icon: 'preset:work' }, ADMIN)).body;
  const P2 = add.pageId;
  const pages = (await req('GET', '/api/config')).body.pages;
  pages[1].tabs = [
    { id: 't1', name: 'GitHub', url: 'https://github.com', icon: '/icons/github.png' },
    { id: 't2', name: 'Notion', url: 'https://www.notion.so', icon: '/icons/notion.png' }
  ];
  pages[1].layout.order = ['t:t1', 't:t2'].concat(pages[1].widgets.map(w => 'w:' + w.id));
  await req('POST', '/api/config', Object.assign({}, (await req('GET', '/api/config')).body, { pages }), ADMIN);
  await req('POST', '/api/users', { action: 'add', user: 'bob', pass: 'bobpass1' }, ADMIN);

  // ---------- 启动浏览器 ----------
  const edge = _edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=' + CDP_PORT, '--user-data-dir=' + PROF, '--window-size=1280,600', 'about:blank'], { stdio: 'ignore' });
  let target = null;
  for (let i = 0; i < 120; i++) {
    try { const l = await (await fetch('http://127.0.0.1:' + CDP_PORT + '/json/list')).json(); target = l.find(x => x.type === 'page'); if (target) break; } catch (e) {}
    await sleep(140);
  }
  const c = new CDP(target.webSocketDebuggerUrl);
  await c.ready;
  await c.send('Page.enable');
  await c.send('Runtime.enable');
  const ev = async (expr) => {
    const r = await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) return { __err: (r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text };
    return r.result.value;
  };
  const shot = async (name) => {
    const r = await c.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOT, name), Buffer.from(r.data, 'base64'));
  };
  const goto = async (url, ms) => { await c.send('Page.navigate', { url }); await sleep(ms || 1800); };

  // ---------- 匿名首页 ----------
  console.log('\n[首页] 匿名状态');
  await goto('http://127.0.0.1:' + PORT + '/', 2200);
  eq('JS 无错误', await ev('typeof PAGE !== "undefined" && !!CONFIG'), true);
  eq('可见圆形按钮 = 控制台 + 登录', await ev('document.querySelectorAll(".ca-btn:not(.hidden)").length'), 2);
  eq('控制台图标是终端窗口', await ev('!!document.querySelector("#consoleBtn svg rect")'), true);
  eq('控制台图标已无太阳射线', await ev('document.querySelectorAll("#consoleBtn svg circle").length'), 0);
  eq('分页栏默认隐藏', await ev('document.getElementById("pageRail").classList.contains("show")'), false);
  eq('分页栏按钮 2 个', await ev('document.querySelectorAll(".pr-btn").length'), 2);
  eq('第 1 页图标为预设线条图标', await ev('!!document.querySelector(".pr-btn:nth-child(1) .pr-ico svg")'), true);
  eq('第 2 页图标为工作图标', await ev('!!document.querySelector(".pr-btn:nth-child(2) .pr-ico svg")'), true);
  eq('分页栏提示文字', await ev('[...document.querySelectorAll(".pr-tip")].map(function(e){return e.textContent;}).join("/")'), '首页/工作');
  await ev('document.dispatchEvent(new MouseEvent("mousemove",{clientX:18,clientY:320,bubbles:true})); "ok"');
  await sleep(220);
  eq('鼠标靠近左侧后分页栏滑出', await ev('document.getElementById("pageRail").classList.contains("show")'), true);

  console.log('\n[首页] 顶部锁定 / 备案图标 / 滚动');
  eq('页面整体不滚动', await ev('getComputedStyle(document.body).overflowY'), 'hidden');
  const beian = await ev(`(function(){
    var img=document.querySelector('.footer .beian-ico');
    if(!img) return {none:true};
    var b=img.getBoundingClientRect();
    var fs=parseFloat(getComputedStyle(document.querySelector('.footer')).fontSize);
    return {h:Math.round(b.height*10)/10, w:Math.round(b.width*10)/10, fs:fs};
  })()`);
  ok(!beian.none && Math.abs(beian.h - beian.fs) <= 1.6, '备案图标与文字等高', beian);
  const scrollable = await ev('(function(){var w=document.getElementById("boardWrap");return w.scrollHeight>w.clientHeight+4;})()');
  eq('看板内容可上下滚动', scrollable, true);
  await ev('document.getElementById("boardWrap").scrollTop = 160; "ok"');
  await sleep(320);
  eq('滚动后头部收紧', await ev('document.querySelector(".top").classList.contains("compact")'), true);
  const clockH = await ev('getComputedStyle(document.querySelector(".clock")).fontSize');
  ok(parseFloat(clockH) <= 46, '收紧后时钟变小', clockH);
  await shot('home.png');

  console.log('\n[首页] 滚轮翻页');
  await ev('document.getElementById("boardWrap").scrollTop = 99999; "ok"');
  await sleep(150);
  await ev('document.getElementById("boardWrap").dispatchEvent(new WheelEvent("wheel",{deltaY:260,bubbles:true,cancelable:true})); "ok"');
  await sleep(700);
  eq('滚轮向下切到第 2 页', await ev('document.querySelector(".pr-btn.active .pr-tip").textContent'), '工作');
  eq('第 2 页只有 2 标签 + 2 组件', await ev('document.querySelectorAll(".board-item").length'), 4);
  eq('切页后回到顶部', await ev('document.getElementById("boardWrap").scrollTop'), 0);
  await sleep(200);
  await ev('document.getElementById("boardWrap").dispatchEvent(new WheelEvent("wheel",{deltaY:-260,bubbles:true,cancelable:true})); "ok"');
  await sleep(700);
  eq('滚轮向上切回第 1 页', await ev('document.querySelector(".pr-btn.active .pr-tip").textContent'), '首页');
  await shot('page2.png');

  console.log('\n[登录页] 独立页面');
  await goto('http://127.0.0.1:' + PORT + '/login?next=%2Fadmin', 1200);
  eq('登录页标题', await ev('document.title'), 'OnlyTab控制台登录');
  eq('登录页大标题', await ev('document.querySelector(".brand h1").textContent.trim()'), 'OnlyTab控制台登录');
  eq('登录页含用户名/密码', await ev('!!document.getElementById("user") && !!document.getElementById("pass")'), true);
  await shot('login.png');
  await ev('document.getElementById("user").value="admin";document.getElementById("pass").value="OnlyTab";document.getElementById("loginForm").requestSubmit();"ok"');
  await sleep(2200);
  eq('登录后进入控制台', await ev('location.pathname'), '/admin');
  eq('控制台已渲染', await ev('document.querySelectorAll("#pageList .pedit").length'), 2);
  eq('管理员可见用户菜单', await ev('[...document.querySelectorAll(".nav button")].filter(function(b){return !b.classList.contains("hidden")}).map(function(b){return b.dataset.page}).indexOf("users") > -1'), true);

  console.log('\n[控制台] 滚动 / 分页面图标 / 用户管理');
  const sc = await ev('(function(){var d=document.documentElement;return {sh:d.scrollHeight, ih:window.innerHeight, oy:getComputedStyle(document.body).overflowY};})()');
  ok(sc.sh > sc.ih + 40, '控制台页面可竖向滚动', sc);
  ok(sc.oy === 'auto' || sc.oy === 'scroll', 'body overflow-y 已放开', sc.oy);
  await ev('window.scrollTo(0, 500); "ok"');
  await sleep(200);
  ok((await ev('window.scrollY')) > 300, '控制台实际能滚动');
  eq('分页面卡片带图标按钮', await ev('document.querySelectorAll("#pageList .pico svg").length'), 2);
  await ev('document.querySelector(\'[data-ppick="1"]\').click(); "ok"');
  await sleep(260);
  eq('图标弹层打开', await ev('document.getElementById("pageIconPick").classList.contains("show")'), true);
  ok((await ev('document.querySelectorAll("#pageIconGrid .cell").length')) >= 24, '预设线条图标不少于 24 个');
  await shot('pageicon.png');
  await ev('document.querySelector(\'#pageIconGrid [data-pk="book"]\').click(); "ok"');
  await sleep(220);
  eq('选择后弹层关闭', await ev('document.getElementById("pageIconPick").classList.contains("show")'), false);
  eq('第 2 页图标已改为 book', await ev('CONFIG.pages[1].icon'), 'preset:book');

  await ev('document.querySelector(\'.nav button[data-page="users"]\').click(); "ok"');
  await sleep(200);
  eq('用户列表含管理员 + bob', await ev('document.querySelectorAll("#userList .uitem").length'), 2);
  await ev('document.getElementById("newUserName").value="carol";document.getElementById("newUserPass").value="carolpass1";document.getElementById("addUserBtn").click();"ok"');
  await sleep(900);
  eq('界面新增用户成功', await ev('document.querySelectorAll("#userList .uitem").length'), 3);
  eq('新增提示', await ev('document.getElementById("userStatus").textContent.indexOf("已创建") > -1'), true);
  await shot('users.png');

  console.log('\n[普通用户] 控制台权限 + 个人页');
  await ev('window.DIRTY=false; document.getElementById("logoutBtn").click(); "ok"');
  await sleep(1600);
  eq('退出后回到登录页', await ev('location.pathname'), '/login');
  await ev('document.getElementById("user").value="bob";document.getElementById("pass").value="bobpass1";document.getElementById("loginForm").requestSubmit();"ok"');
  await sleep(2200);
  eq('bob 进入控制台', await ev('location.pathname'), '/admin');
  eq('bob 是普通用户', await ev('document.body.classList.contains("role-user")'), true);
  eq('bob 只看到 4 个菜单', await ev('[...document.querySelectorAll(".nav button")].filter(function(b){return !b.classList.contains("hidden")}).map(function(b){return b.dataset.page}).join(",")'), 'widgets,pages,tabs,account');
  eq('bob 看不到站点设置', await ev('document.querySelector(\'.nav button[data-page="site"]\').classList.contains("hidden")'), true);
  eq('bob 标题带「我的标签页」', await ev('document.querySelector(".admin h1").textContent.indexOf("我的标签页") > -1'), true);
  eq('bob 个人页 2 个', await ev('document.querySelectorAll("#pageList .pedit").length'), 2);
  await shot('admin-user.png');

  console.log('\n[普通用户] 首页显示个人页');
  await goto('http://127.0.0.1:' + PORT + '/', 2200);
  eq('bob 首页使用个人分页面', await ev('CONFIG.pages.length'), 2);
  eq('bob 首页有编辑按钮', await ev('!!document.querySelector("#editBtn:not(.hidden)")'), true);
  eq('bob 首页不显示登录按钮', await ev('document.getElementById("loginBtn").classList.contains("hidden")'), true);
  eq('bob 分页栏仍渲染图标', await ev('document.querySelectorAll(".pr-btn .pr-ico").length'), 2);

  console.log('\n[手机端] 390×844');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await goto('http://127.0.0.1:' + PORT + '/', 2200);
  const mob = await ev(`(function(){
    var r=document.getElementById('pageRail');
    var b=r.getBoundingClientRect();
    return {btns:document.querySelectorAll('.pr-btn').length, w:Math.round(b.width),
      top:Math.round(b.top), gapBottom:Math.round(window.innerHeight-b.bottom),
      overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
      icons:document.querySelectorAll('.pr-btn .pr-ico').length,
      cards:document.querySelectorAll('.board-item').length,
      op:getComputedStyle(r).opacity};
  })()`);
  ok(mob.btns >= 2 && mob.w > 0 && mob.op === '1', '手机端分页栏常驻可见', mob);
  ok(mob.gapBottom >= 0 && mob.gapBottom <= 40, '分页栏在底部横排', mob);
  ok(mob.overflow <= 1, '手机端无横向溢出', mob);
  eq('手机端分页栏也显示图标', mob.icons, mob.btns);
  await shot('mobile.png');

  await ev('localStorage.clear(); sessionStorage.clear(); "ok"');
  await goto('http://127.0.0.1:' + PORT + '/login', 1400);
  const ml = await ev('(function(){var b=document.querySelector(".btn").getBoundingClientRect();return {w:Math.round(b.width),h:Math.round(b.height),ov:document.documentElement.scrollWidth-document.documentElement.clientWidth};})()');
  ok(ml.w > 240 && ml.ov <= 1, '手机端登录页正常', ml);

  await c.send('Emulation.clearDeviceMetricsOverride');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  // 清过登录态，重新拿一个管理员 token 再进控制台
  await ev(`(async function(){
    var r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user:'admin',pass:'OnlyTab'})});
    var j=await r.json();
    if(j.ok) localStorage.setItem('onlytab_admin_token', j.token);
    return j.ok;
  })()`);
  await goto('http://127.0.0.1:' + PORT + '/admin', 2200);
  const navh = await ev('Math.round(document.querySelector(".nav").getBoundingClientRect().height)');
  ok(navh > 0 && navh < 62, '控制台导航单行不换行', navh);
  await shot('users2.png');

  c.close(); edge.kill(); srv.kill();
  await sleep(300);
  try { fs.rmSync(PROF, { recursive: true, force: true }); } catch (e) {}
  console.log('\n============== v0.7 UI 测试 ==============');
  console.log('  通过 ' + pass + ' / 失败 ' + fail);
  console.log('  截图：' + SHOT);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
