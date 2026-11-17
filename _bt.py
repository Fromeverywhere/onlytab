# -*- coding: utf-8 -*-
"""宝塔 MCP 直连工具：python _bt.py "shell 命令" """
import json, io, os, ssl, sys, time, urllib.request

cfg = json.load(io.open(os.path.expanduser('~/.workbuddy/mcp.json'), encoding='utf-8'))['mcpServers']['baota']
URL = cfg['url']
HDR = dict(cfg.get('headers') or {})
CTX = ssl.create_default_context()
CTX.check_hostname = False
CTX.verify_mode = ssl.CERT_NONE


def rpc(payload, timeout=300):
    body = json.dumps(payload).encode()
    req = urllib.request.Request(URL, data=body, headers=dict(HDR, **{
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream'
    }))
    r = urllib.request.urlopen(req, timeout=timeout, context=CTX)
    raw = r.read().decode('utf-8', 'replace')
    if raw.lstrip().startswith('event:') or '\ndata:' in raw:
        for line in raw.splitlines():
            if line.startswith('data:'):
                return json.loads(line[5:].strip())
        return {}
    return json.loads(raw)


def call(name, args, timeout=300):
    d = rpc({'jsonrpc': '2.0', 'id': 1, 'method': 'tools/call', 'params': {'name': name, 'arguments': args}}, timeout)
    res = d.get('result') or {}
    text = ''
    for c in (res.get('content') or []):
        if c.get('type') == 'text':
            text += c.get('text', '')
    if res.get('isError'):
        raise RuntimeError(text[:1200])
    try:
        return json.loads(text)
    except Exception:
        return {'raw': text}


def bash(cmd, wait=600):
    j = call('Bash', {'command': cmd})
    data = j.get('data') or {}
    tid = data.get('task_id') or j.get('task_id')
    if not tid:
        return j
    start = time.time()
    while time.time() - start < wait:
        time.sleep(3)
        st = call('BashStatus', {'task_id': tid, 'wait': True, 'timeout': 60})
        sd = st.get('data') or {}
        if sd.get('status') in ('success', 'failed', 'error', 'done', 'finished') or sd.get('finished'):
            return st
        if st.get('ok') is False and not sd:
            return st
    return {'timeout': True, 'task_id': tid}


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'echo hi'
    out = bash(cmd)
    data = out.get('data') or out
    txt = data.get('stdout') or data.get('output') or ''
    print(txt if txt else json.dumps(out, ensure_ascii=False)[:4000])
