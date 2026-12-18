<#
OnlyTab Sysmon Agent - Windows 一键安装 / 管理脚本（无需管理员权限）

== 一条命令安装 ==
  irm https://cdn.jsdelivr.net/gh/Fromeverywhere/onlytab@main/agent/sysmon-install.ps1 | iex
备用源（jsdelivr 不通时）：
  irm https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/agent/sysmon-install.ps1 | iex

== 管理（脚本会自动保存一份到安装目录）==
  powershell -ExecutionPolicy Bypass -File "$env:LOCALAPPDATA\OnlyTabSysmon\sysmon-install.ps1" -Action status
  ... -Action restart       重启 Agent
  ... -Action reset-token   重置访问密钥（新密钥只显示一次）
  ... -Action uninstall     卸载（删除计划任务 / 进程 / 目录）

== 免交互定制（环境变量）==
  OT_ACTION=install|status|restart|reset-token|uninstall
  ONLYTAB_URL=https://你的-OnlyTab-地址   仅用于在结尾打印提示，不写入 agent
  SYSMON_PORT=9109       SYSMON_TOKEN=自定义密钥
  SYSMON_DIR=安装目录     NODE_MIRROR=Node 下载镜像前缀（可选）

说明：Agent 监听 0.0.0.0:9109，由 OnlyTab 服务端反向代理读取；本机开机自启用「任务计划程序」，
以隐藏窗口运行，不弹黑框。访问密钥随机生成并写到 agent.env（仅当前用户可读）。
#>
param(
  [string]$Action = '',
  [string]$Base = '',
  [string]$Port = '',
  [string]$Token = '',
  [string]$Dir = '',
  [string]$NodeMirror = ''
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

function Say { param([string]$m) Write-Host $m }

function Get-EnvFirst {
  param([string]$v, [string]$envName, [string]$def)
  if (-not [string]::IsNullOrWhiteSpace($v)) { return $v }
  $e = [System.Environment]::GetEnvironmentVariable($envName)
  if (-not [string]::IsNullOrWhiteSpace($e)) { return $e }
  return $def
}

function Test-TokenValue { param([string]$t) return ($t -match '^[A-Za-z0-9._-]{4,64}$') }

function New-RandomToken {
  $b = New-Object byte[] 16
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($b)
  return (-join ($b | ForEach-Object { $_.ToString('x2') }))
}

function Read-TokenFromFile {
  param([string]$envFile)
  if (-not (Test-Path -LiteralPath $envFile)) { return '' }
  foreach ($line in (Get-Content -LiteralPath $envFile)) {
    if ($line -like 'SYSMON_TOKEN=*') { return $line.Substring('SYSMON_TOKEN='.Length).Trim() }
  }
  return ''
}

function Write-TokenToFile {
  param([string]$envFile, [string]$t)
  Set-Content -LiteralPath $envFile -Value ('SYSMON_TOKEN=' + $t) -Encoding UTF8
  try {
    $acl = Get-Acl -LiteralPath $envFile
    $rule = New-Object System.Security.AccessControl.FileSystemAccessRule([System.Security.Principal.WindowsIdentity]::GetCurrent().Name, 'FullControl', 'Allow')
    $acl.SetAccessRule($rule)
    Set-Acl -LiteralPath $envFile -AclObject $acl
  } catch {}
}

function Try-Download {
  param([string]$Url, [string]$Out)
  try {
    Invoke-WebRequest -Uri $Url -OutFile $Out -TimeoutSec 180 -UseBasicParsing -ErrorAction Stop
    return ((Test-Path -LiteralPath $Out) -and ((Get-Item -LiteralPath $Out).Length -gt 0))
  } catch { return $false }
}

function Try-DownloadText {
  param([string[]]$Urls, [string]$Out)
  foreach ($u in $Urls) {
    try {
      $txt = (Invoke-WebRequest -Uri $u -TimeoutSec 60 -UseBasicParsing -ErrorAction Stop).Content
      Set-Content -LiteralPath $Out -Value $txt -Encoding UTF8
      return $true
    } catch {}
  }
  return $false
}

function Get-RepoBases {
  return @(
    'https://cdn.jsdelivr.net/gh/Fromeverywhere/onlytab@main/agent',
    'https://raw.githubusercontent.com/Fromeverywhere/onlytab/main/agent'
  )
}

function Get-AgentUrls {
  param([string]$file, [string]$onlytabBase, [string[]]$repoBases)
  $urls = @()
  if (-not [string]::IsNullOrWhiteSpace($onlytabBase)) { $urls += ($onlytabBase.TrimEnd('/') + '/' + $file) }
  foreach ($b in $repoBases) { $urls += ($b + '/' + $file) }
  return $urls
}

function Find-ExistingNode {
  param([string]$dir)
  $c = Get-Command node -ErrorAction SilentlyContinue
  if ($c) {
    try {
      $v = (& $c.Source -v) -replace '^v', ''
      $maj = [int]($v.Split('.')[0])
      if ($maj -ge 18) { return $c.Source }
    } catch {}
  }
  $np = Join-Path $dir 'node-path.txt'
  if (Test-Path -LiteralPath $np) {
    $p = (Get-Content -LiteralPath $np -Raw).Trim()
    if ((Test-Path -LiteralPath $p) -and ($p -like '*node.exe')) { return $p }
  }
  return ''
}

function Ensure-Node {
  param([string]$dir, [string]$nodeMirror)
  $n = Find-ExistingNode -dir $dir
  if ($n) { Say ("检测到 Node.js " + (& $n -v) + "：" + $n); return $n }
  $version = 'v20.18.1'
  $arch = if ($env:PROCESSOR_ARCHITECTURE -match 'ARM64') { 'arm64' } else { 'x64' }
  $name = 'node-' + $version + '-win-' + $arch
  $zip = Join-Path $dir ($name + '.zip')
  $mirrors = @()
  if (-not [string]::IsNullOrWhiteSpace($nodeMirror)) { $mirrors += $nodeMirror.TrimEnd('/') + '/' + $version }
  $mirrors += ('https://cdn.npmmirror.com/binaries/node/' + $version)
  $mirrors += ('https://npmmirror.com/mirrors/node/' + $version)
  $mirrors += ('https://nodejs.org/dist/' + $version)
  Say '未找到 Node.js 18+，开始下载免安装版 Node.js（约 30MB）...'
  $ok = $false
  foreach ($m in $mirrors) {
    $u = $m + '/' + $name + '.zip'
    Say ('  下载 ' + $u)
    if (Try-Download -Url $u -Out $zip) {
      if ((Get-Item -LiteralPath $zip).Length -gt 1000000) { $ok = $true; break }
    }
  }
  if (-not $ok) { throw 'Node.js 下载失败，请检查网络或手动安装 Node.js 18+ 后重试。' }
  Say '  解压 Node.js ...'
  Expand-Archive -LiteralPath $zip -DestinationPath $dir -Force
  $exe = Join-Path $dir ($name + '\node.exe')
  if (-not (Test-Path -LiteralPath $exe)) { throw '解压后未找到 node.exe，请手动安装 Node.js 18+。' }
  Set-Content -LiteralPath (Join-Path $dir 'node-path.txt') -Value $exe -Encoding UTF8
  Say ('Node.js 就绪：' + (& $exe -v))
  return $exe
}

function Get-AgentFiles {
  param([string]$dir, [string]$onlytabBase, [string[]]$repoBases)
  foreach ($f in @('sysmon-agent.js', 'sysmon-core.js')) {
    $dest = Join-Path $dir $f
    $tmp = Join-Path $dir ('.' + $f + '.tmp')
    $urls = Get-AgentUrls -file $f -onlytabBase $onlytabBase -repoBases $repoBases
    $ok = $false
    foreach ($u in $urls) { if (Try-Download -Url $u -Out $tmp) { $ok = $true; break } }
    if (-not $ok) { throw ('下载失败：' + $f + '（已尝试 ' + ($urls -join ', ') + '）') }
    Move-Item -LiteralPath $tmp -Destination $dest -Force
  }
}

function Write-Launcher {
  param([string]$dir, [string]$node, [string]$agent, [string]$port)
  $vbs = Join-Path $dir 'hidden.vbs'
  $envFile = (Join-Path $dir 'agent.env')
  $cmdLine = 'cmd = """' + $node + '"" ""' + $agent + '"" --port ' + $port + '"""'
  $lines = @(
    'Dim sh, fso, ts, tok, line',
    'Set sh = CreateObject("WScript.Shell")',
    'tok = ""',
    'Set fso = CreateObject("Scripting.FileSystemObject")',
    ('If fso.FileExists("' + $envFile + '") Then'),
    ('  Set ts = fso.OpenTextFile("' + $envFile + '", 1)'),
    '  Do While Not ts.AtEndOfStream',
    '    line = ts.ReadLine',
    '    If Left(line, 13) = "SYSMON_TOKEN=" Then tok = Mid(line, 14)',
    '  Loop',
    '  ts.Close',
    'End If',
    'If Len(tok) > 0 Then sh.Environment("PROCESS")("SYSMON_TOKEN") = tok',
    $cmdLine,
    'sh.Run cmd, 0, False'
  )
  Set-Content -LiteralPath $vbs -Value $lines -Encoding ASCII
  return $vbs
}

function Stop-AgentProcesses {
  param([string]$agent)
  $procs = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like ('*' + $agent + '*') }
  foreach ($p in $procs) { try { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue } catch {} }
}

function Start-AgentProcess {
  param([string]$vbs)
  Start-Process -FilePath 'wscript.exe' -ArgumentList ('"' + $vbs + '"') -WindowStyle Hidden
}

function Ensure-Autostart {
  param([string]$vbs)
  # A: Task Scheduler (ONLOGON, no admin)
  $tr = 'wscript.exe "' + $vbs + '"'
  $taskOk = $false
  try {
    & schtasks /Create /TN 'OnlyTabSysmon' /TR $tr /SC ONLOGON /F 2>&1 | Out-Null
    $taskOk = ($LASTEXITCODE -eq 0)
  } catch { $taskOk = $false }
  if ($taskOk) { Say 'AUTO: task scheduler OnlyTabSysmon'; return 'task' }
  # B: fallback to Startup folder vbs shortcut
  try {
    $startup = [Environment]::GetFolderPath('Startup')
    if ($startup -and (Test-Path -LiteralPath $startup)) {
      $lnk = Join-Path $startup 'OnlyTabSysmon.vbs'
      @('Set ws = CreateObject("WScript.Shell")', 'ws.Run """' + $vbs + '""", 0, False') | Set-Content -LiteralPath $lnk -Encoding ASCII
      Say ('AUTO: startup folder ' + $lnk)
      return 'startup'
    }
  } catch {}
  Say 'AUTO: failed (does not affect this run)'
  return 'none'
}

function Wait-Health {
  param([int]$port)
  for ($i = 0; $i -lt 20; $i++) {
    try {
      $r = Invoke-RestMethod -Uri ('http://127.0.0.1:' + $port + '/health') -TimeoutSec 2 -UseBasicParsing
      if ($r.ok) { return $true }
    } catch {}
    Start-Sleep -Milliseconds 500
  }
  return $false
}

function Get-LanIp {
  try {
    $ip = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
      Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.IPAddress -notlike '0.*' } |
      Select-Object -First 1
    if ($ip) { return $ip.IPAddress }
  } catch {}
  return '127.0.0.1'
}

function Show-Summary {
  param([string]$dir, [string]$port, [string]$token, [string]$onlytabBase, [int]$healthOk, [int]$metricsOk)
  $ip = Get-LanIp
  Say ''
  Say '==================== 安装完成 · 完整信息（Token 仅本次显示） ===================='
  Say ('Agent 地址（填进 OnlyTab 组件）：http://' + $ip + ':' + $port)
  if ($token) { Say ('访问密钥 Token：' + $token) } else { Say '访问密钥：未启用（仅限可信内网）' }
  Say ('本机目录：' + $dir)
  Say ('本地健康检查：' + $(if ($healthOk -eq 1) { '通过' } else { '未通过' }) + '    带 Token 取数：' + $(if ($metricsOk -eq 1) { '通过' } else { '未通过' }))
  if (-not [string]::IsNullOrWhiteSpace($onlytabBase)) { Say ('OnlyTab 站点：' + $onlytabBase) }
  Say 'OnlyTab 里怎么接：编辑「系统监控」组件 -> 数据来源选「OnlyTab Agent」-> 填上面的地址与 Token'
  Say ''
  Say '以后管理（在本机执行）：'
  Say ('  powershell -ExecutionPolicy Bypass -File "' + (Join-Path $dir 'sysmon-install.ps1') + '" -Action status')
  Say '  -Action 还支持 restart / reset-token / uninstall'
  Say '重装同一条命令即可（会保留已有 Token）：'
  Say '  irm https://cdn.jsdelivr.net/gh/Fromeverywhere/onlytab@main/agent/sysmon-install.ps1 | iex'
  Say '================================================================================'
}

function Invoke-Install {
  param([string]$dir, [int]$port, [string]$token, [string]$onlytabBase, [string]$nodeMirror, [string[]]$repoBases)
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $envFile = Join-Path $dir 'agent.env'
  $node = Ensure-Node -dir $dir -nodeMirror $nodeMirror
  Get-AgentFiles -dir $dir -onlytabBase $onlytabBase -repoBases $repoBases
  $agent = Join-Path $dir 'sysmon-agent.js'
  foreach ($f in @('sysmon-agent.js', 'sysmon-core.js')) {
    $txt = Get-Content -LiteralPath (Join-Path $dir $f) -Raw
    if ($txt -notmatch 'require|module\.exports|collect') { throw ('文件内容不像 Agent 脚本：' + $f) }
  }
  if ([string]::IsNullOrWhiteSpace($token)) { $token = Read-TokenFromFile -envFile $envFile }
  if ([string]::IsNullOrWhiteSpace($token)) { $token = New-RandomToken }
  if (-not (Test-TokenValue $token)) { throw 'Token 格式不合法（需 4~64 位字母/数字/._-）。' }
  Write-TokenToFile -envFile $envFile -t $token
  $vbs = Write-Launcher -dir $dir -node $node -agent $agent -port ([string]$port)
  [void](Ensure-Autostart -vbs $vbs)
  Stop-AgentProcesses -agent $agent
  Start-AgentProcess -vbs $vbs
  $h = 0; $m = 0
  if (Wait-Health -port $port) { $h = 1 } else { Say '本地健康检查未通过，请检查端口是否被占用或查看 agent.log。' }
  try {
    $r = Invoke-RestMethod -Uri ('http://127.0.0.1:' + $port + '/metrics') -Headers @{ 'X-Sysmon-Token' = $token } -TimeoutSec 6 -UseBasicParsing
    if ($r.ok) { $m = 1 }
  } catch {}
  $saved = Join-Path $dir 'sysmon-install.ps1'
  [void](Try-DownloadText -Urls @($repoBases[0] + '/sysmon-install.ps1', $repoBases[1] + '/sysmon-install.ps1') -Out $saved)
  Show-Summary -dir $dir -port ([string]$port) -token $token -onlytabBase $onlytabBase -healthOk $h -metricsOk $m
}

function Invoke-Status {
  param([string]$dir, [int]$port)
  $agent = Join-Path $dir 'sysmon-agent.js'
  $tok = Read-TokenFromFile -envFile (Join-Path $dir 'agent.env')
  $h = Wait-Health -port $port
  $m = $false
  if ($h) {
    try { $r = Invoke-RestMethod -Uri ('http://127.0.0.1:' + $port + '/metrics') -Headers @{ 'X-Sysmon-Token' = $tok } -TimeoutSec 6 -UseBasicParsing; $m = [bool]$r.ok } catch {}
  }
  $task = & schtasks /Query /TN 'OnlyTabSysmon' 2>&1
  Say ('Agent 目录：' + $dir)
  Say ('健康检查：' + $(if ($h) { '通过' } else { '未通过' }) + '    带 Token 取数：' + $(if ($m) { '通过' } else { '未通过' }))
  Say ('开机自启计划任务：' + $(if ($LASTEXITCODE -eq 0) { '已创建 OnlyTabSysmon' } else { '未创建' }))
  Say ('Token 状态：' + $(if ($tok) { '已启用' } else { '未启用' }))
}

function Invoke-Restart {
  param([string]$dir, [int]$port)
  $agent = Join-Path $dir 'sysmon-agent.js'
  $vbs = Join-Path $dir 'hidden.vbs'
  if (-not (Test-Path -LiteralPath $vbs)) { throw '未找到安装文件，请先运行一次安装。' }
  Stop-AgentProcesses -agent $agent
  Start-Sleep -Milliseconds 600
  Start-AgentProcess -vbs $vbs
  Say ('已重启 Agent，健康检查：' + $(if (Wait-Health -port $port) { '通过' } else { '未通过' }))
}

function Invoke-ResetToken {
  param([string]$dir, [int]$port)
  $envFile = Join-Path $dir 'agent.env'
  $new = New-RandomToken
  Write-TokenToFile -envFile $envFile -t $new
  Invoke-Restart -dir $dir -port $port
  Say ''
  Say '==================== Token 重置成功（仅本次显示） ===================='
  Say ('新的访问密钥 Token：' + $new)
  Say ('Agent 地址：http://' + (Get-LanIp) + ':' + $port)
  Say '请到 OnlyTab 系统监控组件里同步修改 Token。'
  Say '===================================================================='
}

function Invoke-Uninstall {
  param([string]$dir)
  $agent = Join-Path $dir 'sysmon-agent.js'
  Stop-AgentProcesses -agent $agent
  try { & schtasks /Delete /TN 'OnlyTabSysmon' /F 2>&1 | Out-Null } catch {}
  try {
    $startup = [Environment]::GetFolderPath('Startup')
    $lnk = Join-Path $startup 'OnlyTabSysmon.vbs'
    if (Test-Path -LiteralPath $lnk) { Remove-Item -LiteralPath $lnk -Force }
  } catch {}
  if (Test-Path -LiteralPath $dir) { Remove-Item -LiteralPath $dir -Recurse -Force }
  Say '已卸载（计划任务、Agent 进程、安装目录均已删除）。'
}

function Main {
  $act = Get-EnvFirst -v $Action -envName 'OT_ACTION' -def 'install'
  $act = $act.ToLower()
  $base = Get-EnvFirst -v $Base -envName 'ONLYTAB_URL' -def ''
  $onlytabBase = $base.TrimEnd('/')
  $portRaw = Get-EnvFirst -v $Port -envName 'SYSMON_PORT' -def '9109'
  $port = 9109
  if (-not ([int]::TryParse($portRaw, [ref]$port))) { $port = 9109 }
  if ($port -lt 1 -or $port -gt 65535) { $port = 9109 }
  $tok = Get-EnvFirst -v $Token -envName 'SYSMON_TOKEN' -def ''
  if (($tok -ne '') -and (-not (Test-TokenValue $tok))) { throw 'Token 格式不合法（需 4~64 位字母/数字/._-）。' }
  $dir = Get-EnvFirst -v $Dir -envName 'SYSMON_DIR' -def (Join-Path $env:LOCALAPPDATA 'OnlyTabSysmon')
  $nodeMirror = Get-EnvFirst -v $NodeMirror -envName 'NODE_MIRROR' -def ''
  $repoBases = Get-RepoBases

  Say '===== OnlyTab 系统监控 Agent · Windows ====='
  switch ($act) {
    'status'      { Invoke-Status -dir $dir -port $port }
    'restart'     { Invoke-Restart -dir $dir -port $port }
    'reset-token' { Invoke-ResetToken -dir $dir -port $port }
    'uninstall'   { Invoke-Uninstall -dir $dir }
    default       { Invoke-Install -dir $dir -port $port -token $tok -onlytabBase $onlytabBase -nodeMirror $nodeMirror -repoBases $repoBases }
  }
}

try { Main } catch { Write-Host ('安装失败：' + $_.Exception.Message) -ForegroundColor Red }
