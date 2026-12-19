// 只读解析访谈中的预算、期限和数据边界。非明确上限只给复核提示。
function parseLimits(text) {
  const messages = new Set(), money = [], firstMoney = [], periods = [];
  const hint = message => messages.add(message);
  const source = String(text ?? '').normalize('NFKC').toLowerCase()
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(/\s+/g, '').replace(/[萬億圓圆]/g, c => ({萬:'万',億:'亿',圓:'元',圆:'元'})[c])
    .replace(/[壹贰叁肆伍陆柒捌玖拾佰仟]/g, c => '一二三四五六七八九十百千'['壹贰叁肆伍陆柒捌玖拾佰仟'.indexOf(c)]);
  const zh = '零一二三四五六七八九';
  const parts = source.replace(/([0-9一二三四五六七八九十两]+)个半(星期|月|工作日|周|天)/g, (_, n, u) => (numeric(n)+0.5)+'个'+u).split(/[,。;!?！？，；]+/).filter(Boolean);
  function numeric(token) {
    if (token === '半') return 0.5;
    const s = token.replace(/[〇两俩一二三四五六七八九零]/g, c =>
      c === '〇' ? '0' : c === '两' || c === '俩' ? '2' : String(zh.indexOf(c)))
      .replace('点','.').replace(/w$/, '万').replace(/k$/, '千');
    let total = 0, group = 0, digits = '', lastUnit = 0;
    for (const c of s) {
      if (/[\d.]/.test(c)) { digits += c; continue; }
      const scale = {十:10,百:100,千:1000,万:10000,亿:100000000}[c];
      if (scale >= 10000) {
        total += (group + Number(digits) || 1) * scale;
        group = 0;
      } else group += (digits === '' ? 1 : Number(digits)) * scale;
      digits = '';
      lastUnit = scale;
    }
    // 口语“一万五”“八千五”，显式写零的“一万零五”仍为一万零五。
    const tail = lastUnit >= 100 && /^[1-9]$/.test(digits) ? lastUnit / 10 : 1;
    return Math.round((total + group + Number(digits) * tail) * 1e5) / 1e5;
  }
  const digits = /(?:[0-9两一二三四五六七八九零〇十百千万亿]+(?:[.点][0-9两一二三四五六七八九零〇]+[千万亿]?)?|半)(?:[kw](?![a-z]))?/g;
  const timeUnit = /^个?(工作日|工作天|自然日|日历日|日历天|自然天|天|日(?!均|常|处理|产)|星期|周(?!期)|礼拜|个月|月)/;
  const noCap = /(?:没有?|无|不设|不限制?|无需)(?:明确|固定|具体|硬性|总)?(?:的)?预算(?:限制|上线|上限|封顶)|(?:总)?预算(?:暂时|暂)?(?:没(?:有)?|无|不设|不限|待定|未定)(?:上限|限制)?/;
  const effort = /(?:单价|人工费?|人力成本|工资|薪资|薪酬|月薪|时薪|收费标准|日薪|每小时|每人日|每人每天|人均|年费|月费|运维费|维护费|订阅费|每月|每年|每人|每单|每笔|客单价|每次|每件|每台|日均|月均|年均|营业额|销售额|年销|流水|利润|营收|收入|产值|成交额|毛利|货值|回款|年产|成本合计|现有成本|节约|节省|收益|订单金额|合同金额|注册资本|注册资金|报价单价)/g;
  // 首项额度和全部投入单独计算。只看本金额附近的范围词，防止吞掉相邻的总预算。
  const firstScope=/(?:首(?:个|项|单|期|轮|批|版|阶段|笔|个试点)|第?[一1](?:个试点|项|阶段|期|轮|个智能体|个项目|笔|单)|阶段[一1])/;
  function firstAmount(before,after) {
    const prefix=before.slice(-24).split(/[、。;()]/).pop();
    const tag=firstScope.exec(prefix);
    if(tag){
      const rest=prefix.slice(tag.index+tag[0].length);
      if(!/(?:全部试点|整体预算|全部预算|项目总预算|三项合计|所有试点|工作日|天内|一共|合计|总计|另有|[0-9百千万亿]+元)/.test(rest))return true;
    }
    const postfix=after.match(/^(?:元|块钱?)?(?:用作|用于|作为|分给|给|分配给|拨给|是|为|留给|供|的)(.{1,8})/);
    return Boolean(postfix&&firstScope.test(postfix[1]));
  }
  const budgetWords = /(?:试点(?:总)?预算|总预算|预算(?:总额|上限|最多)?|试点总额|项目总额|总投入|总费用|总成本|总价|试点资金|项目资金|只剩(?:下)?|还剩(?:下)?|可用资金|试点费用|可投入|经费|最多能花|最多花)/g;
  const ceiling = /(?:上限|不高于|不多于|最多|至多|不超(?:过)?|不大于|低于|控制在|限制在|封顶|≤|<=|限额|不能超过|不得超(?:过)?|不超过人民币)/;
  const minOnly = /(?:起码|至少|不得低于|不少于|最低|下限|不低于|超过|高于|大于|≥|>=)(?:人民币|¥)?$/;
  const last = (str,re) => { let index = -1; for (const m of str.matchAll(re)) index=m.index; return index; };
  for (const part of parts) {
    let range = false;
    for (const match of part.matchAll(digits)) {
      const token = match[0], n = numeric(token), index = match.index;
      const before = part.slice(0,index), after = part.slice(index+token.length);
      const next = after.match(/^(?:个?(?:工作日|自然日|日历日|天|日|周|月|星期|礼拜)|元)?(?:至|到|[-~—–])(?=[0-9两一二三四五六七八九零〇十百千万亿])/);
      if (next) { range = true; continue; }
      const interval = range;
      range = false;
      const lowOnly = (minOnly.test(before) && !ceiling.test(before.slice(-10))) || /^(?:元)?(?:以上|起步|起算)/.test(after);
      const unit = after.match(timeUnit);
      if (unit) {
        const suffix = after.slice(unit[0].length), u = unit[1];
        if (/^(?:前(?:的|已)|后(?:的|才)|的?(?:历史|记录|样本|订单|流水|过往|资料|数据|培训记录|台账|产量|交易|销售|工单|单量|运单|发货|出货)|一次|一轮|一批|一单|每天|一个|一共|以上|平均|均|薪|工资|人日)/.test(suffix)
          || /(?:每|近|上|下|最近|过去|前|以往|此前|日均|平均|原来|以前|当前|往常|现有|已有|采集|保存|留存|近[一两二三四五六七八九十]?个|月|每隔|每年|\d年)$/.test(before)
          || /(?:每[天日周月]|日均|月均|每笔|每单|每件|人工处理|账期|回款期|保留期|交货期|质保期|人均)(?:耗时|需要|需|为|处理|用|约|是|办理|周期|时长|要|处理时间|平均耗时)?$/.test(before)
          || /^(?:个)?月[\d一二三四五六七八九十]/.test(after)
          || (u==='月' && !unit[0].includes('个') && !/^(?:内|完成|交付|上线|试点|为限)/.test(suffix))
          || (u==='日' && !/^(?:内|完成|交付|上线|试点|截止|为限)/.test(suffix) && !/(期限|工期|限期)/.test(before))
        ) continue;
        if (lowOnly) { hint('期限只给出下限，需确认最晚交付时间。'); continue; }
        if (interval) hint('期限为区间，暂按上限计算。');
        let days = n, note = '';
        if (/^(周|星期|礼拜)$/.test(u)) { days = n*5; note = '每周按5个工作日估算，未扣节假日。'; }
        else if (/^(日历日|自然日|日历天|自然天)$/.test(u)) { days=n*5/7; note='自然日按每7天5个工作日向下折算，请核对实际日历。'; }
        else if (u==='月') { days = n*20; note='每月暂按20个工作日估算。'; }
        else if (u==='天'||u==='日') note='未注明天数口径，暂按工作日计算。';
        if (!Number.isSafeInteger(Math.floor(days))) { hint('期限超出可估算范围，请另行核实。'); continue; }
        const first=firstScope.test(before.slice(-10)+suffix.slice(0,8));
        periods.push({num:Math.floor(days),rank:first?2:/(试点|期限|工期|交付|上线|落地|完成|限时)/.test(before.slice(-10)+suffix.slice(0,8))?1:0,note});
        continue;
      }
      const tagged=/^(?:元|块钱?|人民币|rmb|cny)/.test(after)||/(?:人民币|¥|rmb|cny)$/.test(before);
      const large=/[百千万亿kw]/.test(token);
      const context=before.slice(-22), tail=after.slice(0,12);
      const costPos=last(context,effort), capPos=last(context,budgetWords);
      const capEnd=/^(?:元|块钱?)?(?:是|为|作为|的)?(?:试点)?(?:总预算|预算|封顶|以内|为限|上限|为上限|限额)/.test(after);
      const first=firstAmount(before,after);
      const explicit=capPos>=0||capEnd||first;
      if (costPos>=0 && costPos>capPos
        || /^(?:元|块钱?)?(?:\/|每|一名|一个月|一人|一天|月薪|年薪|营业额|年营收|销售额|年销售|年产值|产值|流水|收入|成本单价|人均|工资|单价)/.test(after)
        || /^(?:个|份|台|人(?!民币)|笔|单|件|条|家|次|吨|张|封(?!顶)|亩|%|箱|批|名|位|组|页|套|万单|秒|小时|分钟|年|天|日|倍|万笔|名员工|门店|间|岗|订单|客户|记录|用户|行|条目|封信)/.test(after)
        || /(?:无|没|没有|不设|暂无)(?:明确|固定)?(?:总)?预算(?:上限|限制)?$/.test(context)
        || (noCap.test(part)&&!/(?:只剩|还剩|可用资金|试点总额)/.test(context))
        || (token.length===1 && /^[一二三四五六七八九十两半]$/.test(token) && !tagged && !capEnd)
      ) continue;
      if (/^(美元|美金|欧元|港元|日元|刀|usd|hkd|eur)/.test(after)||/[$€]$/.test(before)) {hint('出现外币金额，请先确认人民币预算。');continue;}
      if (!(tagged || (large && (explicit||ceiling.test(context)||context.length===0||context.endsWith('试点'))) || (explicit||ceiling.test(context)) && /^\d+(?:\.\d+)?$/.test(token))) continue;
      if (lowOnly) { hint('预算只给出下限，需确认最高投入。'); continue; }
      if (interval) hint('预算为区间，暂按上限计算。');
      if (/(?:含税|税后|含增值税|税费在内|包含税)/.test(context+tail) && !/(?:不含税|未含税|税前)/.test(context+tail)) hint('预算含税，需和未税试点估算统一口径。');
      if (/^(?:元)?左右|^(?:元)?上下/.test(after)||/(大概|大约|约|预计|预估|差不多)$/.test(before)) hint('预算为近似值，请确认硬性上限。');
      if (!Number.isSafeInteger(Math.floor(n))) {hint('金额超出可估算范围，请核实。');continue;}
      const total=/(全部试点|总预算|总额|合计|总计|总投入|总费用|总成本|总价|整体预算|全部预算)/.test(context+tail);
      (first?firstMoney:money).push({num:Math.floor(n),rank:first?2:total?3:explicit?2:ceiling.test(context)||context.endsWith('试点')?1:0});
    }
  }
  if ((money.length||firstMoney.length) && /(?:^|[^不未])含税|税后|税费在内|含增值税/.test(source)) hint('预算含税，需和未税试点估算统一口径。');
  const choose=(list,msg)=>{
    if(!list.length) return null;
    if(new Set(list.map(v=>v.num)).size>1) hint(msg);
    const candidate=list.sort((a,b)=>b.rank-a.rank||a.num-b.num)[0];
    if(candidate.note)hint(candidate.note);
    return candidate.num;
  };
  const budget=choose(money,'存在多个金额，优先总预算，同级取较低值，请核实范围。');
  const firstBudget=choose(firstMoney,'存在多个首项金额，暂取较低上限，请核实。');
  if(budget!==null && firstBudget!==null)hint(firstBudget>budget?'多个金额中首项上限高于总预算，请核实。':'多个金额已区分总预算与首项上限。');
  const days=choose(periods,'存在多个期限，优先首单，同级取较短值，请核实范围。');
  const readonly=/(?:只读|仅供读取|仅能读|只能读|仅可读|仅限读取|无(?:任何)?写(?:入|回)?权限|没(?:有)?写(?:入|回)?权限|无权写|无修改权限|不可写|只允许读|仅允许读|仅能导出|只能导出|只供查询|read-?only)|(?:不允许|不可以|不可|不能|不准|不得|禁止|不支持|不)(?:自动|直接|向\w+|往\w+)?(?:写入|写回|回写|修改|更改|改动|改写|改原系统|改库存)/.test(source);
  const restrict=/(?:禁用|禁止|严禁|拒绝|不许|不允许|不得|不准|不能|不可|不可以|不让|不支持|不向|不发给|不传|不上|不出|不接|不外|不走|不联|禁止对外|杜绝|禁止向|绝不|不离|不调|不使|不接入|限制)/;
  const transfer=/(?:传到外面|传出去|传出|发到外面|发出去|送到外面|出门|外发|发往|发给|发送|传给|传至|上传|上云|外传|发出|出网|出境|联网|离开|外部|公网|外网|外流|传输|云端|公有云|第三方|出内网|出公司|出厂|出域|出本地|对外|出企业|互联网上|云模型)/;
  let isolated=false,blocked=false;
  for (const part of parts) {
    const p=part.replace(/(?:无需|不用|不必|不要求|不限制|不需要)(?:只在|纯|本地|仅限|使用)?(?:内网|离线|私有化|本地部署)/g,'');
    const denied=restrict.test(p)&&transfer.test(p);
    if(denied||/(内网|离线|不联网|隔离网|断网|私有化|私有部署|仅限本地|只在本地|本地部署|本地运行|不出域|数据保密|不接外网|不得接入外部|本地处理)/.test(p))isolated=true;
    const protectedPart=/(图纸|客户|个人|敏感|涉密|保密(?!协议|要求)|隐私|重要|原始|原文|明细|合同|订单|附件|照片|原件|未脱敏|账号|账户|报价|样本|财务|身份证|人员|证件|姓名|未经授权|未经同意|未授权|员工|工资|薪酬|电话|地址|流水|聊天记录|该部分|这一项|特定|部分|具体|仅限资料)/.test(p);
    const invertedBan=/(?:外部|外网|第三方|在线|公网|公有云|云端|外接)(?:ai|大模型|模型|api|接口|llm|人工智能|生成式ai)(?:大模型|模型|接口|工具|服务|系统|平台|助手)?(?:一律|均|全部|都|完全|严加|严格|绝对|一概|暂时)?(?:禁止|严禁|禁用|停用|禁接|禁止接入|不准|不许|不允许|不得|不可以|不能|不可|不再)(?:被|再|继续|直接)?(?:使用|启用|接入|调用|访问|联网|接触|连接|对接|外发|上传|用于本项目|用于试点)?(?:了|的|使用了|执行)?$/.test(p);
    if(invertedBan) { isolated=true; if(!protectedPart||/(?:一律|全部|均|完全|绝对)(?:禁止|严禁|禁用)/.test(p))blocked=true; }
    const strictSystem=/(纯内网|纯离线|全程离线|完全离线|全程内网|物理隔离|完全断网|断网运行|离线运行且不联网|内网独立运行|离线独立部署)/.test(p)
      || /(?:只|仅|限|必须|要求|强制|全程|完全|全部)(?:允许|准|能|可|限|许|限于)?(?:在|用|采用|使用|部署在|运行在|走|接入|使用企业)?(?:公司|企业|系统|工具|项目|本地|私有|公司私有服务器)?(?:离线|内部网络|内网|局域网|本地运行|本地部署)/.test(p)
      || /(?:数据|资料|信息|内容|文件)(?:都|均|一律)?(?:必须|应当|须|应|只能|只准|只可|仅能|只允许|要|只|仅)(?:留在|保留在|存放在|保存在|在)(?:本地|企业内部|公司内部|内网|局域网)/.test(p)
      || /^(?:企业|系统|项目|平台|试点|工具)?(?:离线|内网)(?:运行|部署|使用|环境|模式|处理)$/.test(p);
    const conversational=(/(?:所有|任何|全部|一切)?(?:数据|信息|资料|内容|文件|材料).{0,6}(?:都不|不能|不准|不许|不得|严禁|禁止|别|不要|不可以|不让).{0,7}(?:外面|外边|出去|外网|外传|外发|上云|公司外|厂外|第三方|境外|离开|云端|上传|给外部)/.test(p)&&(!protectedPart||/(所有|全部|任何|一切)(数据|资料|信息)/.test(p)))||/(?:数据|资料|文件|内容|信息)(?:都|一律)?(?:只能|只许|只准|不许离开|不能离开)(?:留在|放在|保留在)?(?:本机|本地|公司内|厂内|内网)/.test(p)||/(只能|只准|仅允许|只允许|全程|仅限)(?:在)?(?:内网|本地|本机)(?:运行|处理|部署|使用)/.test(p);
    if(conversational)blocked=true;
    const strictOutbound=denied && (
      /(?:所有|一切|任意|任何|全部)(?:的|业务|企业|形式的|类型的|形式|种类的|内部)?(?:数据|信息|资料|内容|文件|材料|文本|字段|记录)/.test(p)
      || /^(?:企业|公司|业务|本地|内部)?(?:信息|数据|内容|资料|文件|材料)(?:全部|均|一律|绝对|都|完全|一概)?(?:不|严禁|禁止|拒绝|不得|绝不|限制)/.test(p)
      || /(?:禁止|不允许|严禁|不准|不许|不得|不能|拒绝|不可以|不可)(?:将|把|让)?(?:企业|公司|业务|内部)?(?:数据|信息|资料|内容|文件|材料)(?:外发|上传|发送|外传|出网|发给|传给|提供|交给|出内网|出企业|上云|传至|发往|流出|发出)/.test(p)
      || /(?:禁止|不允许|严禁|不准|不许|不得|不能|不可以|不可)(?:上传至|发送至|发给|在|上传到|使用)(?:第三方|外部|云端|互联网|公网|公有云)(?:处理|执行|运行|存储|模型|接口|大模型)?$/.test(p)
      || /(?:上传|发送|发给|外传|外发|出网|上云|提供|传输|传给)(?:任何|所有|全部|一切)?(?:企业|公司|内部|业务)?(?:信息|数据|内容|资料|文件|材料)(?:到|至|给|出|向|往|$)/.test(p)
      || /(?:禁用|禁止|不使用|不接入|不允许|严禁|不得|不能|不准|不可|不走|不调用|不接)(?:使用|调用|接入|访问|连接|任何|所有|接触|对接|任何形式的)*(?:外部|在线|公网|第三方|云端|公有云)(?:服务|模型|大模型|接口|平台|api|ai|系统|网络|模型服务|llm)?$/.test(p)
      || /(?:禁止|不允许|不得|不能|不可|不准|禁用|严禁|完全不|绝不|不)(?:连接|接入|访问|对接)?(?:外发|联网|上云|出网|外传|传出|接外网|连外网|公网|外网)$/.test(p)
    );
    if(strictSystem)isolated=true;
    if ((!protectedPart && (strictSystem||strictOutbound)) || /(?:纯内网|全程离线|完全离线|完全断网|系统(?:必须|只能|仅限)(?:在)?(?:离线|内网)|禁止联网)/.test(p)) blocked=true;
  }
  return {budget,firstBudget,days,isolated:isolated||blocked,readonly,blocked,warning:[...messages].join('')};
}
