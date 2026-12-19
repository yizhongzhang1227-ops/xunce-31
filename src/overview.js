
function orderEvidence(row){
 const rank={name:0,budget:1,firstBudget:2,days:3,erp:4,team:5,stores:6,volume:7,sector:8};
 const tier={conflict:0,review:0,resolved:2,match:3,single:4};
 return (tier[statusFor(row)]??5)*100+(rank[row.key]??9);
}
function evMark(o){
 const raw=String(o.quote||o.value||''), val=String(o.value||''),pos=raw.indexOf(val);
 return pos<0||!val?code(raw):code(raw.slice(0,pos))+'<mark>'+code(val)+'</mark>'+code(raw.slice(pos+val.length));
}
function evCell(o,k){
 const vals=o.entries.filter(v=>v.kind===k);
 const entries=[...new Set(vals.map(item=>item.value))];
 const source=vals.find(item=>item.loc==='由同份资料预填');
 return `<span class="evDatum" data-title="${({chat:'访谈',upload:'客户文件',public:'公开资料'})[k]}">${entries.length?entries.map(v=>code(trim(v,46))).join('<br>')+(source?'<small>来自预填</small>':''):'<span class="missing">—</span>'}</span>`;
}
function evMatrix(){
 const rows=evList(15);
 if(!rows.length)return '';
 return `<div class="matrixWrap"><div class="emTitle"><h3>逐项核对</h3><span>选择一行查看原句与来源</span></div><div class="emHeader"><span>字段</span><span>访谈回答</span><span>客户文件</span><span>公开资料</span><span>状态</span><span></span></div>
 <div class="evRows">${rows.map(o=>evButton('detail:'+o.key,`<b>${code(o.label)}</b>${['chat','upload','public'].map(k=>evCell(o,k)).join('')}${tag(o)}${icon('ChevronRight',15)}`,'emRow '+statusFor(o))).join('')}</div></div>`
}
function signOwner(key){
 return {name:'项目负责人',budget:'财务负责人',firstBudget:'财务负责人',days:'项目经理',erp:'系统管理员',team:'人事负责人',sector:'业务负责人',volume:'运营负责人',stores:'区域负责人'}[key]||'经办人'
}
function queueSummary(){
 let wait=evLeft();
 if(!wait.length)return '';
 const first=wait[0];
 return `<div class="evQueue"><div><strong>先核对${code(first.label)}</strong><p>${code(first.prompt)}</p></div>${evButton('detail:'+first.key,'查看原文'+icon('ArrowRight',15),'white')}</div>`
}
function compareBudget(r,i){
 const c=r.caps;
 const top=i===0?(c.firstBudget==null?c.budget:c.budget==null?c.firstBudget:Math.min(c.firstBudget,c.budget)):c.budget;
 const a=r.agents[i],cost=a.h*r.ratePlan.high*8+(i===0?r.extras??0:0);
 return {cost,top,delta:top==null?null:top-cost,spare:c.days==null?null:c.days-a.h};
}
function difference(n,large=false){
 if(n==null)return '<span class="noInfo">未给上限</span>';
 return `<span class="${n<0?'over':n===0?'equal':'within'}">${n===0?'刚好用满':(n<0?'超出 ':'剩余 ')+'¥'+fmt(Math.abs(n))}</span>`
}
function decisionTop(r,frozen){
 const a=r.agents[0],b=compareBudget(r,0),unresolved=r.evidence&&evLeft().length?evLeft()[0]:null;
 const t=unresolved?'先核对'+unresolved.label:!a.fits?'暂缓立项':(b.top==null||b.spare==null)?'补齐试点条件':r.extras==null?'待确认其他费用':'可评估首项试点';
 const intent=unresolved||!a.fits?'caution':'ok';
 let next=unresolved?'建议由'+signOwner(unresolved.key)+'复核。'+unresolved.prompt:!a.fits?'缩小首期实施范围或更新限制，再决定是否立项。':!r.caps.days||b.top==null?'请确认首期可用预算、完成期限和资料权限。':r.extras==null?'尚未计入税费、部署与用量成本，核清全包价后再签约。':'由业务和财务核准范围与全包价，先用一笔授权样单验证。';
 if(evPending||evErr){next='来源尚未核对完成，数据暂作试算。'}
 const intentText=evPending||evErr?'待核对资料':t;
 const act=frozen?'':evErr?evButton('retry','重新核对','white'):evPending?'':unresolved?evButton('detail:'+unresolved.key,'核对'+unresolved.label+icon('ArrowRight',15),'solid'):!a.fits||b.top==null||b.spare==null?button('constraints','修改限制','Pencil','white'):button('settings','确认其他费用','SlidersHorizontal','white');
 const width=100*(b.cost/Math.max(1,b.top||0,b.cost)),boundary=100*Math.min(1,(b.top??0)/Math.max(b.cost,1));
 return `<section class="brief5 ${intent}"><div class="choice"><div><span class="miniTitle">首项建议</span><strong>${code(a.title)}</strong></div><h2>${code(intentText)}</h2><p>${code(next)}</p>${act}</div>
 ${budgetScenarios(r,b)||`<div class="exposure"><div class="between"><span class="miniTitle">首项${r.extras===null?'人工费':'预计总费用'}上限</span>${difference(b.delta,true)}</div>
 <div class="fig"><strong>¥${fmt(b.cost)}</strong> ${b.top!==null?`<span> / 预算 ¥${fmt(b.top)}</span>`:''}</div>
 ${b.top!=null?`<div class="benchmark"><div style="width:${width}%"></div>${b.delta<0?`<i style="left:${boundary}%"></i>`:''}</div>`:''}
 <div class="timeLine"><span>工期 ${a.n}–${a.h} 个工作日</span><b>${b.spare==null?'期限未定':b.spare<0?'超期 '+(-b.spare)+' 天':b.spare===0?'无时间余量':'余 '+b.spare+' 个工作日'}</b></div></div>`}</section>`
}
function candidates(r,frozen){
 return `<article class="box ledger" id="options5"><div class="between"><h2>试点方案对照</h2>${frozen?'':button('cost','人日明细'+icon('ArrowDown',15),'','link')}</div>
 <p>${evLeft().length?'以下按访谈试算，资料仍有分歧。':'按上限逐项核算。'}首项同时受首项和总预算限制。${r.extras==null?'目前只计实施人工。':'首项预算差额已计其他费用 ¥'+fmt(r.extras)+'。'}</p>
 <div class="cand head"><span>候选方案</span><span>工期 / 工作日</span><span>实施人工费</span><span>预算差额</span><span>工期余量</span><span></span></div>
 ${r.agents.map((g,i)=>{
 const b=compareBudget(r,i);
 return `<div class="cand"><div class="agent"><small>0${i+1}</small>${code(g.title)}</div><div data-col="工期">${g.n}–${g.h} 天</div><div data-col="人工费">${code(g.cost)}</div><div data-col="预算差额">${difference(b.delta)}</div><div data-col="工期余量" class="${b.spare<0?'over':''}">${b.spare==null?'未给期限':b.spare<0?'超 '+(-b.spare)+' 天':b.spare+' 天'}</div><a href="#plan${i}" class="toPlan">看做法${frozen?' ↘':icon('ArrowUpRight',14)}</a></div>`
 }).join('')}</article>`
}
function reportNavigation(r){
 const items=[['options5','方案对照'],['vendors','供应商报价'],['proof5','来源核对'],['decision5','负责人决策'],...(r.flow==='industrial'&&typeof trialHTML==='function'?[['trialPanel','首单试跑']]:[]),['costing','核算表'],['questions','追问']];
 return `<div class="reportTabs noPrint">${items.map(([id,title])=>`<a href="#${id}">${title}</a>`).join('')}</div>`
}
let localAlive=null;
function indicateHealth(ok){
 localAlive=ok;const flag=$('onlineLabel');
 if(flag){flag.textContent=ok?'本机服务在线':'正在重连';flag.parentElement.classList.toggle('lost',!ok)}
 let note=$('connectionAlert');if(ok){note?.remove();return}
 if(!note){note=document.createElement('div');note.id='connectionAlert';note.setAttribute('role','status');note.textContent='本机服务暂未连接，正在重试。请先保留本页。若菜单栏没有寻策图标，请双击「寻策.app」。';document.body.insertBefore(note,$('app'))}
}
let healthPending=false;
async function checkHost(){
 if(!webMode||healthPending||document.hidden)return;
 healthPending=true;const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),2300);
 try{
  const res=await fetch('/status',{cache:'no-store',signal:controller.signal});
  const info=await res.json();const ok=info.app==='xunce-31-v6';
  const wasDown=localAlive===false;online=ok&&info.ready;shownStatus=true;indicateHealth(ok);
  if(ok&&wasDown&&vault?.active?.failed&&!vault.active.failed.includes('其他窗口'))enqueueSave('reconnect','',true);if(ok&&wasDown&&currentEvidence()&&evErr){evRendered='';initProofView()}
 }catch{online=false;indicateHealth(false)}
 finally{clearTimeout(timer);healthPending=false}
}
if(webMode){setInterval(checkHost,6000);window.addEventListener('online',checkHost);document.addEventListener('visibilitychange',checkHost)}


function budgetScenarios(r,b){
 const row=evLeft().find(x=>x.key==='budget'&&x.status==='conflict');
 if(!row||r.caps.budget==null||r.caps.firstBudget!=null||evPending||evErr)return '';
 const files=row.entries.filter(e=>e.kind==='upload');const choices=[];
 for(let f of files){
  const raw=String(f.value).normalize('NFKC').replace(/[\s,]/g,'');
  const m=raw.match(/^(?:人民币|¥)?(\d+(?:\.\d{1,2})?)(万|千)?(?:元|圆|元整)?$/);
  if(!m)continue;
  const amount=Math.round(+m[1]*(m[2]==='万'?10000:m[2]==='千'?1000:1));
  if(!Number.isSafeInteger(amount)||amount===r.caps.budget)continue;
  if(!choices.some(o=>o.amount===amount))choices.push({amount,ref:sourceName(f)})
 }
 if(!choices.length)return '';
 const range=Math.max(1,r.caps.budget,...choices.map(o=>o.amount),b.cost);
 return `<div class="exposure dual"><div class="between"><span class="miniTitle">首项${r.extras===null?'人工费':'费用'}上限</span><b>¥${fmt(b.cost)}</b></div>
 ${[{ref:'访谈',amount:r.caps.budget},...choices].slice(0,3).map(v=>`<div class="scenario"><div><span>${code(v.ref)}　¥${fmt(v.amount)}</span>${difference(v.amount-b.cost)}</div><div class="scale5"><i style="width:${100*v.amount/range}%"></i><b style="left:${Math.min(99.85,100*b.cost/range)}%"></b></div></div>`).join('')}
 <small>灰线为费用上限，蓝条为各方预算。差异待确认。</small></div>`
}

