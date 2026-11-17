'use strict';
/* 公网 v0.7 视觉与交互验证 */
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const P = 9341;
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PROF = path.join(os.tmpdir(), 'otpub07_' + Date.now());
const SHOT = path.join(os.tmpdir(), 'otpub07shot');
fs.mkdirSync(SHOT, { recursive: true });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, n, x) => { if (c) { pass++; console.log('  OK   ' + n); } else { fail++; console.log('  FAIL ' + n + (x !== undefined ? '  -> ' + JSON.stringify(x) : '')); } };

function CDP(url) {
  const ws = new WebSocket(url);
  let id = 0; const pend = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
  return {
    ready: new Promise((a, b) => { ws.onopen = a; ws.onerror = b; }),
    send: (method, params) => new Promise(r => { const i = ++id; pend.set(i, v => r(v.result || {})); ws.send(JSON.stringify({ id: i, method, params: params || {} })); }),
    close: () => ws.close()
  };
}

(async () => {
  const edge = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=' + P, '--user-data-dir=' + PROF, '--window-size=1440,900',
    '--ignore-certificate-errors', 'about:blank'], { stdio: 'ignore' });
  let t = null;
  for (let i = 0; i < 120; i++) {
    try { const l = await (await fetch('http://127.0.0.1:' + P + '/json/list')).json(); t = l.find(x => x.type === 'page'); if (t) break; } catch (e) {}
    await sleep(140);
  }
  const c = new CDP(t.webSocketDebuggerUrl);
  await c.ready;
  await c.send('Page.enable'); await c.send('Runtime.enable');
  await c.send('Emulation.setIgnoreCertificateErrors', { ignore: true });
  const ev = async (x) => {
    const r = await c.send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true });
    return r.exceptionDetails ? { __err: r.exceptionDetails.text } : r.result.value;
  };
  const shot = async (n) => { const r = await c.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOT, n), Buffer.from(r.data, 'base64')); };

  await c.send('Page.navigate', { url: 'https://325hub.top/' });
  await sleep(4200);

  console.log('[公网首页]');
  ok((await ev('typeof CONFIG !== "undefined" && !!PAGE')) === true, '首页脚本正常');
  ok((await ev('document.querySelectorAll(".pr-btn").length')) >= 2, '分页栏按钮数');
  ok((await ev('!!document.querySelector("#consoleBtn svg rect")')) === true, '控制台为终端图标');
  ok((await ev('document.getElementById("pageRail").classList.contains("show")')) === false, '分页栏默认隐藏');
  await ev('document.dispatchEvent(new MouseEvent("mousemove",{clientX:16,clientY:420,bubbles:true})); "ok"');
  await sleep(280);
  ok((await ev('document.getElementById("pageRail").classList.contains("show")')) === true, '靠近左边缘后分页栏出现');
  const b = await ev(`(function(){var i=document.querySelector('.footer .beian-ico');if(!i)return{none:1};var r=i.getBoundingClientRect();var fs=parseFloat(getComputedStyle(document.querySelector('.footer')).fontSize);return{h:Math.round(r.height*10)/10,fs:fs};})()`);
  ok(!b.none && Math.abs(b.h - b.fs) <= 1.6, '备案图标与文字等高', b);
  await shot('pub-home.png');

  console.log('[公网滚轮翻页]');
  const before = await ev('document.querySelector(".pr-btn.active").dataset.page');
  await ev('var w=document.getElementById("boardWrap");w.scrollTop=99999;"ok"');
  await sleep(200);
  for (let i = 0; i < 2; i++) {
    await ev('document.getElementById("boardWrap").dispatchEvent(new WheelEvent("wheel",{deltaY:240,bubbles:true,cancelable:true}));"ok"');
    await sleep(320);
  }
  await sleep(500);
  const after = await ev('document.querySelector(".pr-btn.active").dataset.page');
  ok(before !== after, '滚轮切换了分页面', { before, after });
  await shot('pub-page2.png');

  console.log('[公网登录页]');
  await c.send('Page.navigate', { url: 'https://325hub.top/login' });
  await sleep(2000);
  ok((await ev('document.title')) === 'OnlyTab控制台登录', '登录页标题');
  ok((await ev('!!document.getElementById("user") && !!document.getElementById("pass")')) === true, '登录表单存在');
  await shot('pub-login.png');

  await c.send('Page.navigate', { url: 'https://325hub.top/admin' });
  await sleep(2500);
  ok((await ev('location.pathname')) === '/login', '未登录访问控制台被登录页接管');
  ok((await ev('(new URLSearchParams(location.search)).get("next")')) === '/admin', '带 next 回跳参数');

  c.close(); edge.kill();
  await sleep(250);
  try { fs.rmSync(PROF, { recursive: true, force: true }); } catch (e) {}
  console.log('\n===== 公网 v0.7 验证：通过 ' + pass + ' / 失败 ' + fail + ' =====');
  console.log('截图：' + SHOT);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
