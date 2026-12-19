"""Source intake and local checks for Xunce. Only public snippets can reach the fact extractor."""
import base64,binascii,time,re,hashlib,json,unicodedata
from public_read import stamp,text,signature,grounded,public_cache,cache_lock,preview,search,EvidenceError
from uploads import read_client
import checks
fields={'name','team','volume','sector','erp','stores','days','budget','firstBudget'}
transcript=('name','sector','team','pain','flow','volume','tools','source','approval','limit')
def pack(items):
    results=[];seen=set();counts={}
    for row in items:
        k=row.get('key')
        v=text(row.get('value'),100);q=text(row.get('quote'),150);loc=text(row.get('loc'),100)
        if not v or k not in fields:continue
        sig=(k,v,loc)
        if sig in seen or counts.get(k,0)>=5:continue
        counts[k]=counts.get(k,0)+1;seen.add(sig)
        results.append({'key':k,'quote':q,'loc':loc,'value':v})
    return results
def form(rows):
    hints={}
    tags={'name':'公司名称|企业名称|企业简称|公司简称','team':'团队规模|员工总数|员工人数|员工数|人员规模','sector':'行业|所属行业|主营业务|业务领域','pain':'业务难题|业务卡点|难题|痛点|业务痛点|主要困难','volume':'月均单量|月均订单量|月均询价单|月均订单|业务量','tools':'已有工具|在用工具|现有系统|工具','source':'可用资料|数据来源|现有资料','approval':'复核岗位|复核人|审批人|人工复核','limit':'试点限制|实施限制|限制条件|试点边界'}
    for row in rows:
        s=row['text']
        for k,tag in tags.items():
            m=re.match(r'^(?:[-#* ]*)?(?:'+tag+r')\s*[:：=]\s*([^|\t\n]{1,200})$',s.strip())
            if m and k not in hints and m[1].strip():
                v=m[1].strip()
                if k=='team' and v.isdigit():v+='人'
                if k=='volume' and '月' not in v:v='月均'+v
                hints[k]=v
    return hints
def upload(d):
    name=d.get('filename')
    try:raw=base64.b64decode(d.get('data',''),validate=True)
    except (TypeError,ValueError,binascii.Error):raise EvidenceError('文件编码无效。')
    try:rows=read_client(name,raw)
    except ValueError as e:raise EvidenceError(str(e))
    combined=''.join(x['text'] for x in rows)
    key=signature(re.sub(r'\s+','',unicodedata.normalize('NFKC',combined)))
    facts=pack(checks.extract(rows))
    lock=bool(re.search(r'(?:禁止|严禁|不得|不能|不准|不许|不可|不外|不允许|不准许|请勿|不得将|不可以|不要).{0,18}(?:外发|上传|上云|传到外面|外传|第三方|外部|传出|外网|公网|出厂|传给|调用.{0,5}模型)|(?:资料|文件|信息|数据).{0,4}(?:不出|不许离开|不得离开|不外传|只留|不发给)|仅限内网|纯内网|只允许在内网|全程离线|(?:外部|在线|第三方|云端)(?:AI|模型|大模型).{0,4}(?:禁用|禁止|不可|不得|不许|不能)',combined,re.I))
    return dict(kind='upload',lock=lock,id='doc-'+key,label=text(name,90),time=stamp(),method='本机文件解析',facts=facts,hints=form(rows),size=len(rows),limited=len(combined)>=49900 or len(rows)>=500)
def local_public(token):
    with cache_lock:record=public_cache.get(token)
    if not record or time.monotonic()-record[0]>600:raise EvidenceError('预览已过期，请重新读取网页。')
    page=record[1]
    facts=pack(o for o in checks.extract(page['rows']) if o.get('key') in ('name','sector','team','stores','volume') and not re.search(r'研发员工|研发人员|技术人员|专利数量',o.get('quote','')))
    if not facts:raise EvidenceError('本地规则未找到能定位的事实。可换一页或用 DeepSeek 提取。')
    return {**{k:page[k] for k in ('id','label','kind','time','url')},'method':'网页本地提取','facts':facts}
def verify(d):
    a=d.get('answers',{})
    sources=d.get('sources',[])
    if type(a)!=dict or type(sources)!=list or len(sources)>6:raise EvidenceError('来源数量或访谈格式不正确。')
    a={k:text(a.get(k),240) for k in transcript if a.get(k)}
    facts=[];seen=set();urls=set()
    for src in sources:
        if type(src)!=dict or src.get('kind') not in ('public','upload') or not isinstance(src.get('facts'),list):raise EvidenceError('资料字段缺失。')
        sid=text(src.get('id'),60);url=text(src.get('url'),1500)
        if not sid or sid in seen or sid=='chat' or (url and url in urls):continue
        seen.add(sid)
        if url:urls.add(url)
        for i,row in enumerate(pack(src['facts'][:45])):
            facts.append({**row,'source':sid,'kind':src['kind'],'id':sid+':'+str(i)})
    borrowed=d.get('borrowed') or {}
    result=checks.check(a,facts)
    # A field filled from a document is a reference to that document, not a second witness.
    links={'name':'name','sector':'sector','team':'team','stores':'team','volume':'volume','budget':'limit','firstBudget':'limit','days':'limit','erp':'tools'}
    for row in result['items']:
        key=links.get(row['key'])
        data=borrowed.get(key) if isinstance(borrowed,dict) else None
        if not isinstance(data,dict) or data.get('value')!=a.get(key) or data.get('id') not in seen:continue
        if data.get('key') and row['key']!=data.get('key'):continue
        for e in row['entries']:
            if e['kind']=='chat':e['loc']='由同份资料预填'
        if row['status']=='match' and {e['source'] for e in row['entries'] if e['kind']!='chat'}=={data['id']}:
            row.update(status='single',prompt='回答来自同一份资料，仍需独立信息印证。')
    return result
def endpoint(path,d,call,limit):
    if not isinstance(d,dict):raise EvidenceError('请求格式有误。')
    if path=='/verify':return verify(d)
    if path=='/file':return upload(d)
    if path=='/search':
        limit()
        return search(d.get('query'))
    if path=='/page':
        limit()
        return preview(d.get('url',''))
    if path=='/extract':
        token=text(d.get('token'),60)
        if d.get('method')=='local':return local_public(token)
        if d.get('approved') is not True:raise EvidenceError('请先确认是可用于提取的公开页面。')
        return grounded(token,call)
    raise EvidenceError('请求类型无效。')

