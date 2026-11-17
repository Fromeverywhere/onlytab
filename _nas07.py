# -*- coding: utf-8 -*-
"""v0.7 部署到绿联 NAS：tar 流式上传 + 本地构建 + 重建容器（19321）"""
import io, os, re, sys, time, tarfile, sqlite3, json
import paramiko

ROOT = os.path.dirname(os.path.abspath(__file__))
CRED = r'C:\Users\Pain-FnNas\Desktop\rule.txt'
DIR = '/volume3/docker/build/onlytab'
VERSION = '0.7'

def creds():
    s = io.open(CRED, encoding='utf-8', errors='ignore').read()
    seg = s[s.find('二、绿联'):s.find('三、飞牛')]
    def g(pat):
        m = re.search(pat + r'\s*[:：]\s*([^\n，,]+)', seg)
        return m.group(1).strip() if m else ''
    hp = g(r'1\.\s*绿联ssh')
    host, _, port = hp.partition(':')
    return host, int(port or 22), g(r'2\.\s*账号'), g(r'3\.\s*密码')

def make_tar():
    buf = io.BytesIO()
    skip_dirs = {'.git', 'data', 'node_modules', '.workbuddy'}
    skip_files = {'_t07.js', '_u07.js', '_nas07.py', '_bt.py'}
    with tarfile.open(fileobj=buf, mode='w:gz') as tf:
        for base, dirs, files in os.walk(ROOT):
            dirs[:] = [d for d in dirs if d not in skip_dirs and not d.startswith('data_backup')]
            for f in files:
                if f in skip_files or f.endswith('.log') or f.endswith('.tar.gz'):
                    continue
                p = os.path.join(base, f)
                tf.add(p, os.path.relpath(p, ROOT))
    buf.seek(0)
    return buf

def run(cli, cmd, label='', timeout=600, quiet=False):
    if label:
        print('\n=== %s ===' % label)
    si, so, se = cli.exec_command(cmd, timeout=timeout, get_pty=False)
    out = so.read().decode('utf-8', 'replace').strip()
    err = se.read().decode('utf-8', 'replace').strip()
    code = so.channel.recv_exit_status()
    if not quiet:
        if out:
            print(out[-3000:])
        if err and code != 0:
            print('[stderr]', err[-1500:])
    return code, out, err

def main():
    host, port, user, pwd = creds()
    print('连接 %s:%s ...' % (host, port))
    cli = paramiko.SSHClient()
    cli.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    cli.connect(host, port=port, username=user, password=pwd, timeout=25)
    print('已连接')

    code, out, _ = run(cli, 'cd %s && pwd && ls' % DIR, '目标目录')
    if code != 0:
        print('目录不存在，创建')
        run(cli, 'mkdir -p %s' % DIR)

    # 1) 备份数据
    ts = time.strftime('%Y%m%d_%H%M%S')
    run(cli, 'cd %s && if [ -d data ]; then cp -a data data_backup_v07_%s && echo backup=data_backup_v07_%s; else echo no-data; fi' % (DIR, ts, ts), '备份数据')

    # 2) 上传源码
    tar = make_tar()
    size = len(tar.getbuffer())
    print('\n=== 上传源码（%.1f MB）===' % (size / 1048576.0))
    si, so, se = cli.exec_command('mkdir -p %s && tar -xzf - -C %s && echo EXTRACT_OK' % (DIR, DIR), timeout=600)
    si.write(tar.getvalue())
    si.channel.shutdown_write()
    out = so.read().decode('utf-8', 'replace')
    err = se.read().decode('utf-8', 'replace')
    print(out.strip()[-500:], err.strip()[-500:])
    if 'EXTRACT_OK' not in out:
        print('解包失败'); return 1

    # 3) 构建镜像
    code, out, err = run(cli, 'cd %s && export HOME=/tmp && docker build -t onlytab:%s -t onlytab:latest . 2>&1 | tail -12' % (DIR, VERSION),
                         'docker build', timeout=1800)
    if "Successfully" not in out and "naming to" not in out:
        print('构建可能失败，继续尝试检查镜像'); 

    # 4) 重建容器
    run(cli, 'docker rm -f onlytab 2>/dev/null; true', '移除旧容器')
    code, out, err = run(cli,
        'export HOME=/tmp && docker run -d --name onlytab -p 19321:3000 --restart unless-stopped '
        '-v %s/data:/app/data onlytab:%s' % (DIR, VERSION), '启动容器')
    time.sleep(3)

    # 5) 自检
    run(cli, "docker ps --filter name=onlytab --format '{{.Image}} | {{.Status}} | {{.Ports}}'", '容器状态')
    run(cli, "curl -s -o /dev/null -w 'healthz=%{http_code} ' http://127.0.0.1:19321/healthz; "
             "curl -s -o /dev/null -w 'login=%{http_code} ' http://127.0.0.1:19321/login; "
             "curl -s -o /dev/null -w 'pageicons=%{http_code} ' http://127.0.0.1:19321/pageicons.js; "
             "curl -s -o /dev/null -w 'ghs=%{http_code}\\n' http://127.0.0.1:19321/icons/ghs.png", 'HTTP 自检')
    run(cli, "curl -s http://127.0.0.1:19321/api/config | python3 -c \"import sys,json;d=json.load(sys.stdin);ps=d.get('pages') or [];print('pages',len(ps));[print(' -',p['id'],p['name'],p.get('icon'),'tabs',len(p.get('tabs') or [])) for p in ps];print('flat',[k for k in ('tabs','widgets','groups','layout') if k in d]);print('users_public','users' in d);print('police',d['site'].get('police'))\"", '配置迁移检查')
    run(cli, "curl -s -o /dev/null -w 'order401=%{http_code} ' -X POST -d '{}' http://127.0.0.1:19321/api/order; "
             "curl -s -o /dev/null -w 'users401=%{http_code}\\n' http://127.0.0.1:19321/api/users", '鉴权检查')
    cli.close()
    print('\n完成')
    return 0

if __name__ == '__main__':
    sys.exit(main())
