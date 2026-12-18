#!/bin/sh
# OnlyTab 系统监控 Agent - macOS 一键安装 / 管理脚本（无需 sudo）
# 一条命令安装：
#   curl -fsSL https://cdn.jsdelivr.net/gh/Fromeverywhere/onlytab@main/agent/sysmon-install-mac.sh | sh
# 备用源：
#   curl -fsSL https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/agent/sysmon-install-mac.sh | sh
# 管理：脚本自动保存到 ~/.onlytab-sysmon/sysmon-install-mac.sh
#   sh ~/.onlytab-sysmon/sysmon-install-mac.sh status|restart|reset-token|uninstall
# 免交互：环境变量 OT_ACTION / ONLYTAB_URL / SYSMON_PORT / SYSMON_TOKEN / SYSMON_DIR / NODE_MIRROR
# macOS 用 launchd（LaunchAgents）开机自启，Agent 监听 9109，隐藏无黑框。

DIR="${SYSMON_DIR:-$HOME/.onlytab-sysmon}"
PLIST="$HOME/Library/LaunchAgents/com.onlytab.sysmon.plist"
PORT="${SYSMON_PORT:-9109}"
ENV_FILE="$DIR/agent.env"
BASE="${ONLYTAB_URL:-}"
REPO_BJS="https://cdn.jsdelivr.net/gh/Fromeverywhere/onlytab@main/agent"
REPO_GH="https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/agent"
NODE_VER="v20.18.1"

say() { printf '%s\n' "$*"; }

need_base() {
  case "$PORT" in ''|*[!0-9]*) PORT=9109 ;; esac
  [ "$PORT" -ge 1 ] 2>/dev/null && [ "$PORT" -le 65535 ] 2>/dev/null || PORT=9109
}

download() {
  _u="$1"; _o="$2"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL --connect-timeout 15 --max-time 180 -o "$_o" "$_u" >/dev/null 2>&1 && return 0
  fi
  if command -v wget >/dev/null 2>&1; then
    wget -q -T 20 -O "$_o" "$_u" >/dev/null 2>&1 && return 0
  fi
  return 1
}

fetch_one() {
  _f="$1"; _dest="$2"; _tmp="$_dest.tmp"; _ok=0
  if [ -n "$BASE" ] && download "${BASE%/}/$_f" "$_tmp"; then _ok=1; fi
  if [ "$_ok" = 0 ] && download "$REPO_BJS/$_f" "$_tmp"; then _ok=1; fi
  if [ "$_ok" = 0 ] && download "$REPO_GH/$_f" "$_tmp"; then _ok=1; fi
  if [ "$_ok" = 0 ]; then say "下载失败：$_f"; rm -f "$_tmp"; return 1; fi
  mv -f "$_tmp" "$_dest"
  return 0
}

gen_token() {
  if command -v openssl >/dev/null 2>&1; then openssl rand -hex 16 2>/dev/null && return 0; fi
  if [ -r /dev/urandom ] && command -v od >/dev/null 2>&1; then
    head -c 16 /dev/urandom 2>/dev/null | od -An -tx1 | tr -d ' \n\r' && return 0
  fi
  printf '%s' "$(date +%s)$$$(uname -n)"
}
valid_token() { [ ${#1} -ge 4 ] && [ ${#1} -le 64 ] || return 1; case "$1" in *[!A-Za-z0-9._-]*) return 1;; esac; return 0; }
read_token() { [ -f "$ENV_FILE" ] || return 0; sed -n 's/^SYSMON_TOKEN=//p' "$ENV_FILE" | head -n1 | tr -d '\r\n'; }
write_token() { printf 'SYSMON_TOKEN=%s\n' "$1" > "$ENV_FILE"; chmod 600 "$ENV_FILE"; }

find_node() {
  _c=$(command -v node 2>/dev/null || true)
  if [ -n "$_c" ]; then
    _maj=$(node -v 2>/dev/null | sed 's/^v//' | cut -d. -f1)
    case "$_maj" in ''|*[!0-9]*) : ;; *) [ "$_maj" -ge 18 ] && { printf '%s' "$_c"; return 0; } ;; esac
  fi
  [ -f "$DIR/node-path.txt" ] && { _p=$(cat "$DIR/node-path.txt"); [ -x "$_p" ] && { printf '%s' "$_p"; return 0; }; }
  return 1
}

ensure_node() {
  if _n=$(find_node); then say "检测到 Node.js $(node -v 2>/dev/null || "$_n" -v)：$_n"; printf '%s' "$_n"; return 0; fi
  _arch=$(uname -m)
  case "$_arch" in x86_64|amd64) _arch=x64 ;; arm64|aarch64) _arch=arm64 ;; *) say "不支持的架构 $_arch"; return 1 ;; esac
  _name="node-${NODE_VER}-darwin-${_arch}"
  say "未找到 Node.js 18+，下载免安装版 Node.js（约 30MB）..."
  _ok=0
  for _m in ${NODE_MIRROR:-} "https://cdn.npmmirror.com/binaries/node/$NODE_VER" "https://nodejs.org/dist/$NODE_VER"; do
    [ -n "$_m" ] || continue
    if download "$_m/$_name.tar.gz" "$DIR/$_name.tar.gz"; then _ok=1; break; fi
  done
  [ "$_ok" = 1 ] || { say 'Node.js 下载失败'; return 1; }
  tar -xzf "$DIR/$_name.tar.gz" -C "$DIR" >/dev/null 2>&1 || { say 'Node.js 解压失败'; return 1; }
  _n="$DIR/$_name/bin/node"
  [ -x "$_n" ] || { say '解压后未找到 node'; return 1; }
  printf '%s' "$_n" > "$DIR/node-path.txt"
  say "Node.js 就绪：$("$_n" -v)"
  printf '%s' "$_n"
  return 0
}

wait_health() {
  _i=0
  while [ "$_i" -lt 20 ]; do
    _code=$(curl -s -m 2 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/health" 2>/dev/null || true)
    [ "$_code" = 200 ] && return 0
    _i=$((_i+1)); sleep 0.5
  done
  return 1
}

write_plist() {
  _node="$1"
  _tok=$(read_token)
  cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.onlytab.sysmon</string>
  <key>ProgramArguments</key>
  <array>
    <string>$_node</string>
    <string>$DIR/sysmon-agent.js</string>
    <string>--port</string>
    <string>$PORT</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict><key>SYSMON_TOKEN</key><string>$_tok</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$DIR/agent.log</string>
  <key>StandardErrorPath</key><string>$DIR/agent.err.log</string>
</dict></plist>
EOF
}

load_plist() {
  mkdir -p "$HOME/Library/LaunchAgents"
  launchctl unload "$PLIST" >/dev/null 2>&1 || true
  launchctl load -w "$PLIST" >/dev/null 2>&1 || launchctl bootstrap gui/$(id -u) "$PLIST" >/dev/null 2>&1 || true
}

lan_ip() {
  _ip=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)
  [ -n "$_ip" ] || _ip=127.0.0.1
  printf '%s' "$_ip"
}

do_install() {
  mkdir -p "$DIR"
  need_base
  _node=$(ensure_node) || return 1
  fetch_one sysmon-agent.js "$DIR/sysmon-agent.js" || return 1
  fetch_one sysmon-core.js "$DIR/sysmon-core.js" || return 1
  _tok="${SYSMON_TOKEN:-$(read_token)}"
  [ -n "$_tok" ] || _tok=$(gen_token)
  valid_token "$_tok" || { say 'Token 格式不合法'; return 1; }
  write_token "$_tok"
  write_plist "$_node"
  load_plist
  if wait_health; then _h=通过; else _h=未通过; fi
  _m=未通过
  _code=$(curl -s -m 6 -o /tmp/ot-metrics-$$.json -w '%{http_code}' -H "X-Sysmon-Token: $_tok" "http://127.0.0.1:$PORT/metrics" 2>/dev/null || true)
  [ "$_code" = 200 ] && _m=通过
  rm -f /tmp/ot-metrics-$$.json
  fetch_one sysmon-install-mac.sh "$DIR/sysmon-install-mac.sh" >/dev/null 2>&1 || true
  say ''
  say '==================== 安装完成 · 完整信息（Token 仅本次显示） ===================='
  say "Agent 地址（填进 OnlyTab 组件）：http://$(lan_ip):$PORT"
  say "访问密钥 Token：$_tok"
  say "本机目录：$DIR（配置：$ENV_FILE）"
  say "本地健康检查：$_h    带 Token 取数：$_m"
  say "OnlyTab 里怎么接：编辑「系统监控」组件 -> 数据来源选「OnlyTab Agent」-> 填上面的地址与 Token"
  say "以后管理：sh $DIR/sysmon-install-mac.sh status|restart|reset-token|uninstall"
  say '重装同一条命令即可（会保留已有 Token）。'
  say '================================================================================'
}

do_status() {
  _tok=$(read_token)
  wait_health && _h=通过 || _h=未通过
  _code=$(curl -s -m 6 -o /dev/null -w '%{http_code}' -H "X-Sysmon-Token: $_tok" "http://127.0.0.1:$PORT/metrics" 2>/dev/null || true)
  say "Agent 目录：$DIR"
  say "健康检查：$_h    带 Token 取数：$([ "$_code" = 200 ] && echo 通过 || echo 未通过)"
  [ -f "$PLIST" ] && say "开机自启：已安装 com.onlytab.sysmon" || say '开机自启：未安装'
  [ -n "$_tok" ] && say 'Token 状态：已启用' || say 'Token 状态：未启用'
}

do_restart() {
  launchctl unload "$PLIST" >/dev/null 2>&1 || true
  launchctl load -w "$PLIST" >/dev/null 2>&1 || launchctl bootstrap gui/$(id -u) "$PLIST" >/dev/null 2>&1 || true
  wait_health && say '已重启 Agent，健康检查：通过' || say '已重启 Agent，健康检查：未通过'
}

do_reset_token() {
  _new=$(gen_token); valid_token "$_new" || { say '生成失败'; return 1; }
  write_token "$_new"; do_restart
  say ''
  say '==================== Token 重置成功（仅本次显示） ===================='
  say "新的访问密钥 Token：$_new"
  say "Agent 地址：http://$(lan_ip):$PORT"
  say '请到 OnlyTab 系统监控组件里同步修改 Token。'
  say '===================================================================='
}

do_uninstall() {
  launchctl unload "$PLIST" >/dev/null 2>&1 || launchctl bootout gui/$(id -u) "$PLIST" >/dev/null 2>&1 || true
  pkill -f "$DIR/sysmon-agent.js" 2>/dev/null || true
  rm -f "$PLIST"
  rm -rf "$DIR"
  say '已卸载（launchd 任务、Agent 进程、安装目录均已删除）。'
}

ACT="${OT_ACTION:-${1:-install}}"
case "$ACT" in
  status) do_status ;;
  restart) do_restart ;;
  reset-token) do_reset_token ;;
  uninstall) do_uninstall ;;
  *) do_install ;;
esac
