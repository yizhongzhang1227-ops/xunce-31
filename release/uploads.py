"""Offline client-document extraction. No uploads, user paths, disk copies, or macros."""
import csv
import io
import json
import os
import re
import struct
import subprocess
import sys
import zipfile
from datetime import datetime, timedelta
from xml.etree import ElementTree as ET

_MB = 1024 * 1024
_LIMIT = 8 * _MB
_TYPES = ('pdf', 'docx', 'xlsx', 'csv', 'txt', 'md')
_COMPLEX = '文件结构过于复杂，请拆分后重试'
_NO_TEXT = '未找到可提取的正文，请选择有文字的文件'
_FORMAT = '文件格式错误或已损坏，请另存为对应格式'


def read_client(filename: str, payload: bytes) -> list[dict]:
    """Return up to 500 visible text blocks, with 50,000 characters in total."""
    if not isinstance(filename, str) or len(filename) > 255 or re.search(r'[\\/:\x00-\x1f\x7f]', filename):
        raise ValueError('文件名无效，请只提供文件名')
    prefix, _, ext = filename.strip().rpartition('.')
    ext = ext.lower()
    if not prefix.strip(' .') or ext not in _TYPES:
        raise ValueError('仅支持 PDF、DOCX、XLSX、CSV、TXT、MD')
    if not isinstance(payload, bytes) or not payload:
        raise ValueError('空文件，无法读取')
    if len(payload) > _LIMIT:
        raise ValueError('单个文件不能超过 8 MB')
    # Isolate native PDF code and bound elapsed time. Only the format tag is passed
    # as an argument. File bytes and the extracted result travel through pipes.
    try:
        run = subprocess.run(
            [sys.executable, '-I', '-B', os.path.abspath(__file__), '--extract', ext],
            input=payload, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            check=False, timeout=10, env={k: os.environ[k] for k in
                ('PATH', 'LANG', 'LC_ALL', 'SystemRoot', 'SYSTEMROOT') if k in os.environ})
        if run.returncode or len(run.stdout) > 800000:
            raise ValueError(_COMPLEX)
        output = json.loads(run.stdout)
    except subprocess.TimeoutExpired:
        raise ValueError('读取超时，请拆分文件后再试') from None
    except (OSError, json.JSONDecodeError, UnicodeError):
        raise ValueError('无法读取此文件，请检查本机解析环境') from None
    if 'error' in output:
        raise ValueError(output['error'])
    return output['rows']


class _Full(Exception):
    pass


def _s(s):
    return ' '.join(str(s).replace('\u200b','').replace('\ufeff','').split())


class _Output:
    def __init__(self):
        self.items = []
        self.left = 50000

    def add(self, loc, text):
        text = _s(text)[:self.left]
        if text:
            self.items.append({'loc': loc, 'text': text})
            self.left -= len(text)
            if self.left <= 0 or len(self.items) >= 500:
                raise _Full()


_key = re.compile(
    r'公司|企业|单位|行业|部门|团队|人数|规模|人员|员工|岗位|成本|价格|负责人|经营|客户|问题|业务|'
    r'预算|投入|合同|收入|毛利|产量|现状|痛点|单量|周期|频次|名称|日期|编号|序号|时间|回答|字段|需求|工具|材料|角色|权限|样本|工序|'
    r'审批|授权|系统|资料|限制|数据|流程|数量|工期|岗位|名称|说明|金额|产品|备注|'
    r'^(?:field|value|key|name|client|company|organi[sz]ation|owner|industry|sector|'
    r'staff|team|size|business|employees?|headcount|budget|volume|orders?|stage|'
    r'quantity|qty|cost|price|id|number|date|deadline|tools?|workflow|approv(?:al|er)|'
    r'problem|pain|sales|amount|notes?|material|source|process|department|role|description|time|data)\b', re.I)


def _table(rows, out):
    """Rows carry original source locations. Detect headers vs vertical key/value lists."""
    head = None
    source = iter(rows)
    pending = None
    chars = 0
    while True:
        item = pending or next(source,None)
        if item is None:
            break
        pending = None
        loc, values = item
        chars += sum(len(c) for c in values)
        if chars > 16*_MB:
            raise ValueError(_COMPLEX)
        if len(values) > 256:
            raise ValueError(_COMPLEX)
        vals = [_s(c)[:50000] for c in values]
        nonblank = [v for v in vals if v]
        if not nonblank:
            continue
        if head is None and len(nonblank) >= 2:
            likely = sum(bool(_key.search(v)) for v in nonblank)
            number = re.compile(r'^[￥¥$€+\-]?\s*\d')
            pending = next(source,None)
            vkey = (len(nonblank) == 2 and _key.search(nonblank[0])
                    and nonblank[0].lower() not in ('field','key','字段','项目','指标','属性','问题'))
            nextfirst = next((_s(v) for v in pending[1] if _s(v)), '') if pending else ''
            pair = vkey and ((not pending and likely < 2)
                      or re.search(r'(?:有限公司|股份公司|公司|公司集团| Inc\.?| Ltd\.?)$',nonblank[1],re.I)
                      or (nextfirst and _key.search(nextfirst) and not re.search(r'公司$| Inc\.?$| Ltd\.?$',nextfirst,re.I)
                          and not any(t in nonblank[1] for t in ['预算','人数','行业','用量','日期','金额','时间'])))
            if not pending and not likely:
                pair = True
            if (not pair and all(len(v) <= 80 for v in nonblank)
                    and not any(number.match(v) for v in nonblank)
                    and not any('=' in v or '：' in v for v in nonblank)):
                head = vals
                if len(nonblank) == 2 and nonblank[0].lower() in ('field','key','字段','项目','指标','属性','问题') and nonblank[1].lower() in ('value','数值','值','内容','说明','回答'):
                    head = []
                continue
            head = []
        if head:
            parts = [((head[i] if i < len(head) and head[i] else '列'+str(i+1))+'='+v)
                     for i, v in enumerate(vals) if v]
            text = '；'.join(parts)
        elif len(nonblank) == 2:
            text = '='.join(nonblank)
        else:
            text = '；'.join(nonblank)
        out.add(loc,text)


def _decode(data):
    if data.startswith((b'PK\x03\x04', b'%PDF-', b'\x89PNG', b'\xd0\xcf\x11\xe0')):
        raise ValueError(_FORMAT)
    codecs = ('utf-16',) if data.startswith((b'\xff\xfe', b'\xfe\xff')) else ('utf-8-sig','gb18030')
    for enc in codecs:
        try:
            text = data.decode(enc)
        except UnicodeError:
            continue
        if not re.search(r'[\x00-\x08\x0b\x0e-\x1f\x7f]',text):
            return text
    raise ValueError('文字编码无法识别，请另存为 UTF-8 文件')


def _csv_rows(text):
    first = next((l for l in io.StringIO(text, newline='') if l.strip()), '')[:8192]
    sep = max([',','\t',';','|','，'],key=first.count)
    csv.field_size_limit(200000)
    source = io.StringIO(text,newline='')
    def lines():
        for line in source:
            if len(line) > 200000 or line.count(sep) > 2048:
                raise ValueError(_COMPLEX)
            yield line
    reader = csv.reader(lines(), delimiter=sep, strict=True, skipinitialspace=True)
    for row in reader:
        if reader.line_num > 50000:
            raise ValueError(_COMPLEX)
        yield '第 %d 行'%reader.line_num,row


def _plain(text, out, is_md):
    source=enumerate(io.StringIO(text,newline=''),1)
    saved=[]
    def flush():
        if len(saved)>1 and all(re.fullmatch(r':?-{2,}:?',s.strip()) for s in saved[1][1]):
            _table([saved[0]]+saved[2:],out)
        else:
            for loc,row in saved:
                out.add(loc,' | '.join(row))
        saved.clear()
    for i, line in source:
        if i>50000:
            raise ValueError(_COMPLEX)
        loc='第 %d 行'%i
        line=line.strip()
        if is_md and '|' in line and line.count('|') <= 256:
            saved.append((loc,line.strip('|').split('|')))
            if len(saved)>504:
                flush()
            continue
        if saved:
            flush()
        if line:
            out.add(loc,line)
    if saved:
        flush()


class _Office:
    def __init__(self,data):
        # Inspect the end of the central directory before constructing ZipInfo objects.
        end=data.rfind(b'PK\x05\x06',max(0,len(data)-65557))
        if end<0 or len(data)-end<22:
            raise ValueError(_FORMAT)
        count,size=struct.unpack_from('<HI',data,end+10)
        if count>2400 or size>640*1024:
            raise ValueError(_COMPLEX)
        self.z=zipfile.ZipFile(io.BytesIO(data))
        infos=self.z.infolist()
        if len(infos)>2400 or len(infos)!=len(set(i.filename for i in infos)):
            raise ValueError(_COMPLEX)
        if sum(i.file_size for i in infos)>48*_MB:
            raise ValueError(_COMPLEX)
        self.nodes=0
        self.used=0
        self.names=set(self.z.namelist())

    def xml(self,path):
        if path not in self.names:
            raise ValueError(_FORMAT)
        info=self.z.getinfo(path)
        if (info.file_size>12*_MB or info.file_size>max(1024*1024,info.compress_size*200)
            or info.compress_type not in (zipfile.ZIP_STORED,zipfile.ZIP_DEFLATED)
            or info.flag_bits&1):
            raise ValueError(_COMPLEX)
        self.used+=info.file_size
        if self.used>28*_MB:
            raise ValueError(_COMPLEX)
        xml=self.z.read(info)
        # Only parse self-contained UTF-8 parts. Never resolve external references.
        if b'\x00' in xml or b'<!DOCTYPE' in xml or b'<!ENTITY' in xml:
            raise ValueError('文档含不支持的 XML 声明，请重新另存')
        parser=ET.XMLPullParser(('start','end'))
        depth=0
        root=None
        for i in range(0,len(xml),16384):
            parser.feed(xml[i:i+16384])
            for event,tag in parser.read_events():
                if event=='start':
                    self.nodes+=1
                    depth+=1
                    if self.nodes>230000 or depth>80 or len(tag.attrib)>160:
                        raise ValueError(_COMPLEX)
                    if root is None:
                        root=tag
                    tag.tag=tag.tag.rsplit('}',1)[-1]
                else:
                    depth-=1
        parser.close()
        if root is None:
            raise ValueError(_FORMAT)
        return root


def _text(node):
    return ''.join((el.text or '') if el.tag=='t' else ' ' if el.tag in ('tab','br','cr') else '' for el in node.iter())


def _docx(book,out):
    body=book.xml('word/document.xml').find('body')
    if body is None:
        raise ValueError(_FORMAT)
    def parts(node):
        for elem in node:
            if elem.tag in ('p','tbl'):
                yield elem
            elif elem.tag in ('sdt','sdtContent','customXml','ins'):
                yield from parts(elem)
    pi=ti=0
    for block in parts(body):
        if block.tag=='p':
            pi+=1
            out.add('第 %d 段'%pi,_text(block))
            continue
        ti+=1
        def rows():
            for j,row in enumerate(block.findall('tr'),1):
                result=[]
                for cell in row.findall('tc'):
                    result.append(' '.join(_text(p) for p in cell.iter('p')))
                    span=cell.find('tcPr/gridSpan')
                    if span is not None:
                        size=next((v for k,v in span.attrib.items() if k.rsplit('}',1)[-1]=='val'),'1')
                        if size.isdigit() and len(size)<=3:
                            result.extend(['']*min(255,max(0,int(size)-1)))
                    if len(result)>256:raise ValueError(_COMPLEX)
                yield '表%d第 %d 行'%(ti,j),result
        _table(rows(),out)


def _xlsx(book,out):
    wb=book.xml('xl/workbook.xml')
    shared=[]
    if 'xl/sharedStrings.xml' in book.names:
        shared=[_text(i)[:50000] for i in book.xml('xl/sharedStrings.xml').findall('si')]
    rels={}
    if 'xl/_rels/workbook.xml.rels' in book.names:
        for rel in book.xml('xl/_rels/workbook.xml.rels'):
            if rel.get('TargetMode')!='External':
                target=rel.get('Target','')
                if re.fullmatch(r'(?:/?xl/)?worksheets/[A-Za-z0-9. _-]+\.xml',target):
                    rels[rel.get('Id')]='xl/worksheets/'+target.rsplit('/',1)[-1]
    formats=[]
    if 'xl/styles.xml' in book.names:
        styles=book.xml('xl/styles.xml')
        custom={}
        for f in styles.findall('numFmts/numFmt'):
            code=re.sub(r'"[^"]*"|\[[^\]]*\]', '', f.get('formatCode','')[:320].lower())
            if re.search(r'y+[^a-z]*m+[^a-z]*d+|d+[^a-z]*m+[^a-z]*y+',code):
                custom[f.get('numFmtId')]='14'
            elif '%' in code:
                custom[f.get('numFmtId')]='10'
        for xf in styles.findall('cellXfs/xf'):
            n=xf.get('numFmtId','0')
            formats.append(custom.get(n,n))
    props=wb.find('workbookPr')
    base=datetime(1904,1,1) if props is not None and props.get('date1904') in ('1','true') else datetime(1899,12,30)
    def val(cell):
        v=cell.findtext('v','')
        t=cell.get('t','n')
        if t=='s':
            return shared[int(v)] if v.isdigit() and len(v)<=8 and int(v)<len(shared) else ''
        if t=='inlineStr':
            return _text(cell)
        if t=='b':
            return 'TRUE' if v=='1' else 'FALSE'
        if t=='e':
            return ''
        style=cell.get('s','0')
        fmt=formats[int(style)] if style.isdigit() and len(style)<7 and int(style)<len(formats) else None
        if t=='n' and re.fullmatch(r'\d{1,7}(?:\.\d{1,20})?',v):
            if fmt in ('9','10'):
                return ('%.8f'%(float(v)*100)).rstrip('0').rstrip('.')+'%'
            if fmt in ('14','15','16','17','22') and 60<float(v)<2900000:
                return (base+timedelta(days=float(v))).strftime('%Y-%m-%d')
        return v
    def rows(sheet,name):
        for idx,row in enumerate(sheet.findall('sheetData/row'),1):
            if row.get('hidden') in ('1','true'):continue
            vals=[]
            for cell in row.findall('c'):
                match=re.fullmatch(r'([A-Z]{1,3})\d+',cell.get('r',''))
                col=0
                if match:
                    for ch in match[1]:
                        col=col*26+ord(ch)-64
                else:col=len(vals)+1
                if col>256:
                    if cell.find('v') is None and cell.find('is') is None:continue
                    raise ValueError(_COMPLEX)
                vals.extend(['']*(col-len(vals)))
                vals[col-1]=val(cell)
            number=row.get('r',str(idx))
            if not re.fullmatch(r'\d{1,8}',number):number=str(idx)
            yield name+' 第 '+number+' 行',vals
    sheets=wb.findall('sheets/sheet')
    if len(sheets)>48:raise ValueError(_COMPLEX)
    for i,node in enumerate(sheets,1):
        if node.get('state','visible')!='visible':continue
        rid=next((v for k,v in node.attrib.items() if k.rsplit('}',1)[-1]=='id'),None)
        path=rels.get(rid) if rels else 'xl/worksheets/sheet%d.xml'%i
        if not path:continue
        name=_s(node.get('name','表%d'%i))[:48]
        _table(rows(book.xml(path),name),out)


def _mac_pdf(data,out):
    import ctypes as ct
    # Direct, typed calls to the built-in PDFKit framework; no GUI or temporary file.
    ct.CDLL('/System/Library/Frameworks/Foundation.framework/Foundation')
    ct.CDLL('/System/Library/Frameworks/PDFKit.framework/PDFKit')
    runtime=ct.CDLL('/usr/lib/libobjc.dylib')
    ptr=ct.c_void_p
    size=ct.c_ulong
    def sym(fn,ret,*args):
        return ct.CFUNCTYPE(ret,*args)((fn,runtime))
    klass=sym('objc_getClass',ptr,ct.c_char_p)
    sel=sym('sel_registerName',ptr,ct.c_char_p)
    def send(obj,method,ret=ptr,*params):
        return sym('objc_msgSend',ret,ptr,ptr,*(p[0] for p in params))(obj,sel(method.encode('ascii')),*(p[1] for p in params))
    pool=send(send(klass(b'NSAutoreleasePool'),'alloc'),'init')
    try:
        payload=send(klass(b'NSData'),'dataWithBytes:length:',ptr,(ct.c_char_p,data),(size,len(data)))
        doc=send(send(klass(b'PDFDocument'),'alloc'),'initWithData:',ptr,(ptr,payload))
        if not doc:raise ValueError(_FORMAT)
        if send(doc,'isLocked',ct.c_bool):raise ValueError('PDF 已加密，请提供未加密的文件')
        for n in range(min(send(doc,'pageCount',size),250)):
            local=send(send(klass(b'NSAutoreleasePool'),'alloc'),'init')
            try:
                page=send(doc,'pageAtIndex:',ptr,(size,n))
                string=send(page,'string')
                if not string:continue
                if send(string,'length',size)>1000000:raise ValueError(_COMPLEX)
                value=send(string,'UTF8String',ct.c_char_p)
                if value:
                    out.add('第 %d 页'%(n+1),value.decode('utf-8','replace'))
            finally:
                send(local,'drain',None)
    finally:
        send(pool,'drain',None)


def _pdf(data,out):
    if b'%PDF-' not in data[:1024] or b'%%EOF' not in data[-65536:]:
        raise ValueError(_FORMAT)
    use_lib=True
    if sys.platform=='darwin':
        try:
            _mac_pdf(data,out)
            use_lib=not out.items
        except (OSError,AttributeError):
            pass
    if use_lib:
        try:
            from pypdf import PdfReader
        except ImportError:
            if sys.platform=='darwin':
                raise ValueError('PDF 无可提取正文，请先将扫描件转为文字') from None
            raise ValueError('此系统读取 PDF 需要 pypdf，也可先转为 TXT') from None
        reader=PdfReader(io.BytesIO(data),strict=False)
        if reader.is_encrypted:
            raise ValueError('PDF 已加密，请提供未加密的文件')
        for i,page in enumerate(reader.pages,1):
            if i>250:break
            out.add('第 %d 页'%i,page.extract_text() or '')
    if not out.items:
        raise ValueError('PDF 无可提取正文，请先将扫描件转为文字')


def _extract(ext,data):
    out=_Output()
    try:
        if ext in ('txt','md'):
            _plain(_decode(data),out,ext=='md')
        elif ext=='csv':
            _table(_csv_rows(_decode(data)),out)
        elif ext=='pdf':
            _pdf(data,out)
        elif ext in ('docx','xlsx'):
            doc=_Office(data)
            try:
                (_docx if ext=='docx' else _xlsx)(doc,out)
            finally:
                doc.z.close()
    except _Full:
        pass
    if not out.items:
        raise ValueError(_NO_TEXT)
    return out.items


def _worker():
    try:
        import resource
        for kind,n in [(resource.RLIMIT_CORE,0),(resource.RLIMIT_CPU,8)]:
            try:resource.setrlimit(kind,(n,n))
            except (OSError,ValueError):pass
        if sys.platform.startswith('linux'):
            try:resource.setrlimit(resource.RLIMIT_AS,(512*_MB,512*_MB))
            except (OSError,ValueError):pass
    except ImportError:
        pass
    try:
        data=sys.stdin.buffer.read(_LIMIT+1)
        if len(data)>_LIMIT:raise ValueError(_COMPLEX)
        result={'rows':_extract(sys.argv[2],data)}
    except ValueError as exc:
        msg=str(exc)
        # Do not pass through exception data from binary parsers.
        result={'error':msg if msg in (_COMPLEX,_FORMAT,_NO_TEXT) or msg.startswith(('文字编码无法识别','文档含不支持','PDF 无可提取','PDF 已加密','此系统读取 PDF')) else _FORMAT}
    except Exception:
        result={'error':_FORMAT}
    sys.stdout.buffer.write(json.dumps(result,ensure_ascii=False,separators=(',',':')).encode('utf-8'))


if __name__=='__main__' and len(sys.argv)==3 and sys.argv[1]=='--extract' and sys.argv[2] in _TYPES:
    _worker()
