"""寻策本地项目库。每次请求独立连接，修订检查与快照写入共用一个事务。"""
import json
import os
import re
import sqlite3
import stat
import sys
import uuid
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

_MAX_BYTES = 4 * 1024 * 1024
_CONFLICT = '项目已在其他窗口更新，请重新打开项目后再保存。'
_BAD = '项目请求格式不正确，请刷新页面后重试。'
_SCHEMA = (
    """CREATE TABLE IF NOT EXISTS projects(
        id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, company TEXT NOT NULL,
        sector TEXT NOT NULL, stage TEXT NOT NULL, updated TEXT NOT NULL,
        rev INTEGER NOT NULL CHECK(rev>0), archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
        state TEXT NOT NULL)""",
    """CREATE TABLE IF NOT EXISTS versions(
        id TEXT PRIMARY KEY NOT NULL, project_id TEXT NOT NULL REFERENCES projects(id),
        label TEXT NOT NULL, created TEXT NOT NULL, key TEXT NOT NULL, state TEXT NOT NULL)""",
    'CREATE INDEX IF NOT EXISTS project_versions ON versions(project_id)',
    'CREATE TABLE IF NOT EXISTS settings(name TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)'
)
_META = """SELECT p.id,p.title,p.company,p.sector,p.stage,p.updated,p.rev,p.archived,
        (SELECT count(*) FROM versions v WHERE v.project_id=p.id) AS count FROM projects p"""
_RAW_FIELDS = {'base64','filebase64','filedata','filebytes','filecontent','originalfile',
               'rawfile','rawbytes','originalbytes','dataurl','fileblob','rawattachment'}


class _InputError(ValueError):
    pass


def _path():
    local = os.environ.get('XUNCE_DATA_DIR')
    if local:
        folder = Path(local).expanduser()
    elif sys.platform == 'darwin':
        folder = Path.home() / 'Library' / 'Application Support' / 'Xunce'
    elif os.name == 'nt':
        folder = Path(os.environ.get('LOCALAPPDATA') or Path.home() / 'AppData' / 'Local') / 'Xunce'
    else:
        folder = Path(os.environ.get('XDG_DATA_HOME') or Path.home() / '.local' / 'share') / 'xunce'
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    path = folder / 'projects.sqlite3'
    if folder.is_symlink() or path.is_symlink():
        raise _InputError('项目库位置不可用，请检查本机数据目录。')
    # Opening and closing an existing file with a separate fd may release a
    # concurrent SQLite connection's POSIX locks. Only open for exclusive creation.
    try:
        fd = os.open(path, os.O_RDWR | os.O_CREAT | os.O_EXCL | getattr(os,'O_NOFOLLOW',0), 0o600)
    except FileExistsError:
        info = path.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
            raise _InputError('项目库位置不可用，请检查本机数据目录。')
    else:
        os.close(fd)
    return path


def _id(value):
    if not isinstance(value, str) or not re.fullmatch(
            r'[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}', value):
        raise _InputError('项目或版本编号无效，请从项目列表重新打开。')
    return value.lower()


def _text(value, size, required=False):
    if not isinstance(value, str) or len(value)>size or re.search(r'[\0-\x1f\x7f]', value):
        raise _InputError('项目名称、版本标签或其他信息格式不正确。')
    value = value.strip()
    if required and not value:
        raise _InputError('请填写项目名称、版本标签和版本标识。')
    return value


def _check_json(v, depth=0):
    if depth>80:
        raise _InputError('项目数据层级过多，请精简后保存。')
    if isinstance(v, dict):
        for k, child in v.items():
            if not isinstance(k,str):
                raise _InputError(_BAD)
            if re.sub('[ _-]','',k.lower()) in _RAW_FIELDS and child:
                raise _InputError('仅能保存附件解析摘要，请移除原文件数据。')
            _check_json(child,depth+1)
    elif isinstance(v, list):
        for child in v:
            _check_json(child,depth+1)
    elif isinstance(v,str):
        if re.search(r'^\s*data:[^,\n]*;base64,',v,re.I) or v.lstrip().startswith(('JVBERi0','UEsDBBQ')):
            raise _InputError('仅能保存附件解析摘要，请移除原文件数据。')
    elif v is not None and type(v) not in (int,float,bool):
        raise _InputError(_BAD)


def _state(obj):
    if not isinstance(obj,dict):
        raise _InputError('请提供有效的项目数据。')
    _check_json(obj)
    data = json.dumps(obj,ensure_ascii=False,allow_nan=False,separators=(',',':'))
    if len(data.encode('utf-8')) > _MAX_BYTES:
        raise _InputError('项目内容超过 4 MB，请精简附件摘要或拆分项目后再保存。')
    return data


def _meta(row):
    if not row:
        raise _InputError('项目不存在，请刷新项目列表。')
    info = dict(row)
    info['archived'] = bool(info['archived'])
    return info


def _prepare(d):
    if not isinstance(d,dict):
        raise _InputError(_BAD)
    action = d.get('action')
    if action not in ('list','active','get','save','archive','version','versions'):
        raise _InputError(_BAD)
    args = {'action':action}
    if action=='list':
        return args
    args['id'] = '' if action=='active' and d.get('id')=='' else _id(d.get('id'))
    if action=='version':
        args['versionId'] = _id(d.get('versionId'))
    if action in ('save','archive'):
        rev = d.get('rev')
        if type(rev) is not int or not 0<=rev<2**63-1:
            raise _InputError('缺少有效的项目修订号，请重新打开项目。')
        args['rev'] = rev
    if action=='archive':
        if type(d.get('archived')) is not bool:
            raise _InputError(_BAD)
        args['archived'] = d['archived']
    if action=='save':
        flag = d.get('activate',False)
        if type(flag) is not bool:
            raise _InputError(_BAD)
        args.update(activate=flag, state=_state(d.get('state')),
                    fields=(_text(d.get('title'),256,True),_text(d.get('company',''),256),
                            _text(d.get('sector',''),256),_text(d.get('stage',''),512)))
        snap = d.get('snapshot')
        if snap is not None:
            if not isinstance(snap,dict):
                raise _InputError(_BAD)
            args['snapshot'] = (_text(snap.get('label'),256,True),_text(snap.get('key'),2048,True))
    return args


def _apply(db, args):
    action, pid = args['action'], args.get('id')
    def set_active(value):
        db.execute("INSERT INTO settings(name,value) VALUES('active',?) ON CONFLICT(name) DO UPDATE SET value=excluded.value",(value,))
    def meta():
        return _meta(db.execute(_META+' WHERE p.id=?',(pid,)).fetchone())
    if action=='list':
        active = db.execute("SELECT p.id FROM projects p JOIN settings s ON s.value=p.id WHERE s.name='active' AND p.archived=0").fetchone()
        return {'projects':[_meta(row) for row in db.execute(_META+' ORDER BY p.updated DESC,p.rowid DESC')],
                'lastId':active[0] if active else ''}
    if action=='active':
        if pid and meta()['archived']:
            raise _InputError('请先恢复已归档的项目。')
        set_active(pid)
        return {'lastId':pid}
    if action=='get':
        return {'project':meta(),'state':json.loads(db.execute('SELECT state FROM projects WHERE id=?',(pid,)).fetchone()[0])}
    if action=='versions':
        meta()
        return {'versions':[dict(v) for v in db.execute('SELECT id,label,created,key FROM versions WHERE project_id=? ORDER BY rowid DESC',(pid,))]}
    if action=='version':
        row = db.execute('SELECT id,label,created,key,state FROM versions WHERE project_id=? AND id=?',(pid,args['versionId'])).fetchone()
        if not row:
            raise _InputError('当前项目中找不到该版本，请刷新版本列表。')
        obj = dict(row)
        return {'state':json.loads(obj.pop('state')),'version':obj}

    existing = db.execute('SELECT rev,archived FROM projects WHERE id=?',(pid,)).fetchone()
    if (existing['rev'] if existing else 0)!=args['rev']:
        raise _InputError(_CONFLICT)
    now = datetime.now(timezone.utc).isoformat(timespec='microseconds')
    if action=='archive':
        if not existing:
            raise _InputError('项目不存在，请刷新项目列表。')
        db.execute('UPDATE projects SET rev=rev+1,archived=?,updated=? WHERE id=?',(args['archived'],now,pid))
        if args['archived']:
            db.execute("UPDATE settings SET value='' WHERE name='active' AND value=?",(pid,))
        return {'project':meta()}

    if existing:
        if existing['archived']:
            raise _InputError('请先恢复已归档的项目，再进行编辑。')
        db.execute('UPDATE projects SET rev=rev+1,title=?,company=?,sector=?,stage=?,updated=?,state=? WHERE id=?',
                   (*args['fields'],now,args['state'],pid))
    else:
        db.execute('INSERT INTO projects(id,title,company,sector,stage,rev,updated,state) VALUES(?,?,?,?,?,1,?,?)',
                   (pid,*args['fields'],now,args['state']))
    if args['activate']:
        set_active(pid)
    result = {}
    if 'snapshot' in args:
        label,key = args['snapshot']
        recent = db.execute('SELECT id,key FROM versions WHERE project_id=? ORDER BY rowid DESC LIMIT 1',(pid,)).fetchone()
        if recent and recent['key']==key:
            vid = recent['id']
        else:
            vid = str(uuid.uuid4())
            db.execute('INSERT INTO versions(id,project_id,label,created,key,state) VALUES(?,?,?,?,?,?)',
                       (vid,pid,label,now,key,args['state']))
        result['snapshotId'] = vid
    result['project'] = meta()
    return result


def handle(d) -> dict:
    """Return JSON-ready data or a safe Chinese error. Never log project data or exception details."""
    try:
        args = _prepare(d)
        with closing(sqlite3.connect(_path(),timeout=5,isolation_level=None)) as db:
            db.row_factory = sqlite3.Row
            db.execute('PRAGMA foreign_keys=ON')
            db.execute('PRAGMA trusted_schema=OFF')
            db.execute('PRAGMA temp_store=MEMORY')
            init = db.execute('PRAGMA user_version').fetchone()[0]==0
            writing = args['action'] in ('save','active','archive')
            # Acquire the write lock *before* reading rev; each request sees a consistent view.
            with db:
                db.execute('BEGIN IMMEDIATE' if init or writing else 'BEGIN')
                if init and db.execute('PRAGMA user_version').fetchone()[0]==0:
                    for sql in _SCHEMA:
                        db.execute(sql)
                    db.execute('PRAGMA user_version=1')
                result = _apply(db,args)
            return result
    except _InputError as exc:
        raise ValueError(str(exc)) from None
    except (ValueError,TypeError,OverflowError,RecursionError):
        raise ValueError(_BAD) from None
    except (OSError,sqlite3.Error,RuntimeError):
        raise ValueError('本机项目库暂时不可用，请检查目录权限与可用空间后重试。') from None
