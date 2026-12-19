
// 供应商报价。持久化只交给现有的项目管理模块，所有计算留在本机。
let vendors=[];
let vendorSettings={period:12,scope:'first'};
function resetVendors(){vendors=[];vendorSettings={period:12,scope:'first'};}
function vendorSummary(r){return xcOffers.summary(r);}
function renderVendors(r,frozen=false){return xcOffers.render(r,frozen);}

const xcOffers=(()=>{
 const labels={first:'首项试点',all:'三项合计',other:'其他范围'};
 const taxLabels={'':'待核对',inclusive:'已含税',exclusive:'未含税'};
 const text=v=>String(v??'').trim();
 const h=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const title=(r,p)=>p==='first'?text(r?.agents?.[0]?.title):p==='all'?(r?.agents||[]).map(a=>text(a.title)).join('、'):'';
 const opt=(o,k)=>Object.entries(o).map(([v,l])=>`<option value="${h(v)}"${v===String(k)?' selected':''}>${h(l)}</option>`).join('');
 const period=()=>/^(?:[1-9]|[1-5]\d|60)$/.test(text(vendorSettings?.period))?Number(vendorSettings.period):12;
 const scope=()=>vendorSettings?.scope==='all'?'all':'first';
 const cents=v=>{
   const s=text(v).normalize('NFKC').replace(/^\./,'0.');
   if(!/^(?:\d{1,10}|\d{1,3}(?:,\d{3}){1,3})(?:\.\d{1,2})?$/.test(s))return null;
   const [a,b='']=s.replace(/,/g,'').split('.');
   if(a.length>10)return null;
   return Number(a)*100+Number(b.padEnd(2,'0'));
 };
 const money=n=>n==null?'待补全':'¥'+Math.floor(n/100).toLocaleString('zh-CN')+'.'+String(n%100).padStart(2,'0');
 const day=v=>/^[1-9]\d{0,3}$/.test(text(v))?Number(v):null;
 const nameKey=v=>text(v.name).normalize('NFKC').replace(/\s/g,'').toLowerCase();
 const cap=v=>Number.isSafeInteger(Number(v))&&text(v)!==''&&Number(v)>=0&&Number.isSafeInteger(Number(v)*100)?Number(v)*100:null;
 const baseRow=p=>({name:'',plan:p,setup:'',other:'',monthly:'',tax:'',taxRate:'',days:'',confirmed:false,demo:false,basis:''});
 const activeList=()=>Array.isArray(vendors)?vendors.slice(0,6):[];
 const displayName=(v,i)=>text(v.name).slice(0,24)||`报价 ${i+1}（未命名）`;
 const demoRows=(r,p)=>[
   ['杉禾科技','9800','600','160','inclusive','','8',p],
   ['朝渡数科','8800','650','470','exclusive','6','12',p],
   ['津桥智能','21800','1800','320','inclusive','','20',p==='first'?'all':'first']
 ].map(([name,setup,other,monthly,tax,taxRate,days,plan])=>({name,plan,setup,other,monthly,tax,taxRate,days,confirmed:true,demo:true,basis:title(r,plan)}));
 function evaluate(r) {
   const c=r?.caps||{},total=cap(c.budget),first=cap(c.firstBudget),deadline=cap(c.days)===null?null:Number(c.days);
   const months=period(),target=scope(),list=activeList(),names=list.map(nameKey),hasActual=list.some(v=>!v.demo);
   const top=target==='first'&&first!==null?(total===null?first:Math.min(first,total)):total;
   const rows=list.map((v,i)=>{
     const setup=cents(v.setup),other=cents(v.other),monthly=cents(v.monthly),days=day(v.days);
     const rate=v.tax==='inclusive'?0:v.tax==='exclusive'?cents(v.taxRate):null;
     const taxValid=rate!==null&&rate<=10000;
     let raw=null,tax=null,cost=null;
     if(setup!==null&&other!==null&&monthly!==null){
       raw=setup+other+monthly*months;
       // 聚合后一次计税，金额以分、税率以万分位表示，半分向上取整。
       if(taxValid){tax=Number((BigInt(raw)*BigInt(rate)+5000n)/10000n);cost=raw+tax;}
     }
     const taxText=v.tax==='inclusive'?'已含税':v.tax==='exclusive'&&taxValid?`加税 ${rate/100}%`:'税费待核';
     const same=v.plan===target, stale=!!v.basis&&v.basis!==title(r,v.plan);
     const confirmed=v.confirmed===true&&!stale;
     const checks=[];
     const invalidFee=[[v.setup,setup],[v.other,other],[v.monthly,monthly]].some(([s,n])=>text(s)!==''&&n===null);
     if(!names[i])checks.push('名称待补');else if(names.filter(n=>n===names[i]).length>1)checks.push('名称重复');
     if(raw===null)checks.push(invalidFee?'费用格式有误':'费用待补');
     if(!taxValid)checks.push(v.tax==='exclusive'&&text(v.taxRate)?'税率需为 0–100%':v.tax==='exclusive'?'税率待补':'税费待核');
     if(days===null)checks.push(text(v.days)?'工期需为正整数':'工期待补');
     if(!same)checks.push('范围不同');
     else if(!confirmed)checks.push(stale?'方案已变更':'范围待核');
     if(v.demo&&hasActual)checks.push('样例不参与实报排序');
     const comparable=!checks.length, canCompare=same&&confirmed;
     const delta=canCompare&&cost!==null&&top!==null?top-cost:null;
     const late=canCompare&&days!==null&&deadline!==null?days-deadline:null;
     const over=delta!==null&&delta<0, slow=late!==null&&late>0;
     const gap=!same?'范围不同':!confirmed?'范围待核':cost===null?'待补全':top===null?'预算未填':delta===0?'刚好用满':(over?'超 ':'余 ')+money(Math.abs(delta));
     const notes=[v.demo?'虚构样例':'',taxValid?taxText:'',...checks];
     if(slow)notes.push(`超期 ${late} 天`);
     else if(canCompare&&days!==null)notes.push(deadline===null?'期限未填':late===0?'工期用满':`余 ${-late} 天`);
     const plain={name:displayName(v,i),plan:labels[v.plan]||'范围未填',cost:money(cost),duration:days===null?'待补全':days+' 个工作日',gap,note:notes.filter(Boolean).join('，')};
     return {i,v,plain,setup,other,monthly,raw,days,rate,tax,taxText,cost,over,slow,comparable,checks,confirmed};
   });
   const count=rows.filter(x=>x.comparable).length;
   if(count>=2)rows.sort((a,b)=>a.comparable!==b.comparable?Number(b.comparable)-Number(a.comparable):a.comparable?a.cost-b.cost||a.i-b.i:a.i-b.i);
   for(const x of rows)if(!x.comparable||count<2)x.plain.note+='，未排序';
   const caps=['总预算 '+(total===null?'未填':money(total)),'首项上限 '+(first===null?'未填':money(first)),'期限 '+(deadline===null?'未填':deadline+' 个工作日')];
   const limit=target==='all'?'三项合计仅对照总预算，首项金额与期限需拆单核实。':'首项按已知预算中较低的上限比较。';
   const info=`${labels[target]}，含税合计，按 ${months} 个月计费。${caps.join('，')}。${limit}`;
   return {months,target,rows,count,top,deadline,info,limit,caps};
 }
 function summary(r){
   const x=evaluate(r);
   return {period:x.months,scope:x.info,rows:x.rows.map(t=>t.plain)}
 }
 const btn=(id,name,cls='white',attrs='')=>`<button type="button" data-vq="${id}" class="${cls}" ${attrs}>${name}</button>`;
 function head(x,frozen){
   const n=x.rows.length;
   return `<div class="vq-header"><div><h2>供应商报价对比</h2><p>按同一交付范围和使用月份，核对含税总费用与工期。</p></div>
   ${frozen?'':`<div class="vq-buttons noPrint">${n?btn('csv','下载对照表')+(!x.rows.some(t=>t.v.demo)?'':btn('clear','移除样例','quiet')):btn('demo','载入虚构样例')}${btn('add','＋ 添加报价','solid',n>=6?'disabled title="最多 6 家"':'')}</div>`}</div>`
 }
 function filters(x,r,frozen){
   if(frozen)return `<p class="vq-settings-plain">${h(x.info)}</p>`;
   return `<div class="vq-setting noPrint"><label>比较范围<select data-vconfig="scope">${opt({first:labels.first,all:labels.all},x.target)}</select></label>
   <label>计费期<select data-vconfig="period">${opt(Object.fromEntries(Array.from({length:60},(_,i)=>[i+1,(i+1)+' 个月'])),x.months)}</select></label><div class="vq-caps">${x.caps.map(s=>`<span>${h(s)}</span>`).join('')}</div></div>
   <p class="vq-print-only">${h(x.info)}</p>`
 }
 function editor(r,v,i){
   const field=(key,label,ph='0.00',numeric='decimal')=>`<label class="vq-${key}">${label}<input type="text" inputmode="${numeric}" data-vfield="${key}" ${key==='name'?'maxlength="24"':'maxlength="18"'} placeholder="${ph}" value="${h(v[key])}"></label>`;
   const stale=!!v.basis&&v.basis!==title(r,v.plan);
   return `<div class="vq-editor noPrint" data-index="${i}">
    <div class="vq-editor-head"><b>编辑报价 ${i+1}${v.demo?'（虚构样例）':''}</b><span>费用按人民币元填写，最多两位小数。没有费用填 0，未确认请留空。</span></div>
    <div class="vq-fields">
      ${field('name','供应商','名称或代号','text')}
      <label class="vq-plan">交付范围<select data-vfield="plan">${opt(labels,v.plan)}</select></label>
      ${field('setup','实施费')}${field('other','其他一次性费用')}${field('monthly','月费')}
      <label class="vq-tax">费用口径<select data-vfield="tax">${opt(taxLabels,v.tax)}</select></label>
      <div class="vq-rate"${v.tax==='exclusive'?'':' hidden'}>${field('taxRate','税率（%）','如 6')}</div>
      ${field('days','工期（工作日）','如 10','numeric')}
    </div>
    <div class="vq-details"><label class="vq-verify"><input type="checkbox" data-vfield="confirmed"${v.confirmed===true&&!stale?' checked':''}${v.plan==='other'?' disabled':''}><span id="vq-accept">${h(scopeTitle(r,v.plan,stale))}</span></label>
    ${btn('done','完成编辑','white')}</div>
    <div id="vq-feedback" aria-live="polite"></div></div>`
 }
 function scopeTitle(r,p,stale=false){
   if(p==='other')return '其他范围仅留档，不参与排序。';
   return (stale?'方案已变更，请重新确认。':'')+'已核对交付内容、验收标准和月费范围'+(p==='first'?'（'+(title(r,p)||'首项试点')+'）':'（含全部三项）');
 }
 function feedback(x,i){
   const t=x.rows.find(o=>o.i===i);
   if(!t)return '';
   const trouble=t.checks.filter(s=>s!=='范围不同'&&s!=='样例不参与实报排序');
   return `<span class="${trouble.length?'vq-alert':''}">${h(trouble.join('，')||'本条信息已填齐')}</span>${t.cost===null?'':`<span>含税合计 <b>${money(t.cost)}</b></span>`}`;
 }
 function results(x,frozen){
   if(!x.rows.length)return '<div class="vq-empty">暂无报价。至少录入两家、确认范围一致后，才会按含税总额排序。最多 6 家。</div>';
   const ranking=x.count>=2;
   const sub=x.rows.filter(t=>t.comparable);
   const message=ranking?`${x.count} 家可比，按含税总额从低到高排列。最高与最低相差 ${money(sub[sub.length-1].cost-sub[0].cost)}。`:
     `当前 ${x.count} 家可比，至少需要两家资料齐全、交付范围相同的供应商。暂不排序。`;
   const columns=['供应商 / 范围',`${x.months} 个月含税合计`,'工作日','预算差额','核对结果'];
   const cell=(i,html,cls='')=>`<div class="vq-cell ${cls}" data-label="${h(columns[i])}">${html}</div>`;
   return `<div class="vq-rank"><strong>${h(message)}</strong><span>${h(x.limit)}</span></div>
    <div class="vq-grid vq-thead">${columns.map(v=>`<span>${h(v)}</span>`).join('')}${frozen?'':'<span class="noPrint">操作</span>'}</div>
    ${x.rows.map(t=>{
      const a=t.plain;
      return `<div class="vq-grid vq-record${t.over||t.slow?' vq-exceed':''}" data-vrow="${t.i}">
        ${cell(0,`<strong>${h(a.name)}</strong><small>${h(a.plan)}</small>`)}
        ${cell(1,`<strong>${h(a.cost)}</strong>`)}
        ${cell(2,h(t.days??'待补全'),t.slow?'vq-alert':'')}
        ${cell(3,h(a.gap),t.over?'vq-alert':'')}
        ${cell(4,h(a.note),t.over||t.slow?'vq-alert':'vq-note')}
        ${frozen?'':`<div class="vq-row-buttons noPrint">${btn('edit:'+t.i,'编辑','link',`aria-label="编辑 ${h(a.name)}"`)}${btn('remove:'+t.i,'移除','quiet',`aria-label="移除 ${h(a.name)}"`)}</div>`}</div>`
    }).join('')}
    <details class="vq-math"${frozen?' open':''}><summary>查看费用明细与计算规则</summary>
      <p>计费期总费用为实施费、其他一次性费用和全部月费之和。未税报价用统一税率对合计计税，四舍五入到分。不同税率请先折为含税价。仅使用供应商填报的费用，不重复加内部估算。</p>
      ${x.rows.map(t=>`<div><b>${h(t.plain.name)}</b><span>实施 ${money(t.setup)} ＋ 其他 ${money(t.other)} ＋ 月费 ${money(t.monthly)} × ${x.months} ${t.v.tax==='exclusive'?'＋ 税费 '+money(t.tax):'（'+h(t.taxText)+'）'} → ${h(t.plain.cost)}</span></div>`).join('')}
    </details>`;
 }
 let currentReport=null;
 function render(r,frozen=false){
   if(!frozen)currentReport=r;
   const x=evaluate(r);
   return `<section id="vendors" class="box vq-panel${frozen?' vq-static':''}">
    ${head(x,frozen)}${x.rows.length?filters(x,r,frozen):''}
    ${frozen?'':'<div id="vq-entry"></div>'}
    <div id="vq-results">${results(x,frozen)}</div></section>`;
 }
 function changed(){if(typeof projectChanged==='function')projectChanged('quote')}
 function mount(i=-1){
   const root=document.getElementById('vendors');
   if(!root)return;
   root.outerHTML=render(currentReport);
   if(i>=0&&vendors[i]){
      const area=document.getElementById('vq-entry');
      area.innerHTML=editor(currentReport,vendors[i],i);
      document.getElementById('vq-feedback').innerHTML=feedback(evaluate(currentReport),i);
      area.querySelector('input').focus({preventScroll:true});
      if(area.getBoundingClientRect().bottom>window.innerHeight||area.getBoundingClientRect().top<75)area.scrollIntoView({block:'center'});
   }
 }
 function csv(r){
    const x=evaluate(r);
    const quote=v=>{
      let s=String(v??'').replace(/[\x00-\x1F]/g,' ');
      if(/^[=+\-@]/.test(s.normalize('NFKC').trimStart()))s="'"+s;
      return '"'+s.replace(/"/g,'""')+'"'
    };
    const table=[['项目','供应商','范围','交付内容','计费月数','实施费（元）','其他一次性费用（元）','月费（元）','税务口径','另计税费（元）','含税合计（元）','工作日','预算差额','核对结果','计算范围']];
    const c=n=>n===null?'待补全':money(n).slice(1).replace(/,/g,'');
    for(const t of x.rows)table.push([r?.name||'未命名项目',t.plain.name,t.plain.plan,title(r,t.v.plan),x.months,c(t.setup),c(t.other),c(t.monthly),t.taxText,t.v.tax==='inclusive'?'已含税':c(t.tax),c(t.cost),t.days??'待补全',t.plain.gap,t.plain.note,x.info]);
    const output='\ufeff'+table.map(z=>z.map(quote).join(',')).join('\r\n')+'\r\n';
    const file=(text(r?.name)||'寻策').replace(/[\/\\:*?"<>|\x00-\x1F]/g,'_').slice(0,60)+'-报价对照-'+x.months+'个月.csv';
    const blob=new Blob([output],{type:'text/csv;charset=utf-8'});
    if(typeof download==='function')download(blob,file);
    else{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
 }
 if(typeof document!=='undefined'){
   document.addEventListener('click',e=>{
     const b=e.target.closest?.('#vendors [data-vq]');
     if(!b||b.disabled)return;
     const [kind,arg]=b.dataset.vq.split(':'),i=Number(arg),r=currentReport;
     if(kind==='csv'){csv(r);if(typeof tell==='function')tell('已生成报价对照表，请查看本机下载列表。');return}
     if(kind==='edit'){mount(i);changed();return}
     if(kind==='done'){mount();changed();return}
     if(kind==='add'&&vendors.length<6){vendors.push(baseRow(scope()));mount(vendors.length-1)}
     else if(kind==='demo'&&!vendors.length){vendors=demoRows(r,scope());mount()}
     else if(kind==='remove'||kind==='clear'){
       if(b.dataset.ask!=='yes'){
          const original=b.textContent;
          b.textContent=kind==='remove'?'确认移除':'确认清空样例';b.dataset.ask='yes';
          setTimeout(()=>{b.textContent=original;delete b.dataset.ask},3800);return
       }
       if(kind==='clear')vendors=vendors.filter(v=>!v.demo);
       else vendors.splice(i,1);
       mount()
     }else return;
     changed()
   });
   function update(e){
     const el=e.target;
     if(!el.closest?.('#vendors [data-vfield],#vendors [data-vconfig]'))return;
     if(el.tagName==='SELECT'||el.type==='checkbox'){if(e.type!=='change')return}
     else if(e.type!=='input')return;
     const key=el.dataset.vfield,setting=el.dataset.vconfig;
     const root=document.getElementById('vendors'),edit=root.querySelector('.vq-editor'),i=Number(edit?.dataset.index),v=vendors[i];
     if(setting==='period'||setting==='scope'){
        vendorSettings[setting]=setting==='period'?Number(el.value):el.value;
        root.querySelector('.vq-print-only').textContent=evaluate(currentReport).info
     }else if(v&&Object.hasOwn(baseRow('first'),key)){
       v[key]=key==='confirmed'?el.checked:el.value;
       if(key==='tax')edit.querySelector('.vq-rate').hidden=v.tax!=='exclusive';
       if(key==='plan'){
          v.confirmed=false;v.basis='';
          const cb=edit.querySelector('[data-vfield=confirmed]');cb.checked=false;cb.disabled=v.plan==='other';
          document.getElementById('vq-accept').textContent=scopeTitle(currentReport,v.plan)
       }
       if(key==='confirmed'){
          v.basis=v.confirmed?title(currentReport,v.plan):'';
          document.getElementById('vq-accept').textContent=scopeTitle(currentReport,v.plan)
       }
     }else return;
     const x=evaluate(currentReport);
     document.getElementById('vq-results').innerHTML=results(x,false);
     if(edit)document.getElementById('vq-feedback').innerHTML=feedback(x,i);
     changed()
   }
   document.addEventListener('input',update);
   document.addEventListener('change',update);
 }
 return {render,summary,mount}
})();

