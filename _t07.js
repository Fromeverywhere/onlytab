'use strict';
/* v0.7 后端集成测试：多用户 / 个人分页面 / 登录页 / 分页面图标 */
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = 3311;
const DATA = path.join(os.tmpdir(), 'ot07data_' + Date.now());
fs.mkdirSync(DATA, { recursive: true });

let pass = 0, fail = 0;
function ok(cond, name, extra) {
  if (cond) { pass++; console.log('  OK   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); }
}
function eq(name, a, b) { ok(a === b, name, a); }

function req(method, p, body, token) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
    const r = http.request({ host: '127.0.0.1', port: PORT, path: p, method, headers: Object.assign(
      { 'Content-Type': 'application/json' },
      data ? { 'Content-Length': data.length } : {},
      token ? { 'x-admin-token': token } : {}
    ) }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch (e) {}
        resolve({ status: res.statusCode, body: json, text });
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    env: Object.assign({}, process.env, { PORT: String(PORT), DATA_DIR: DATA }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  srv.stdout.on('data', () => {});
  srv.stderr.on('data', (d) => process.stderr.write('[srv] ' + d));
  for (let i = 0; i < 80; i++) {
    try { const r = await req('GET', '/healthz'); if (r.status === 200) break; } catch (e) {}
    await new Promise(r => setTimeout(r, 120));
  }

  console.log('\n[基础] 默认配置 / 公开字段');
  let cfg = (await req('GET', '/api/config')).body;
  eq('默认 1 个分页面', cfg.pages.length, 1);
  eq('默认页图标 preset:home', cfg.pages[0].icon, 'preset:home');
  ok(cfg.account === undefined, '公开配置不含 account');
  ok(cfg.users === undefined, '公开配置不含 users');

  console.log('\n[登录] 管理员 / 错误密码');
  let r = await req('POST', '/api/login', { user: 'admin', pass: 'OnlyTab' });
  eq('管理员登录成功', r.body.ok, true);
  eq('返回角色 admin', r.body.role, 'admin');
  const ADMIN = r.body.token;
  r = await req('POST', '/api/login', { user: 'admin', pass: 'wrong-pass' });
  eq('错误密码被拒绝', r.body.ok, false);

  const acct = (await req('GET', '/api/account', null, ADMIN)).body;
  eq('/api/account 角色', acct.role, 'admin');
  const me = (await req('GET', '/api/me', null, ADMIN)).body;
  eq('/api/me 返回管理员分页', me.pages.length, 1);

  console.log('\n[用户] 创建 / 列表 / 初始页面');
  r = await req('POST', '/api/users', { action: 'add', user: 'bob', pass: 'bobpass1' }, ADMIN);
  eq('创建用户成功', r.body.ok, true);
  eq('用户列表 1 人', (r.body.users || []).length, 1);
  const BOB_ID = r.body.users[0].id;
  ok(r.body.users[0].pages >= 1, '新用户带初始分页面', r.body.users[0]);
  ok(r.body.users[0].tabs >= 1, '新用户复制了公开页标签', r.body.users[0].tabs);

  r = await req('POST', '/api/users', { action: 'add', user: 'bob', pass: 'bobpass1' }, ADMIN);
  eq('重复用户名被拒绝', r.body.ok, false);
  r = await req('POST', '/api/users', { action: 'add', user: 'tom', pass: '123' }, ADMIN);
  eq('短密码被拒绝', r.body.ok, false);

  console.log('\n[用户登录] 角色与个人页隔离');
  r = await req('POST', '/api/login', { user: 'bob', pass: 'bobpass1' });
  eq('普通用户登录成功', r.body.ok, true);
  eq('普通用户角色', r.body.role, 'user');
  const BOB = r.body.token;

  const bme = (await req('GET', '/api/me', null, BOB)).body;
  eq('bob 的 /api/me 角色', bme.role, 'user');
  eq('bob 个人页数 = 1', bme.pages.length, 1);

  // bob 新增自己的第二页
  r = await req('POST', '/api/pages', { action: 'add', name: '工作' }, BOB);
  eq('bob 新增分页面', r.body.ok, true);
  eq('bob 现在 2 页', r.body.pages.length, 2);
  const BOB_P2 = r.body.pages[1].id;
  const pubPages = (await req('GET', '/api/config')).body.pages;
  eq('公开页没有被动到', pubPages.length, 1);

  // bob 保存自己的页面（改名 + 图标）
  const bpages = (await req('GET', '/api/me', null, BOB)).body.pages;
  bpages[0].name = '我的首页';
  bpages[0].icon = 'preset:star';
  r = await req('POST', '/api/config', { pages: bpages }, BOB);
  eq('bob 保存配置', r.body.ok, true);
  eq('bob 保存返回 scope=user', r.body.scope, 'user');
  const bme2 = (await req('GET', '/api/me', null, BOB)).body;
  eq('bob 页面改名生效', bme2.pages[0].name, '我的首页');
  eq('bob 页面图标生效', bme2.pages[0].icon, 'preset:star');
  const adminCfg = (await req('GET', '/api/config')).body;
  eq('管理员公开页名称未变', adminCfg.pages[0].name, '首页');
  eq('管理员公开页图标未变', adminCfg.pages[0].icon, 'preset:home');

  console.log('\n[权限] 普通用户不能动全局');
  eq('普通用户读全局默认 401', (await req('GET', '/api/default', null, BOB)).status, 401);
  eq('普通用户写全局默认 401', (await req('POST', '/api/default', {}, BOB)).status, 401);
  eq('普通用户读用户列表 401', (await req('GET', '/api/users', null, BOB)).status, 401);
  eq('普通用户建用户 401', (await req('POST', '/api/users', { action: 'add', user: 'x', pass: 'xxxxxx' }, BOB)).status, 401);
  eq('未登录排序 401', (await req('POST', '/api/order', { order: [] })).status, 401);
  eq('未登录分页面 401', (await req('POST', '/api/pages', { action: 'add' })).status, 401);

  console.log('\n[按页接口] 用户自己的页面');
  const valid = (await req('GET', '/api/me', null, BOB)).body.pages[1];
  const ids = (valid.tabs || []).map(t => 't:' + t.id).concat((valid.widgets || []).map(w => 'w:' + w.id));
  r = await req('POST', '/api/order', { pageId: BOB_P2, order: ids }, BOB);
  eq('bob 按页排序成功', r.body.ok, true);
  eq('排序 scope=user', r.body.scope, 'user');
  const bp1 = (await req('GET', '/api/me', null, BOB)).body.pages[0];
  const bp1tabs = (bp1.tabs || []).map((t, i) => ({ id: t.id, group: i === 0 ? 'g1' : '' }));
  r = await req('POST', '/api/groups', { pageId: bp1.id, groups: [{ id: 'g1', name: '组', span: 4, rowSpan: 3 }], tabs: bp1tabs, order: [] }, BOB);
  eq('bob 分组保存成功', r.body.ok, true);
  const afterG = (await req('GET', '/api/me', null, BOB)).body.pages[0];
  eq('分组尺寸持久化', afterG.groups.length ? afterG.groups[0].span : 0, 4);
  eq('分组行高持久化', afterG.groups.length ? afterG.groups[0].rowSpan : 0, 3);
  eq('管理员公开页仍无分组', (await req('GET', '/api/config')).body.pages[0].groups.length, 0);

  console.log('\n[分页面图标] update / 上限');
  r = await req('POST', '/api/pages', { action: 'update', pageId: BOB_P2, icon: 'preset:book', name: '工作台' }, BOB);
  eq('图标更新成功', r.body.ok, true);
  ok(r.body.pages.some(p => p.id === BOB_P2 && p.icon === 'preset:book' && p.name === '工作台'), '图标与名称写入', r.body.pages);
  r = await req('POST', '/api/pages', { action: 'update', pageId: BOB_P2, icon: '/uploads/a.png' }, BOB);
  ok(r.body.pages.some(p => p.id === BOB_P2 && p.icon === '/uploads/a.png'), '自定义图片图标可保存', r.body.pages);

  // 12 页上限
  for (let i = 0; i < 12; i++) await req('POST', '/api/pages', { action: 'add', name: 'p' + i }, BOB);
  const bmax = (await req('GET', '/api/me', null, BOB)).body.pages.length;
  eq('分页面上限 12', bmax, 12);

  console.log('\n[管理员] 保存不会清掉用户');
  const full = (await req('GET', '/api/config')).body;
  full.site.title = 'OnlyTab07';
  r = await req('POST', '/api/config', full, ADMIN);
  eq('管理员保存成功', r.body.ok, true);
  const usersAfter = (await req('GET', '/api/users', null, ADMIN)).body.users;
  eq('用户仍在', usersAfter.length, 1);
  eq('bob 的 12 页仍在', usersAfter[0].pages, 12);

  console.log('\n[改密] 用户改密后旧会话失效');
  r = await req('POST', '/api/account', { user: 'bob', pass: 'newpass9' }, BOB);
  eq('bob 改密成功', r.body.ok, true);
  eq('旧 token 失效', (await req('GET', '/api/me', null, BOB)).status, 401);
  r = await req('POST', '/api/login', { user: 'bob', pass: 'newpass9' });
  eq('新密码可登录', r.body.ok, true);
  const BOB2 = r.body.token;

  console.log('\n[删除用户] 会话与数据一起清掉');
  r = await req('POST', '/api/users', { action: 'delete', id: BOB_ID }, ADMIN);
  eq('删除用户成功', r.body.ok, true);
  eq('列表为空', (r.body.users || []).length, 0);
  eq('被删用户会话失效', (await req('GET', '/api/me', null, BOB2)).status, 401);

  console.log('\n[登录页 / 静态资源]');
  const lp = await req('GET', '/login');
  eq('/login 200', lp.status, 200);
  ok(lp.text.indexOf('OnlyTab控制台登录') > -1, '登录页标题正确');
  ok(lp.text.indexOf('/api/login') > -1, '登录页含登录提交');
  const pj = await req('GET', '/pageicons.js');
  eq('pageicons.js 200', pj.status, 200);
  ok(pj.text.indexOf('preset') > -1, '图标脚本可访问');
  const gh = await req('GET', '/icons/ghs.png');
  eq('备案图标可访问', gh.status, 200);

  console.log('\n[兼容] 旧扁平 config 与旧 sessions');
  const flat = {
    site: { title: 'Old' }, style: {}, search: { engines: [] }, weather: {},
    tabs: [{ id: 't1', name: '旧标签', url: 'https://x.test' }],
    widgets: [], groups: [], layout: { order: ['t:t1'] }
  };
  fs.writeFileSync(path.join(DATA, 'config.json'), JSON.stringify(flat));
  // 用 /api/config 保存触发迁移
  const flatCfg = (await req('GET', '/api/config')).body;
  ok(Array.isArray(flatCfg.pages) && flatCfg.pages.length === 1, '旧配置迁移为单页', flatCfg.pages && flatCfg.pages.length);
  ok(!('tabs' in flatCfg), '根级扁平字段已清空');

  srv.kill();
  await new Promise(r => setTimeout(r, 600));

  console.log('\n[会话] 旧格式 sessions.json 视为管理员（重启兼容）');
  const LEG = 'legacytoken0123456789abcdef';
  fs.writeFileSync(path.join(DATA, 'sessions.json'), JSON.stringify([{ t: LEG, exp: Date.now() + 86400000 }]));
  const srv2 = spawn(process.execPath, [path.join(__dirname, 'server.js')], {
    env: Object.assign({}, process.env, { PORT: String(PORT), DATA_DIR: DATA }),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  for (let i = 0; i < 80; i++) {
    try { if ((await req('GET', '/healthz')).status === 200) break; } catch (e) {}
    await new Promise(r => setTimeout(r, 120));
  }
  const leg = await req('GET', '/api/me', null, LEG);
  eq('旧会话仍可用', leg.status, 200);
  eq('旧会话按管理员处理', leg.body && leg.body.role, 'admin');
  const legWrite = await req('POST', '/api/order', { pageId: 'p1', order: leg.body.pages[0].layout.order }, LEG);
  eq('旧会话可写（管理员权限）', legWrite.status, 200);
  const legUsers = await req('GET', '/api/users', null, LEG);
  eq('旧会话可读用户列表', legUsers.status, 200);
  srv2.kill();

  console.log('\n================ v0.7 后端测试 ================');
  console.log('  通过 ' + pass + ' / 失败 ' + fail);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
