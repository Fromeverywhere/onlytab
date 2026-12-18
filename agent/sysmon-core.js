'use strict';

/**
 * OnlyTab 系统监控采集核心（v1.2.21，零依赖，Node 18+）
 * 供 server.js（本机 /api/sysmon）与独立 agent（sysmon-agent.js）共用。
 * 输出统一结构：cpu / mem / disks / load / uptime / net / temp。
 */
const os = require('os');
const fs = require('fs');

const WIN = process.platform === 'win32';

function round(v, digits) {
  var p = Math.pow(10, digits == null ? 1 : digits);
  return Math.round(v * p) / p;
}

// CPU 使用率：两次 os.cpus() 时间差（跨平台的唯一可靠算法）
function cpuSnapshot() {
  var idle = 0, total = 0;
  os.cpus().forEach(function (c) {
    Object.keys(c.times).forEach(function (k) {
      total += c.times[k];
      if (k === 'idle') idle += c.times[k];
    });
  });
  return { idle: idle, total: total };
}

async function cpuUsage(ms) {
  var a = cpuSnapshot();
  await new Promise(function (r) { setTimeout(r, Math.max(60, ms || 220)); });
  var b = cpuSnapshot();
  var dt = b.total - a.total, di = b.idle - a.idle;
  return dt > 0 ? round((1 - di / dt) * 100, 1) : 0;
}

// 磁盘：fs.statfsSync（Node 18.15+）；Linux 用挂载点，Windows 用盘符
function readDisks(paths) {
  var list = Array.isArray(paths) && paths.length ? paths : (WIN ? ['C:\\'] : ['/', '/boot', '/home']);
  var out = [];
  list.slice(0, 12).forEach(function (p) {
    try {
      var st = fs.statfsSync(p);
      var total = st.blocks * st.bsize;
      var free = st.bavail * st.bsize;
      if (!total) return;
      out.push({
        mount: p,
        total: total,
        used: total - free,
        free: free,
        percent: round((total - free) / total * 100, 1)
      });
    } catch (e) { /* 不存在的挂载点跳过 */ }
  });
  return out;
}

// 温度：Linux 从 /sys/class/thermal 读取，取最高值；其他平台 null
function readTemp() {
  if (WIN) return null;
  try {
    var base = '/sys/class/thermal';
    var max = null;
    fs.readdirSync(base).forEach(function (d) {
      if (!/^thermal_zone\d+$/.test(d)) return;
      try {
        var raw = fs.readFileSync(base + '/' + d + '/temp', 'utf8');
        var v = parseInt(raw, 10);
        if (isFinite(v) && v > 0) {
          var c = v > 1000 ? v / 1000 : v;
          if (max === null || c > max) max = c;
        }
      } catch (e) {}
    });
    return max === null ? null : round(max, 1);
  } catch (e) { return null; }
}

// 网络流量：Linux 读 /proc/net/dev 累计字节；其他平台 null
function readNet() {
  if (WIN) return null;
  try {
    var txt = fs.readFileSync('/proc/net/dev', 'utf8');
    var rx = 0, tx = 0;
    txt.split('\n').slice(2).forEach(function (line) {
      var m = /^\s*([^:]+):\s*(.*)$/.exec(line);
      if (!m || /^lo$/.test(m[1].trim())) return;
      var nums = m[2].trim().split(/\s+/);
      if (nums.length >= 9) {
        rx += parseInt(nums[0], 10) || 0;
        tx += parseInt(nums[8], 10) || 0;
      }
    });
    return { rx: rx, tx: tx };
  } catch (e) { return null; }
}

/**
 * 采集本机指标
 * @param {object} opt { diskPaths: string[], cpuMs: number }
 */
async function collect(opt) {
  opt = opt || {};
  var cpus = os.cpus();
  var total = os.totalmem(), free = os.freemem();
  var load = os.loadavg();
  var net = readNet();
  return {
    ok: true,
    at: Date.now(),
    source: 'local',
    host: {
      hostname: os.hostname(),
      platform: os.platform(),
      arch: os.arch(),
      release: os.release(),
      cpuModel: cpus.length ? cpus[0].model : '',
      cores: cpus.length
    },
    cpu: {
      usage: await cpuUsage(opt.cpuMs),
      cores: cpus.length,
      model: cpus.length ? cpus[0].model : ''
    },
    mem: {
      total: total,
      used: total - free,
      free: free,
      percent: total ? round((total - free) / total * 100, 1) : 0
    },
    disks: readDisks(opt.diskPaths),
    load: [round(load[0] || 0, 2), round(load[1] || 0, 2), round(load[2] || 0, 2)],
    uptime: Math.round(os.uptime()),
    temp: readTemp(),
    net: net
  };
}

/** 把 Glances REST API（/api/3 或 /api/4）响应归一成统一结构 */
function fromGlances(d) {
  d = d || {};
  var cpu = d.cpu || {};
  var mem = d.mem || {};
  var load = d.load || {};
  var up = d.uptime || {};
  var disks = (Array.isArray(d.fs) ? d.fs : []).filter(function (x) {
    return x && x.mnt_point && x.size > 0;
  }).map(function (x) {
    return {
      mount: x.mnt_point,
      total: x.size,
      used: x.used,
      free: x.free != null ? x.free : Math.max(0, x.size - (x.used || 0)),
      percent: round(x.percent != null ? x.percent : ((x.used || 0) / x.size * 100), 1)
    };
  });
  var netEntries = (Array.isArray(d.network) ? d.network : []).filter(function (x) {
    return x && x.interface_name && x.interface_name !== 'lo';
  });
  var rx = 0, tx = 0;
  netEntries.forEach(function (x) {
    rx += x.bytes_recv || 0;
    tx += x.bytes_sent || 0;
  });
  var sensors = Array.isArray(d.sensors) ? d.sensors : [];
  var temp = null;
  sensors.forEach(function (s) {
    if (s && /cpu|core|package|tctl|thermal/i.test(s.id || '') && isFinite(s.value) && s.value > 0) {
      if (temp === null || s.value > temp) temp = s.value;
    }
  });
  var total = mem.total || 0, used = mem.used || 0;
  return {
    ok: true,
    at: Date.now(),
    source: 'glances',
    host: {
      hostname: (d.system && d.system.hostname) || (d.system && d.system.os_name) || '',
      platform: (d.system && d.system.os_name) || '',
      arch: (d.system && d.system.architecture) || '',
      release: (d.system && d.system.kernel) || '',
      cpuModel: (d.system && d.system.cpu) || '',
      cores: cpu.cpu_number || (cpusCount(d)) || 0
    },
    cpu: {
      usage: round(cpu.total || 0, 1),
      cores: cpu.cpu_number || (cpusCount(d)) || 0,
      model: (d.system && d.system.cpu) || ''
    },
    mem: {
      total: total, used: used,
      free: mem.free != null ? mem.free : Math.max(0, total - used),
      percent: round(total ? (used / total * 100) : (mem.percent || 0), 1)
    },
    disks: disks,
    load: [round(load.min1 || 0, 2), round(load.min5 || 0, 2), round(load.min15 || 0, 2)],
    uptime: Math.round(up.seconds || 0),
    temp: temp === null ? null : round(temp, 1),
    net: netEntries.length ? { rx: rx, tx: tx } : null
  };
}

function cpusCount(d) {
  var c = d && d.cpu && d.cpu.cpu_number;
  return isFinite(c) ? c : 0;
}

module.exports = { collect: collect, fromGlances: fromGlances, round: round };
