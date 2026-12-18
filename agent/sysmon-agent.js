'use strict';

/**
 * OnlyTab 系统监控 Agent（v1.2.21，零依赖单文件）
 * 用法：node sysmon-agent.js [--port 9109] [--token 你的密钥]
 * 在任何需要被监控的机器上跑起来，OnlyTab 服务端通过 /api/sysmon?src=agent 拉取。
 * 只监听本机回环 + 局域网，不写任何文件，无外部依赖。
 */
const http = require('http');
const crypto = require('crypto');
const core = require('./sysmon-core');

const argv = process.argv.slice(2);
function arg(name, def) {
  var i = argv.indexOf(name);
  return i > -1 && argv[i + 1] ? argv[i + 1] : def;
}
const PORT = parseInt(arg('--port', process.env.SYSMON_PORT || '9109'), 10);
const TOKEN = String(arg('--token', process.env.SYSMON_TOKEN || ''));
const DISK_PATHS = String(arg('--disks', process.env.SYSMON_DISKS || ''))
  .split(',').map(function (s) { return s.trim(); }).filter(Boolean);

const server = http.createServer(async function (req, res) {
  const u = new URL(req.url || '/', 'http://localhost');
  const send = function (code, obj) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(obj));
  };
  if (u.pathname === '/health') { send(200, { ok: true, agent: true, port: PORT }); return; }
  if (u.pathname !== '/metrics' && u.pathname !== '/') { send(404, { ok: false, error: 'not found' }); return; }
  if (TOKEN) {
    const got = req.headers['x-sysmon-token'] || '';
    const a = Buffer.from(String(got)), b = Buffer.from(TOKEN);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) { send(401, { ok: false, error: 'unauthorized' }); return; }
  }
  try {
    const data = await core.collect({ diskPaths: DISK_PATHS });
    send(200, data);
  } catch (e) {
    send(500, { ok: false, error: String(e && e.message || e) });
  }
});

server.listen(PORT, '0.0.0.0', function () {
  console.log('OnlyTab sysmon agent listening on :' + PORT + (TOKEN ? ' (token protected)' : ''));
});
