/* The trial is local and independent of the diagnosis, conversation and model requests. */
var trialHTML = (() => {
  const presets = {
    bad: { approved:'B03', pending:'B02', mass:'25', rate:'16', charged:'0', quote:'10000', cost:'7800', floor:'20' },
    good: { approved:'B03', pending:'B03', mass:'25', rate:'16', charged:'400', quote:'10000', cost:'7600', floor:'20' }
  };
  const labels={approved:'已批版次',pending:'待审版次',mass:'材料净重',rate:'批准费率',charged:'实计附加费',quote:'未税报价',cost:'基础成本',floor:'授权底线'};
  const units={mass:'kg',rate:'元/kg',charged:'元',quote:'元',cost:'元',floor:'%'};
  const names=['图纸版次','材料附加费','毛利底线'], roles=['工艺工程师','报价员','财务负责人'];
  const refs=['图纸台账 P84-06','316L 计费表 MAT-12','财务授权表 FIN-07'];
  const stamp=()=>new Date().toLocaleString('zh-CN',{hour12:false});
  const esc=s=>String(s).replace(/[&<>"']/g,t=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[t]));
  let raw={...presets.bad},mode='bad',signs=['',''],closed=false,batch=null;
  const ticket=()=>mode==='good'?'XJ-P84-002':mode==='bad'?'XJ-P84-001':'XJ-P84-003';
  const round=(a,b)=>(a+b/2n)/b;
  const fixed=(n,p=2)=>{
    const s=(n<0n?-n:n).toString().padStart(p+1,'0');
    return (n<0n?'−':'')+s.slice(0,-p).replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+s.slice(-p);
  };
  function pct(n,d){
    const abs=n<0n?-n:n,dig=round(abs*100n,d);
    if(abs!==0n&&dig===0n)return n<0n?'高于 −0.0001 且低于 0':'介于 0 与 0.0001';
    return (n<0n?'−':'')+fixed(dig,4).replace(/(\.\d\d)0{2}$/, '$1');
  }
  function assess(input=raw){
    const issues={},v={};
    for(const k of Object.keys(labels)){
      const s=String(input[k]??'').trim();
      if(!s){issues[k]='此项必填';continue}
      if(k==='pending'||k==='approved'){
        if(!/^[A-Z][0-9]{2}$/.test(s))issues[k]='请填一个大写字母和两位数字';
        else v[k]=s;
        continue;
      }
      const p=k==='mass'?3:2;
      if(!(p===3?/^\d{1,7}(?:\.\d{1,3})?$/:/^\d{1,9}(?:\.\d{1,2})?$/).test(s)){
        issues[k]=p===3?'限 7 位整数、3 位小数':'限 9 位整数、2 位小数';continue;
      }
      const [a,b='']=s.split('.'),n=BigInt(a+b.padEnd(p,'0'));
      if(k==='floor'&&(n<=0n||n>=10000n))issues[k]='须大于 0 且小于 100';
      else if(k!=='charged'&&n===0n)issues[k]='请输入大于零的数值';
      else v[k]=n;
    }
    if(v.mass&&v.rate&&round(v.mass*v.rate,1000n)===0n)issues.mass='应计金额不足一分，请复核';
    const rows=[];
    const check=(keys,fn)=>{
      const invalid=keys.filter(k=>issues[k]);
      if(invalid.length)rows.push({pass:false,invalid:true,why:invalid.map(k=>labels[k]+'未通过校验').join('、'),detail:'补齐有效数据后再核对'});
      else rows.push(fn())
    };
    check(['approved','pending'],()=>({pass:v.pending===v.approved,why:'待审 '+v.pending+'，已批 '+v.approved,detail:v.pending===v.approved?'版次一致':'版次不符，退回核版'}));
    check(['mass','rate','charged'],()=>{
      const fee=round(v.mass*v.rate,1000n),diff=v.charged-fee;
      return {pass:diff===0n,why:'实计 ¥'+fixed(v.charged)+'，应计 ¥'+fixed(fee),detail:diff===0n?'差额 ¥0.00':(diff<0n?'少计 ¥':'多计 ¥')+fixed(diff<0n?-diff:diff)}
    });
    check(['quote','cost','floor','mass','rate'],()=>{
      // Compare exact cents against basis points, without rounding the margin.
      const full=v.cost+round(v.mass*v.rate,1000n),margin=(v.quote-full)*10000n,diff=margin-v.quote*v.floor;
      const almost=diff!==0n&&round((diff<0n?-diff:diff)*100n,v.quote)===0n;
      const dText=almost?'不足 0.0001':pct(diff<0n?-diff:diff,v.quote);
      const pctText=almost?(diff<0n?'略低于 ':'略高于 ')+fixed(v.floor):pct(margin,v.quote);
      return {pass:diff>=0n,why:'全成本 ¥'+fixed(full)+'，毛利率 '+pctText+'%',detail:diff===0n?'等于 '+fixed(v.floor)+'% 底线，转签批':(diff<0n?'低于':'高于')+'底线 '+dText+' 个百分点'}
    });
    const count=rows.filter(o=>!o.pass).length;
    const signed=signs.filter(Boolean).length;
    return {rows,issues,count,signed,status:count?'拦截 '+count+' 项':signed===2?'双签完成':signed?'待第二岗签核':'三项通过，待双签'}
  }
  function runBatch(){
    const items=[];
    for(let i=0;i<20;i++){
      const k=i%4,group=i<4?0:i<8?1:i<12?2:3;
      const test={...presets.good,mass:String(25+k),charged:String(400+k*16),cost:String(7600-k*16-(i<16?0:50*(k+1)))};
      if(group===0)test.pending=['A01','A02','C01','B01'][k];
      if(group===1)test.charged=['0','415.99','433.00','462.5'][k];
      if(group===2)test.cost=['7800','7584.01','7805','7600'][k];
      const result=assess(test),hits=result.rows.flatMap((o,j)=>o.pass?[]:[j]);
      const expected=group===3?[]:[group];
      items.push({id:'T'+String(i+1).padStart(2,'0'),test,expected:expected.map(j=>names[j]).join('、')||'正常',actual:hits.map(j=>names[j]).join('、')||'正常',missed:group!==3&&hits.length===0,extra:group===3&&hits.length>0,match:expected.join(',')===hits.join(',')});
    }
    const missed=items.filter(o=>o.missed).length,extra=items.filter(o=>o.extra).length,matches=items.filter(o=>o.match).length;
    return {items,missed,extra,matches,date:stamp()}
  }
  function batchRows(){
    if(!batch)return [];
    return batch.items.map(o=>[o.id,o.test.pending,o.test.mass+' kg',o.test.charged,o.test.cost,o.expected,o.actual,o.match?'一致':'不一致'])
  }
  function batchHTML(){
    return `<div class="tqBatchHead"><div><b>批量验收　/　20 条虚构询价</b><p>4 条错版、4 条附加费有误、4 条毛利不足、8 条正常。使用独立测试集，不改变当前样单。</p></div>
      <button type="button" class="tqBtn" data-trial="batch">${batch?'重新跑 20 条':'一键跑 20 条'}</button></div>
      ${batch?`<div class="tqBatchStats" role="status"><span>逐项一致<b>${batch.matches} / 20</b></span><span>漏拦<b>${batch.missed} / 12</b></span><span>误报<b>${batch.extra} / 8</b></span><span>错版、费用、毛利各自对照预设结果</span></div>
      <details class="tqBatchRecords"><summary>展开或收起逐单结果</summary>
      <p>统一采用已批 B03、费率 16 元/kg、未税报价 10,000 元、授权底线 20%。</p>
      <div><table><thead><tr><th>编号</th><th>待审版次</th><th>净重</th><th>实计附加费 / 元</th><th>基础成本 / 元</th><th>预期拦截项</th><th>实测拦截项</th><th>比对</th></tr></thead>
      <tbody>${batchRows().map(row=>'<tr>'+row.map(t=>'<td>'+esc(t)+'</td>').join('')+'</tr>').join('')}</tbody></table></div></details>`:''}`
  }
  function tag(s){return s.invalid?'待补正':s.pass?'通过':'拦截'}
  function field(k,issue){
    return `<label class="tqField"><span>${labels[k]}</span><span class="tqEntry"><input data-tq="${k}" aria-invalid="${!!issue}" aria-label="${labels[k]}" value="${esc(raw[k])}" maxlength="20" autocomplete="off" spellcheck="false" inputmode="${units[k]?'decimal':'text'}"/>${units[k]?'<span>'+units[k]+'</span>':''}</span><small data-tqerr="${k}">${issue||''}</small></label>`
  }
  function result(o){return '<span>'+esc(o.why)+'</span><strong>'+esc(o.detail)+'</strong>'}
  function foot(s){
    const actions=['工艺签核','财务签核'].map((label,i)=>`<button type="button" data-trial="sign${i}" aria-pressed="${!!signs[i]}" class="tqBtn ${signs[i]?'tqSigned':''}" ${s.count?'disabled':''}>${signs[i]?label.slice(0,2)+'已签 · 撤回':label}</button>`).join('');
    return `<div class="tqApproval"><strong>${s.count?'暂缓签核':s.signed===2?'已生成双签草稿':'等待两岗人工确认'}</strong><span>${s.count?'修正全部拦截项后可模拟双签。':s.signed===2?'仅作演示，仍须销售负责人决定是否报价。':'两岗分别确认。修改任一输入将撤销签核。'}</span></div>
      <div class="tqBtns">${actions}<button type="button" class="tqBtn tqPrimary" data-trial="export">导出核验记录</button></div>`
  }
  function draw(){
    const s=assess(),keys=[['approved','pending'],['mass','rate','charged'],['quote','cost','floor']];
    return `<section id="trialPanel" class="tqRoot">
    <details ${closed?'':'open'}>
      <summary class="tqSummary"><span class="tqName"><strong>首单试跑</strong><span>工业泵询价核验</span></span><span class="tqBadge" data-tqstatus aria-live="polite" data-tqbad="${!!s.count}">${s.status}</span><span class="tqArrow" aria-hidden="true"></span></summary>
      <div class="tqShell">
        <div class="tqBar"><div><b data-ticket>${ticket()}</b>　P84 泵体　<span>虚构样单与授权规则</span></div>
        <div class="tqSwitcher">${['bad','good'].map((m,i)=>`<button type="button" data-trial="${m}" aria-pressed="${mode===m}">${i?'合格样单':'三处异常'}</button>`).join('')}</div></div>
        <div class="tqGrid">${s.rows.map((o,i)=>`<article class="tqCheck" data-tqcheck="${i}" data-tqbad="${!o.pass}">
          <div class="tqTitle"><h3><span>0${i+1}</span> ${names[i]}</h3><b>${tag(o)}</b></div>
          <div class="tqRef">${refs[i]}　/　${roles[i]}</div>
          <div class="tqFields">${keys[i].map(k=>field(k,s.issues[k])).join('')}</div>
          <div class="tqResult">${result(o)}</div>
        </article>`).join('')}</div>
        <div class="tqRules">模拟口径为人民币，316L 费率以本次已批表为准。须先查询价日的有效版次与费率。基价已含附加费时须拆分后再录入，不得重复计算。全成本 = 基础成本 + 应计附加费（净重 × 批准费率，四舍五入到分）。毛利率 =（未税报价 − 全成本）÷ 未税报价，按未舍入值比较。等于底线仍须签批。</div>
        <div class="tqBottom">${foot(s)}</div><div class="tqBatch">${batchHTML()}</div>
        <div class="tqPrivacy" role="status">仅在本页计算。请使用虚构数据，修改会重置签核。无模型上传、ERP 写入或实际发单。</div>
      </div>
    </details></section>`
  }
  function update(el,notice=''){
    const s=assess(),badge=el.querySelector('[data-tqstatus]');
    badge.textContent=s.status;badge.dataset.tqbad=!!s.count;
    el.querySelector('[data-ticket]').textContent=ticket();
    el.querySelectorAll('.tqSwitcher button').forEach(b=>b.setAttribute('aria-pressed',mode===b.dataset.trial));
    el.querySelectorAll('[data-tq]').forEach(box=>{
      const k=box.dataset.tq;
      if(box.value!==raw[k])box.value=raw[k];
      box.setAttribute('aria-invalid',!!s.issues[k]);
      box.closest('label').querySelector('small').textContent=s.issues[k]||''
    });
    s.rows.forEach((o,i)=>{
      const block=el.querySelector('[data-tqcheck="'+i+'"]');
      block.dataset.tqbad=!o.pass;
      block.querySelector('.tqTitle b').textContent=tag(o);
      block.querySelector('.tqResult').innerHTML=result(o)
    });
    el.querySelector('.tqBottom').innerHTML=foot(s);
    el.querySelector('.tqPrivacy').textContent=(notice?notice+' ':'')+'仅在本页计算。请使用虚构数据，修改会重置签核。无模型上传、ERP 写入或实际发单。'
  }
  function record(){
    const s=assess();
    const entries=[
      '寻策｜工业泵询价本地核验记录（虚构样单）',
      '单号 '+ticket()+'　P84 泵体　导出时间 '+stamp(),
      '结论　'+s.status,
      '仅供内部复核演示。签核为模拟操作，未核验人员身份。未连接 ERP，未对外报价。',
      '', '一、试录值及授权假设',
      ...Object.keys(labels).map(k=>labels[k]+'　'+(raw[k].trim()||'缺失')+' '+(units[k]||'')+(s.issues[k]?'　【'+s.issues[k]+'】':'')),
      '', '二、核验详情',
      ...s.rows.map((o,i)=>[names[i]+'　'+tag(o)+'　'+roles[i],refs[i]+'　'+o.why,o.detail].join('\n')),
      '版次按格式和完整编号比对。应计附加费为净重 × 批准费率，四舍五入到分。',
      '毛利率为（未税报价 − 全成本）÷ 未税报价，全成本为未含附加费的基础成本加应计附加费。毛利按未舍入值比较，等于底线仍须签批。',
      '', '三、模拟签核','工艺工程师　'+(signs[0]||'未签核'),'财务负责人　'+(signs[1]||'未签核'),
      '报价是否发出仍由销售负责人另行决定。'
    ];
    if(batch)entries.push('', '四、独立批量测试（虚构样本，非真实生产表现）',batch.date,'20 条中逐项一致 '+batch.matches+' 条，漏拦 '+batch.missed+' / 12，误报 '+batch.extra+' / 8。','统一采用已批 B03、费率 16 元/kg、未税报价 10,000 元、授权底线 20%。','编号 / 待审版次 / 净重 / 实计附加费（元） / 基础成本（元） / 预期 / 实测 / 比对',...batchRows().map(row=>row.join(' / ')));
    const blob=new Blob(['\uFEFF',entries.join('\r\n')],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=ticket()+'-本地核验记录.txt';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  function read(el){
    let changed=false;
    el.querySelectorAll('input[data-tq]').forEach(box=>{
      if(raw[box.dataset.tq]!==box.value){changed=true;raw[box.dataset.tq]=box.value}
    });
    if(changed){signs=['',''];mode='manual'}
    return changed
  }
  function change(e){
    if(!e.target.matches('#trialPanel input[data-tq]'))return;
    const el=e.target.closest('#trialPanel'),was=signs.some(Boolean);
    if(read(el))update(el,was?'样单已变更，原签核已撤销。':'')
  }
  document.addEventListener('input',change);
  document.addEventListener('change',change);
  document.addEventListener('toggle',e=>{if(e.target.matches('#trialPanel > details'))closed=!e.target.open},true);
  document.addEventListener('click',e=>{
    const b=e.target.closest('#trialPanel button[data-trial]');
    if(!b||b.disabled)return;
    const el=b.closest('#trialPanel'),act=b.dataset.trial;
    read(el);
    let note='';
    if(act==='bad'||act==='good'){raw={...presets[act]};mode=act;signs=['','']}
    else if(act==='sign0'||act==='sign1'){
      if(!assess().count){
        const i=act==='sign0'?0:1;
        signs[i]=signs[i]?'':stamp();
        note=signs[i]?'已记录模拟签核。':'已撤回此岗的模拟签核。'
      }
    }else if(act==='batch'){batch=runBatch();el.querySelector('.tqBatch').innerHTML=batchHTML();note='本批结果已并入核验记录。'}else if(act==='export'){record();note='核验记录已在本地生成。'}
    update(el,note);
    if(act.startsWith('sign'))el.querySelector('[data-trial="'+act+'"]').focus({preventScroll:true});
  });
  draw.reset=()=>{raw={...presets.bad};mode="bad";signs=["",""];closed=false;batch=null};
  draw.take=()=>({raw:{...raw},mode,closed,batch:!!batch});
  draw.resume=data=>{draw.reset();if(!data?.raw)return;for(let k of Object.keys(raw))if(typeof data.raw[k]==='string')raw[k]=data.raw[k].slice(0,20);mode=['good','bad','manual'].includes(data.mode)?data.mode:'manual';closed=!!data.closed;if(data.batch)batch=runBatch()};
  return draw
})();

