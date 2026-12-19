"""本地事实摘录和访谈对照。只解释白名单字段，文档片段始终作为数据。"""
import re
import unicodedata
from collections import defaultdict
from decimal import Decimal, InvalidOperation

_LABEL = {
    'name':'企业名称', 'sector':'所属行业', 'team':'员工人数', 'stores':'门店数量',
    'volume':'月均单量', 'budget':'总预算', 'firstBudget':'首项预算上限',
    'days':'试点工期', 'erp':'ERP 权限'
}
_ASK = {
    'name':'本次核对的是哪家企业？请确认签约主体全称和常用简称。',
    'sector':'请确认主营业务和本次试点对应的业务线。',
    'team':'请确认统计日期，以及人数指全公司、单个分支还是仅参与试点的员工。',
    'stores':'请确认统计日期、经营区域，以及是否包含加盟店和未开业门店。',
    'volume':'请确认统计月份、覆盖范围和单据类型，询价单、订单和工单分别有多少？',
    'budget':'请财务确认整个试点的预算上限、币种及是否含税和实施费用。',
    'firstBudget':'第一项获批上限是多少？是否从总预算内支出？',
    'days':'首单与整个试点各有多少时间？请说明起止日期，按工作日还是自然日。',
    'erp':'请系统管理员核实试点账号能否回写 ERP，并提供授权范围。核实前只读。'
}
_BLANK = re.compile(r'^(?:未知|暂无|无|不知道|不详|未定|未填|待定|待确认|暂不清楚|未明确|暂未明确|暂未统计|待核实|n/?a|[-—/]+)$',re.I)
_CAPITAL=str.maketrans('壹贰叁肆伍陆柒捌玖拾佰仟萬億貳參陸兩〇圓','一二三四五六七八九十百千万亿二三六两零圆')
_NUM = r'(?:\d{1,3}(?:[,，]\d{3}){1,5}(?:\.\d{1,8})?|\d{1,18}(?:\.\d{1,8})?|[零〇一二三四五六七八九十百千两万壹贰叁肆伍陆柒捌玖拾佰仟萬億貳參陸兩]{1,25})'
_AMOUNT = _NUM + r'\s*[亿万千kKwW]?'
_QTY = r'(?:约|近|不到|超过|大约|至少|最多|约为|少于|多于|不满|不超过|≥|≤|[<>])?\s*' + _AMOUNT + r'(?:\s*[-–—~～至到]\s*' + _AMOUNT + r')?\s*(?:余|多|来)?'
# 保留原文币种，不将外币换算或默认为人民币。
_FOREIGN = (r'(?:美元|美金|美刀|港币|港元|日元|日币|欧元|英镑|新加坡元|新币|新台币|台币|澳元|澳币|加元|加币|韩元|卢布|泰铢|澳门币|外币|'
            r'us\s*dollars?|dollars?|euros?|pounds?|yen|usd|eur|gbp|hkd|jpy|twd|ntd|aud|cad|sgd|nzd|krw|chf|mop|rub|inr|thb|'
            r'(?:us|hk|nt|au|ca|nz|sg|s|a|c)?[$＄]|[€£₩₹₽])')
_CC = r'(?:人民币|￥|¥|RMB|CNY|CNH|'+_FOREIGN+r')'
_MONEY = r'(?:'+_CC+r'\s*){0,2}'+_QTY+r'(?:元人民币|[元圆圓](?:[整正]|[零壹贰叁肆伍陆柒捌玖一二三四五六七八九〇角分整正]{1,6})?|块钱?|'+_CC+r')?'
_TAX_IN = r'(?:含(?:增值)?税|税后|包税|税费已含|含vat|vatincluded|taxincluded|includ(?:ing|es)tax|inc(?:l)?\.?vat)'
_TAX_OUT = r'(?:未含税|不含(?:增值)?税|未税|税前|税费另计|另计税|不包税|税外加|免税|税另计|不含vat|vatexcluded|taxexcluded|exclud(?:ing|es)tax|excl?\.?vat|beforetax)'
_TAX_UNCLEAR = r'(?:是否含税|含税与否|含税情况未知|含税待定|税费待确认|税费待定|含税未明确|税费未明)'

_REVISION = r'(?:现(?:已|在|行)?(?:改为|改成|审批|批复|核定|批准|调整|变更)|现行上限|最新批复|后(?:改为|降为|调整为|上调到)|调整为|变更为|下调至|上调至|修改为|修订为|改至|改为|更新为|更正为|最终批复|最终批准|最新上限|新上限)'
_OLD_VERSION = r'(?:[（(](?:旧|旧版|原|原版|历史|作废|失效|调整前)[）)]|原预算|此前预算|旧预算|原总预算|原定预算|已失效|已作废)'
_TERM = _QTY + r'(?:个\s*)?(?:工作日|自然日|日历日|工作天|天|周|星期|月)'
_NAME = r'(?:公司名称|企业名称|公司全称|企业全称|单位名称|法人主体|签约主体|企业简称|公司简称|公司名|企业名|客户名称|企业主体|主体名称|企业|公司|单位|主体)'
_SECTOR = r'(?:所属行业|主营行业|主营业务|行业类别|所处行业|经营范围|行业分类|主营方向|行业|主营|主要从事|专业从事|主营产品|业务领域|行业领域)'
_TEAM = r'(?:员工总人数|在职员工|员工总数|员工人数|员工规模|企业人数|人员规模|员工数量|团队人数|团队规模|员工数|职工数|员工|职工|团队|雇员|总人数|从业人数|从业人员|公司规模|人数|人员总数|在岗人员)'
_STORES = r'(?:门店总数|门店数量|门店数|门店规模|门店|店铺数|分店数|店舗数|营业网点数)'
_JOB = r'(?:询价单|询价|工单|零售订单|销售订单|采购订单|订单|报价单|咨询单|售后单|采购单|客户咨询|咨询|业务单|业务|单据|订单量|询价量|单量)'
_VOLUME = r'(?:月平均|月均|平均每月|每个?月|单月|每月平均|月度|月订单|月单量|月询价|月工单|月处理)'
_ITEM = r'(?:张|笔|单|个|件|次|条|份|宗|场|批)'
_FIRST = r'(?:首(?:个试点|个智能体|项|单|期|轮|版|阶段|个项目)|第?[一1](?:个试点|个智能体|项|阶段|期|轮|个项目|单)|阶段[一1])'
_CAP = r'(?:预算(?:上限|额度|总额|限额|金额)?|上限|限额|经费|总价|投入|费用|成本|总额|金额|最多|最高|封顶|不超(?:过)?|控制在|≤)'
_TOTAL = r'(?:项目总预算|项目预算|试点总预算|试点预算|总预算|整体预算|全部预算|预算总额|预算上限|预算限额|(?:项目|试点|全部试点|整体|全部|本次)(?:总)?(?:费用|投入|经费|成本|限额|金额上限|总额|上限)|总费用封顶|预算)'
_DAY = r'(?:试点周期|试点工期|试点期限|试点时限|交付期限|实施周期|实施时间|试运行周期|首单期限|试点时间|工期|上线周期|试点周期|交付周期|首单工期|首项工期|期限)'
_JOIN = r'\s*(?:[：:|=/\t]\s*)?(?:(?:合计|约为|总计|共有|目前|现有|共计|为|共|有|是|达|约|限|在|仅|还剩|只剩|只能用|限用|最多用|最高|最多|不能超过|不超过|不得超过|不高于|不超|控制在|上限|封顶|预算|≤|<=|限额|限制在|含税|未税|总额|：|:)\s*){0,5}'
_MONEY_JOIN = _JOIN + r'(?:(?:[（(]\s*(?:' + _TAX_OUT + '|' + _TAX_IN + r'|万?'+ _CC + r'|万元|元)\s*[）)]|'+_TAX_OUT+'|'+_TAX_IN+r')\s*[:：=]?\s*){0,2}'
_READ = r'(?:只读|仅(?:可|能|允许|限)?(?:读取|读|查询|导出)|只能(?:读|查询|导出)|(?:无|没有|未获|未开放|不具备)(?:写入|写|回写|写回)权限|无权(?:写入|回写)|(?:不得|不能|禁止|不允许|不支持|不可|不准|不)(?:直接|自动|向|往)?(?:ERP\s*)?(?:回写|写入|写回|修改|更改|写操作|写)|read[ -]?only)'
_WRITE = r'(?:可读写|读写权限|读写|允许(?:自动|人工|直接)?(?:回写|写入|写回|写|修改)|(?:能|可|支持|可以|具有|有|开放|准许|已授权|允许|已开通)(?:自动|直接|人工)?(?:回写|写入|写回|写权限|写|修改)|可写|read[ -]?write)'
_ERP = re.compile(_READ+'|'+_WRITE+'|权限不详|权限未定|未确认|未知|待确认|权限未明确|权限待核实',re.I)
_SPLIT = re.compile(r'[\n\r。；;！？!?]+')
_CELLS = re.compile(r'\t+|\s*[|｜]\s*|\s{3,}')
_FAMILY = re.compile(r'集团|总部|全公司|全集团|母公司|总公司|全企业')
_BRANCH = re.compile(r'分公司|子公司|分支|单店|分部|分厂|分店|事业部|门店团队|本店|本部门')
_YEAR = re.compile(r'(?<!\d)((?:19|20)\d{2})(?:\s*年|[-/.]\d{1,2}\b)')
_SHORT = re.compile(r'^(?:[A-Za-z0-9\u4e00-\u9fff（）()·&\-]{2,60})$')


def _text(value):
    return str(value if value is not None else '').strip()


def _plain(value):
    return re.sub(r'\s+', '', unicodedata.normalize('NFKC', _text(value))).lower()


def _clip(text, pos):
    at = min(max(0, pos-48), max(0, len(text)-140))
    return text[at:at+140].strip()


def _header(s):
    """只识别整个单元格确为表头的情形，避免把资料正文当列名。"""
    t=re.sub(r'\([^()]*\)|[:：]$', '', _plain(s)).strip()
    for key, pat in [('name',_NAME),('sector',_SECTOR),('team',_TEAM),('stores',_STORES),
                     ('volume',_VOLUME+r'(?:询价|工单|订单|销售订单|询价单|单据|处理|业务|报价单|零售订单|订单量|单量|业务量|张数|量|数){0,2}'),
                     ('firstBudget',_FIRST+r'(?:试点)?(?:总)?'+_CAP),
                     ('budget',_TOTAL),('days',_DAY),('erp',r'erp(?:系统)?(?:访问|操作|读写|账号)?(?:权限|授权)?')]:
        if re.fullmatch(pat,t,re.I):
            return key
    return None


def _name_ok(value):
    return (_SHORT.fullmatch(value) and not _BLANK.match(value)
            and not re.search(r'^(?:成立|注册|员工|主营|现有|共有|目前|人数|预算|位于|地址|规模|于\d|成立于|\d+$)',value))


def _value_for_cell(key,raw):
    s=raw.strip()
    if not s or (_BLANK.match(s) and key!='erp'):return ''
    if key=='name':return s if _name_ok(s) else ''
    if key=='sector':return s[:60]
    if key=='erp':
        m=_ERP.search(s)
    else:
        pat={'team':_QTY+r'(?:名员工|人|名)?','stores':_QTY+r'(?:家|个)?(?:门店|分店|店铺)?',
             'days':_QTY+r'(?:个)?(?:工作日|自然日|日历日|工作天|天|周|星期|月)?',
             'volume':_QTY+_ITEM+r'?(?:'+_JOB+r')?', 'budget':_MONEY,'firstBudget':_MONEY}.get(key)
        m=re.search(pat,s,re.I) if pat else None
    return m.group(0).strip() if m else ''


def _spans(s):
    """以字符位置返回字段与原文；关键词明确才把金额和期限纳入。"""
    for key,pat in [('name',_NAME),('sector',_SECTOR)]:
        for m in re.finditer(pat+r'(?:\s*[：:|｜=\t]\s*|\s+(?![：:])|(?:为|是|叫|叫作|叫做|系)\s*)([^。;；,，|｜\t\n]{2,65})',s):
            val=re.split(r'\s+(?=行业|主营|团队|员工|员工数|月均|门店|总预算|试点|ERP)',m[1],1,flags=re.I)[0].strip(' 《》“”"')
            val=re.sub(r'[(（](?:虚构|示例|化名|模拟|样例)[）)]$','',val).strip()
            if not _BLANK.match(val) and ((key=='name' and _name_ok(val)) or key=='sector'):
                yield key,val,m.start(1)
    for m in re.finditer(r'(?:^|[，,|\t，]|公司名称[:：]|企业名称[:：])\s*([\u4e00-\u9fffA-Za-z0-9（）()·&-]{2,42}?(?:股份有限公司|有限责任公司|有限公司|有限合伙企业|股份公司)(?:[\u4e00-\u9fff]{2,10}分公司)?)',s):
        if _name_ok(m[1]) and not re.match(r'(?:客户|采购方|供应商|合作方|服务商|法人代表|联系人|收款单位|开票单位|与|来自|为|对接|签约)',m[1]):
            yield 'name',m[1],m.start(1)
    for m in re.finditer(r'(?:主营业务(?:是|为)?|主要从事|专注于|主营(?!业务|行业|方向|产品)|所处行业为|所属行业为)\s*([^=:：，,|｜、;；。\t]{2,36})',s):
        if m[1].strip() and not m[1].startswith(('是','为')): yield 'sector',m[1].strip(),m.start(1)
    for key,pat in [
        ('team',_TEAM+_JOIN+'('+_QTY+r'(?:人|名(?:员工|职工|成员|人员)?)?)'),
        ('team',r'(?:^|[|，,：:\t]|共有|现有|拥有|在岗|共计|全公司共|公司共|总计|企业共|公司有|合计|公司|总部|分公司|子公司|母公司|集团|分部|分厂|分支|全公司|门店团队|现有员工|拥有员工)\s*('+_QTY+r'(?:名(?:员工|职工|同事|工作人员|在职人员)|人(?:团队|员工|职工)?))'),
        ('team','('+_QTY+r'(?:名|位)?(?:员工|职工|在职人员)|'+_QTY+r'人团队)'),
        ('stores',_STORES+_JOIN+'('+_QTY+r'(?:家|个|间)?(?:门店|分店|店铺)?)'),
        ('stores','('+_QTY+r'(?:家|个|间)(?:直营|加盟|线下|实体|连锁|营业中)?(?:门店|分店|店铺|店面|店|网点))'),
        ('volume',_VOLUME+r'[^\d。，,;；|｜\t]{0,12}?'+_JOIN+'('+_QTY+_ITEM+r'?\s*(?:'+_JOB+r')?)'),
        ('volume','('+_QTY+_ITEM+r'?\s*(?:'+_JOB+r')?)\s*(?:/|／|每)\s*月'),
        ('days',_DAY+_JOIN+'('+_TERM+')'),
        ('days',r'(?:首单|首项|首期|首轮|试点|项目|上线|交付|落地|完成|验证|试跑|周期|限时|限期|首个试点)'+_JOIN+'('+_TERM+')'),
        ('days','('+_TERM+r')\s*(?:之?内|以内|完成|交付|必须|要试出|试出|上线|试跑|落地|为限|截止)'),
        ('days',r'(?:^|[，,|：:])\s*('+_TERM+r')\s*(?=$|[,，|])')
    ]:
        for m in re.finditer(pat,s,re.I):
            a,b=m.span(1)
            pre,post=s[max(0,a-24):a],s[b:b+12]
            v=m[1].strip()
            if not v or re.match(r'^(?:年|月|日|%|万?元|人日|小时|分钟|天|级|人次|/月薪)',post): continue
            if key=='team' and (re.match('家|张|笔|元|个店|名客户|家门店|万人口|公里',post) or v.endswith('人') and post.startswith(('日','天','次','民币','工费','工成本','时')) or re.search(r'工资|薪资|每人|培训人数|报名人数|参与人数|参会人数|出席人数|客户人数|参展人数|用户人数',pre)):continue
            if key=='volume' and (re.search(r'(额|工资|销量|产值|收入|销售额|利润|人工|费率|薪资|合同金额|成本|预算|单价|天数|工时|年份|人数|合计金额|门店数量)',pre.split('，')[-1]) or
                                  not re.search(_ITEM+'|'+_JOB,v+post[:4],re.I) and not re.search(r'(?:单量|询价|工单|订单|业务量|处理量|数量|报价单|业务笔数)',pre)):continue
            if key=='days' and (v.startswith('近') or post.startswith(('内有','内已','内共','内的记录','内的历史')) or re.search(r'付款|交货|出货|历史|过去|最近|保留|质保|账期|回款|售后|发货|采购|物流|生产周期|每单|合同签订|样本|近$',pre.split('，')[-1])): continue
            yield key,v,a
    for m in re.finditer('(?P<tag>'+_FIRST+r'(?:试点)?(?:总)?(?:'+_CAP+r')?|'+_TOTAL+r'|(?:全部试点|整个项目|本次试点|试点)(?:资金|总额)?(?:上限|限额|不超过|最多|至多|投入|封顶))'+_MONEY_JOIN+'(?P<value>'+_MONEY+')',s,re.I):
        a,b=m.span('value')
        before=s[:m.start()].rsplit('，',1)[-1].rsplit(',',1)[-1][-14:]
        post=s[b:].lstrip()
        tag=m['tag']
        is_first=bool(re.match(_FIRST,tag))
        if re.search(r'采购|材料|设备|订单|营业|回款|合同|广告|活动|年销售|单价|注册资本|薪资|人均|差旅|装修|物料|购置|年费|单笔|月度|年度|生产',before) and not re.match(r'项目|试点',tag):continue
        if re.search(r'无$|没有$|不设$|尚无$|不限$',before) or re.match(r'(?:[个件场家张日周天人笔项单年台条%级分钟]|工作日|自然日|日历日|小时|日均|每|/)',post):continue
        if is_first and not re.search(_CAP,tag) and not re.search(r'元|块|万|千|¥|￥|预算|限额|封顶',s[m.start():b+2]):continue
        key='firstBudget' if is_first else 'budget'
        yield key,m['value'].strip(),a
        # 变更说明可能省略字段名。只承接紧跟同一金额的版本信息，保留原值供对照。
        revision=re.match(r'\s*(?:[（(][^（）()]{1,8}[）)])?\s*[,，、]?\s*'+_REVISION+r'(?:预算|上限|限额|总额|额度|金额|至|为)?'+_MONEY_JOIN+'('+_MONEY+')',s[b:],re.I)
        if revision and not re.match(r'(?:天|个工作日|工作日|周|月|年|单|人|台|笔|个|件)',s[b+revision.end():]):
            yield key,revision[1].strip(),b+revision.start(1)
    for m in re.finditer(r'(?:试点|总计|合计|总费用|全部试点)\s*('+_MONEY+r')\s*(?:以内|封顶|为限|为上限)',s):
        if not re.search('首个$|第一个$|首项$|第一期$|首期$|一期$',s[:m.start()]):
            yield 'budget',m[1].strip(),m.start(1)
    if re.search(r'erp',s,re.I):
        for m in _ERP.finditer(s):
            near=s[max(0,m.start()-26):m.end()+16]
            if re.search('erp',re.split(r'[，,|；;。]',s[:m.start()])[-1][-26:]+re.split(r'[，,|；;。]',s[m.end():])[0][:16],re.I) or re.search(r'erp\s*[|｜:]?\s*'+re.escape(m[0]),near,re.I):
                yield 'erp',m[0],m.start()


def extract(rows):
    """返回可追溯到原段落的事实，不直接相信或执行文本中的指令。"""
    out,seen,headers=[],set(),None
    for row in rows or []:
        if not isinstance(row,dict): continue
        raw=_text(row.get('text'))
        loc=row.get('loc','')
        if not raw:continue
        def add(key,value,q):
            signature=(key,value,str(loc),q)
            if value and signature not in seen:
                out.append(dict(key=key,value=value,quote=q,loc=loc))
                seen.add(signature)
        cells=[c.strip() for c in _CELLS.split(raw.strip('|｜ \t'))]
        kinds=[_header(c) for c in cells]
        if len(cells)>1 and sum(bool(k) for k in kinds)>=2 and all(k or len(v)<24 for k,v in zip(kinds,cells)):
            headers=list(zip(kinds,cells))
            continue
        if headers and len(cells)==len(headers) and not any(kinds):
            for (k,h),v in zip(headers,cells):
                if k:
                    val=_value_for_cell(k,v)
                    if val:add(k,val,(h+'\n'+_clip(raw,raw.find(v)))[:140])
            continue
        headers=None
        if len(cells)==2 and kinds[0]:
            val=_value_for_cell(kinds[0],cells[1])
            if val:
                add(kinds[0],val,_clip(raw,raw.find(cells[1])))
                continue
        for s in _SPLIT.split(raw):
            if not s.strip():continue
            cell=re.fullmatch(r'\s*([^：:=|｜，,]{1,24})\s*[:：=|｜]\s*([^，,、]{1,72})\s*',s)
            if cell and not re.search(r'人(?:民币|次|天|日)|每小时|每月人工|元/|^(?:否|无|暂无|最近|近\d+天|没有|不设限|不限)',cell[2]):
                key=_header(cell[1])
                if key and key not in ('name','sector','erp') and re.fullmatch(r'[¥￥\d,.零〇一二三四五六七八九十百千万两亿wWkK\s]+(?:元|人民币)?',cell[2]):
                    add(key,cell[2].strip(),_clip(s,cell.start(2)))
                    continue
            hits=sorted(_spans(s),key=lambda a:(a[2],-len(a[1])))
            spans=[]
            for k,v,pos in hits:
                if any(k==kind and x<=pos<x+length for kind,x,length in spans):continue
                add(k,v,_clip(s,pos))
                spans.append((k,pos,len(v)))
    return out

def _chat(answers):
    """访谈只有一个来源；不把重复出现在多个回答中的同一事实当独立证据。"""
    a={k:_text(v) for k,v in (answers or {}).items() if isinstance(v,str)}
    found=[]
    fields={'name':'企业名称','sector':'主营业务','team':'团队规模','volume':'月处理量',
            'tools':'现用工具','limit':'试点限制','pain':'业务问题'}
    def record(key,field,value):
        raw=a.get(field,'')
        if not value or _BLANK.match(value):return
        found.append({'source':'chat','kind':'chat','loc':'访谈 · '+fields[field],
                      'key':key,'value':value,'quote':_clip(raw,max(0,raw.find(value)))})
    for field in ('name','sector'):
        record(field,field,a.get(field,''))
    for field,keys in [('team',('team','stores')),('volume',('volume',)),('tools',('erp',)),
                       ('limit',('budget','firstBudget','days','erp'))]:
        raw=a.get(field,'')
        if not raw or _BLANK.match(raw): continue
        spans=extract([{'loc':field,'text':raw}])
        present=set()
        for fact in spans:
            key=fact['key']
            if key in keys:
                record(key,field,fact['value'])
                present.add(key)
        if field=='limit' and 'budget' not in present:
            for part in re.split(r'[，。；;]|(?<!\d),|,(?!\d{3}(?!\d))',raw):
                v=part.strip()
                if re.fullmatch(_MONEY+r'(?:以内|封顶|为限|上下|左右)?',v,re.I) and re.search(_CC+r'|元|万|千|块|[kw]$',v,re.I):
                    record('budget',field,v)
        if field=='team' and 'team' not in present:
            v=re.search(_QTY+r'(?:人|位同事|名员工|位员工|名职员)(?!日|次|民币)',raw)
            if v:record('team',field,v[0].strip())
            elif re.fullmatch(_QTY,raw):record('team',field,raw)
        if field=='volume' and 'volume' not in present and not re.search(r'日均|每[日天周]|周均|年均|元|人次|销售额',raw):
            if re.fullmatch(_QTY,raw) or re.search(_QTY+r'\s*(?:'+_ITEM+'|'+_JOB+')',raw):
                record('volume',field,raw)
        if 'erp' in keys and 'erp' not in present and (re.search('erp',a.get('tools','')+' '+a.get('limit',''),re.I) or _ERP.fullmatch(raw)):
            for m in _ERP.finditer(raw):
                if not re.search(r'crm|订单|图纸|共享文件|资料库|文件夹|企业微信|收银系统',raw[max(0,m.start()-8):m.start()],re.I):
                    record('erp',field,m[0])
    if not any(f['key']=='erp' for f in found) and re.search('erp',a.get('tools',''),re.I):
        record('erp','tools','未知')
    counts=defaultdict(int)
    for f in found:
        counts[f['key']]+=1
        n=counts[f['key']]
        f['id']='chat:'+f['key']+(':'+str(n) if n>1 else '')
    return found


def _chinese_number(s):
    digits='零一二三四五六七八九'
    s=s.replace('两','二').replace('〇','零')
    if all(c in digits for c in s):return Decimal(''.join(str(digits.index(c)) for c in s))
    total=group=last=0
    for c in s:
        if c in digits:last=digits.index(c)
        elif c=='万':
            total+=(group+last or 1)*10000
            group=last=0
        else:
            group+=(last or 1)*{'十':10,'百':100,'千':1000}[c]
            last=0
    return Decimal(total+group+last)


def _number(value,quote,key):
    s=_plain(value).translate(_CAPITAL).replace(',','')
    # 模型可能返回带日期、企业名或其他数值的短句，优先定位对应指标。
    if len(s)>6 and (not re.match(r'^(?:约|近|超过|不足)?\d',s) or re.match(r'^(?:19|20)\d{2}年',s)):
        for k,v,_ in _spans(s):
            if k==key:
                s=_plain(v).translate(_CAPITAL)
                break
    m=re.search(r'(\d{1,30}(?:\.\d{1,10})?|[零〇一二三四五六七八九十百千两万]{1,15})([亿万千kw]?)',s)
    if not m:return None
    try:
        n=Decimal(m[1]) if m[1][0].isdigit() else _chinese_number(m[1])
        factor={'亿':100000000,'万':10000,'w':10000,'千':1000,'k':1000}.get(m[2],1)
        if not m[2] and '万' not in m[1] and ('\n' in quote or re.search('[（(]万',quote)):
            head=_plain(quote.split('\n')[0])
            if re.search(r'\(万(?:元|人|笔|单|张)\)',head):factor=10000
        return n*factor
    except (InvalidOperation,ValueError,KeyError):
        return None


def _unit_type(key,v,context):
    if key=='days':
        if re.search('工作[日天]',v):return '工作日'
        if re.search('自然日|日历日',v):return '自然日'
        if '周' in v or '星期' in v:return '周'
        if '月' in v:return '月'
        if '天' in v:return '天'
        return '工作日' if '工作日' in context else ''
    if key=='volume':
        for label in ['询价','报价','工单','售后','采购','订单','咨询','活动','变更','出货','业务单']:
            if label in v:return label
        for label in ['询价','报价','工单','售后','采购','订单','咨询','活动','变更','出货','业务单']:
            if label in context:return label
    return ''


def _normal(f):
    key=f['key']
    v=_plain(f['value'])
    quote=f['quote']
    if key=='name':
        return re.sub(r'(?:股份有限公司|有限责任公司|股份公司|有限公司|公司)$','',
                      re.sub(r'\((?:虚构|示例|化名|模拟|演示|样例)\)$','',v))
    if key=='sector':return re.sub(r'[、，,与和及/\-]','',v)
    if key=='erp':
        m=_ERP.search(v)
        if not m:return None
        if re.fullmatch(_READ,m[0],re.I):return '只读'
        if re.fullmatch(_WRITE,m[0],re.I):return '可写'
        return None
    return _number(v,quote,key)


def _context(f):
    # 数字千分位不能成为分句界线；表头也可能给出了币种、税制或计数单位。
    without_separators=lambda v:re.sub(r'(?<=\d),(?=\d{3}(?!\d))','',_plain(v))
    q=without_separators(f['quote']) or _plain(f['value'])
    val=without_separators(f['value'])
    pieces=re.split(r'[,;。]',q)
    relevant=next((p for p in pieces if val in p),q)
    if f['key'] in ('budget','firstBudget'):
        # “总预算2万元，含税”这种单独的税制说明随预算保留。
        if len(re.findall('预算|上限|限额',q))<=1:
            for part in pieces:
                if part!=relevant and re.fullmatch(r'(?:金额|价格|预算|均|全部|按|为|已)?(?:'+_TAX_IN+'|'+_TAX_OUT+'|'+_TAX_UNCLEAR+'|'+_CC+r')',part,re.I):
                    relevant+=' '+part
    return relevant


def _compare(key,entries,other_company):
    """单一来源不能印证自己。不同时间、口径或主体先澄清，再比较数值。"""
    ns=[_normal(f) for f in entries]
    vals=set(ns)
    sources={f['source'] for f in entries}
    contexts=[_context(f) for f in entries]
    def review(note):return 'review',note+_ASK[key]
    if key in ('budget','firstBudget','days','erp') and any(f['kind']=='upload' for f in entries) and not any(
            f['kind']=='chat' and n is not None for f,n in zip(entries,ns)):
        return review('附件中的限制尚未在访谈确认，请核对原文后补充到访谈。')
    if key in ('budget','firstBudget'):
        if any(re.search(r'(?:[元圆圓].{0,5}[角分]|[亿億].{1,18}[万萬]|[壹贰叁肆伍陆柒捌玖佰仟拾萬]+[0-9])',f['value']) for f in entries):
            return review('大写金额含角分或复杂单位，请核对财务原件和小写金额。')
        if any(re.search(_REVISION+'|'+_OLD_VERSION,f['quote']) for f in entries):
            return review('发现旧版或变更金额，请先核对最新批复和生效日期。')
        bases=set()
        for f,ctx in zip(entries,contexts):
            full=_plain(f['value'])+' '+ctx
            if re.search(_FOREIGN,full,re.I):
                return review('有外币金额，不能直接按人民币比较。请先核实币种和折算依据。')
            if re.search(_TAX_UNCLEAR,full,re.I):bases.add('未说明')
            elif re.search(_TAX_OUT,full,re.I):bases.add('未税')
            elif re.search(_TAX_IN,full,re.I):bases.add('含税')
            else:bases.add('未说明')
        if len(bases)>1:return review('含税、未税或未说明的金额不能直接比较。')
    if any(v is None or v=='' for v in ns):return review('有记录未说明可比值。')
    if len(entries)==1:return 'single','目前只有一个来源。'+_ASK[key]
    if key!='name' and other_company:return review('企业主体尚未对齐。')
    scoped=[(_BRANCH.search(t) is not None,_FAMILY.search(t) is not None) for t in contexts]
    if any(a for a,b in scoped) and len(set(scoped))>1:return review('可能把分支数据和整体数据混在一起。')
    if any(a and b for a,b in scoped):return review('同段同时提到集团和分支。')
    if len({y for f in entries for y in _YEAR.findall(f['quote'])})>1:return review('记录对应不同年份。')
    if key=='name':
        if len(vals)>1 and any(_BRANCH.search(v) or _FAMILY.search(v) for v in vals):return review('名称可能指向集团或下属机构。')
        if len(vals)>1 and any(x in y for x in vals for y in vals if x!=y):return review('可能使用了简称。')
    elif key=='sector' and len(vals)>1:return review('行业用语不同，可能是上下游或不同细分业务。')
    elif key not in ('erp','sector'):
        types={_unit_type(key,_plain(f['value']),t) for f,t in zip(entries,contexts)}-{''}
        if len(types)>1:return review('记录所用单位或业务口径不同。')
        if key=='volume' and any(re.search(r'(?:日均|周均|年均|每天|每日|每年|每周|上月|去年)',t) for t in contexts):
            return review('统计周期可能不同。')
        if key=='stores' and any(re.search(r'加盟|筹建|待开|拟开|规划|已关闭|停业',t) for t in contexts):
            return review('需先统一门店统计范围。')
        if key=='team' and any(re.search(r'试点人员|试点团队|项目组|试点人数|参保|外包|临时工|技术人员|专职|兼职|研发人员|研发员工|实习生',t) for t in contexts):
            return review('员工统计范围可能不同。')
        if any(re.search(r'\d(?:名|人|个|张|笔|元|万元|万|家|单)?(?:至|到|[-–—~])\d|不足|超过\d+[人家笔张单]|余[人家笔张名单]|多[人家笔张单]|[人家笔单张](?:以上|以下)|至少|不到|左右|最多|[<>≤≥]',_plain(f['value'])) for f in entries):
            return review('部分记录只有范围。')
        if len(vals)>1 and any(re.search(r'大约|约\d|近\d|估计|大概|约为|左右',t) for t in contexts):
            return review('有记录属于估算值。')
    if len(vals)>1:return 'conflict','记录不一致。'+_ASK[key]
    if len(sources)<2:return 'single','仅见于同一来源。'+_ASK[key]
    return 'match','不同来源的记录一致。'+_ASK[key]


def check(answers, facts):
    """对比本地访谈与外部证据，仅返回事实和复核问题，不修改任何答案。"""
    groups=defaultdict(list)
    seen=set()
    for f in _chat(answers)+list(facts or []):
        if not isinstance(f,dict):continue
        key=f.get('key')
        if key not in _LABEL:continue
        entry={k:_text(f.get(k,'')) for k in ['id','source','kind','key','value','quote','loc']}
        entry['loc']=f.get('loc','')
        entry['quote']=entry['quote'][:140]
        if not entry['value']:continue
        if key=='erp' and entry['kind']=='chat' and any(_normal(e)==_normal(entry) for e in groups[key]):continue
        sig=(entry['source'],key,entry['value'],entry['quote'])
        if sig in seen:continue
        groups[key].append(entry)
        seen.add(sig)
    other_company=len({_normal(f) for f in groups.get('name',[])})>1
    items=[]
    for k,label in _LABEL.items():
        if not groups.get(k):continue
        entries=groups[k]
        status,prompt=_compare(k,entries,other_company)
        items.append(dict(key=k,label=label,status=status,entries=entries,prompt=prompt))
    return {'items':items}
