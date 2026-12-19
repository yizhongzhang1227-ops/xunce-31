
const pendingPrefix='xc6.pending.';
let wTab=crypto.randomUUID(),wSerial=0;
function journalKey(rec){return pendingPrefix+wTab+'.'+rec.id}
function cleanJournal(a,stamp){
 try{
   const key=journalKey(a),s=localStorage.getItem(key);
   if(s&&JSON.parse(s)?.payload?.state?.writeStamp===stamp)localStorage.removeItem(key)
 }catch{}
}
function stashPending(){
 let a=vault.active;
 if(!webMode||!a||!a.lastBody||(!a.dirty&&!a.pending&&!a.failed))return true;
 try{
   const tmp={payload:a.lastBody,base:a.rev,at:Date.now(),tab:wTab};
   localStorage.setItem(journalKey(a),JSON.stringify(tmp));return true
 }catch{return false}
}
async function recoverIncomplete(){
 let entries=[];
 try{
   for(let i=0;i<localStorage.length;i++){
    const k=localStorage.key(i);if(!k?.startsWith(pendingPrefix))continue;
    try{let v=JSON.parse(localStorage.getItem(k));if(v?.payload?.action==='save'&&v.payload.state?.schema===1&&k===pendingPrefix+v.tab+'.'+v.payload.id)entries.push([k,v])}catch{}
   }
 }catch{return}
 if(!entries.length)return;
 entries.sort((x,y)=>x[1].at-y[1].at);
 for(const [key,v] of entries){
   const p=v.payload;
   try{
    const list=await requestStore({action:'list'});
    const m=list.projects.find(t=>t.id===p.id);
    let prev=m?(await requestStore({action:'get',id:p.id})).state:null;
    if(prev?.writeStamp!==p.state.writeStamp){
      const sibling=prev?.writeStamp?.startsWith(v.tab+'.');
      if(sibling&&+prev.writeStamp.split('.')[1]>+p.state.writeStamp.split('.')[1]){
        localStorage.removeItem(key);continue
      }
      if(m&&(m.archived||m.rev!==v.base&&!sibling)){
        p.id=newId();p.title=trim(p.title+' · 恢复副本',80);p.state.titleSet=true;p.rev=0
      }else p.rev=m?.rev||0;
      await requestStore({...p,action:'save',activate:true});
    }
    if(JSON.parse(localStorage.getItem(key))?.payload?.state?.writeStamp===p.state.writeStamp)localStorage.removeItem(key)
   }catch{vault.rescueWarning=true}
 }
}



/* Local project store. Never post project state to the model endpoints. */
const projectDialog=$('projectDialog');
const vault={active:null,open:false,loading:false,list:[],history:[],rows:[],query:'',archived:false,busy:false,sequence:0,screen:'',restored:false};
const newId=()=>crypto.randomUUID(),clone=x=>JSON.parse(JSON.stringify(x)),iso=()=>new Date().toISOString();
const dateShort=(x,sec=false)=>x?new Date(x).toLocaleString('sv-SE',{hour12:false}).replace('T',' ').slice(0,sec?19:16):'—';
const pb=(action,label,cls='white',ic='',attrs='')=>`<button type="button" data-arc="${action}" class="${cls}" ${attrs}>${ic?icon(ic,16):''}${label}</button>`;
const vname=()=>vault.active?.title||answers.name||'未命名诊断';
const anyWork=()=>!!(Object.keys(answers).length||evidenceSources.length||Object.values(draft).some(v=>v)||vendors.length);
let draftTimer=0,bossDraft='',visitY=0;
function rid(){return vault.active?.id}
function newRec(m={}){
 return {id:m.id||newId(),title:m.title||'',rev:m.rev||0,count:m.count||0,updated:m.updated||'',custom:false,mode:'chat',resultKey:'',autoKey:'',generatedAt:'',persisted:'',queued:'',pending:0,ack:null,failed:null,status:'等待输入',saveTime:0,writes:Promise.resolve(true),dirty:false}
}
async function requestStore(payload){
 const body=JSON.stringify(payload);
 if(!webMode)throw Error('请从本机版打开项目档案。');
 let r;
 try{r=await fetch('/archive',{method:'POST',headers:{'Content-Type':'application/json','X-Xunce':'31'},cache:'no-store',body,keepalive:new Blob([body]).size<48000});}
 catch(e){throw Error('无法连接本机档案。请保留页面，启动寻策后重试。')}
 let data;try{data=await r.json()}catch{throw Error('本机服务未返回有效数据，请确认已启动新版。')}
 if(!r.ok||data.error)throw Error(data.error||'档案写入未完成，请保留页面并重试。')
 return data
}
function reportStamp(){
 if(report){
  report.projectLabel=vname();
  report.generatedAt=dateShort(vault.active?.generatedAt||vault.active?.updated||iso(),true);
  report.vendorSummary=vendorSummary(report)
 }
}
function projectRecord(){
 const rec=vault.active;
 if(!rec)return null;
 if(page!=='home')rec.mode=page;
 let q=questions[position]?.[0];
 let value=$('answer')?.value;
 if(page==='chat'&&q&&typeof value==='string'&&value!==(answers[q]||''))draft[q]=value;
 if(page==='report'&&!vault.loading){visitY=Math.round(window.scrollY);rec.vendorEdit=document.querySelector('#vendors .vq-editor')?.dataset.index??''}
 const full=questions.every(([k])=>answers[k]);
 const stable=!!(full&&report&&!evPending&&!evDrafting&&!evErr);
 if(!rec.custom&&answers.name)rec.title=answers.name;
 const info={
   schema:1,titleSet:rec.custom,mode:rec.mode,answers,draft,position,editing,rate,extras,manualLock,isExample,elapsed,
   evidenceSources,borrowed,resolutions,evOverrides,
   aiDraft,reviewText,originText,challengeLog,reviewModel,archivedRun,
   vendors,vendorSettings,vendorEdit:rec.vendorEdit||'',trial:trialHTML.take(),bossDraft,visitY,completed:full&&!!report,
   report:stable?report:null
 };
 return info
}
function contentId(txt){
 let a=2166136261,b=5381;
 for(let i=0;i<txt.length;i++){const n=txt.charCodeAt(i);a=Math.imul(a^n,16777619);b=(Math.imul(b,33)^n)>>>0}
 return 'v6-'+(a>>>0).toString(36)+'-'+b.toString(36)+'-'+txt.length
}
function projection(info){
 return contentId(JSON.stringify([info.answers,info.rate,info.extras,info.manualLock,info.evidenceSources,info.resolutions,info.aiDraft,info.reviewText,info.challengeLog,info.originText,info.reviewModel,info.vendors,info.vendorSettings]))
}
function serial(info,rec){const {report:unused,...core}=info;return contentId(JSON.stringify([core,rec.title,rec.autoKey]))}
function noteState(){
 const a=vault.active;
 const s=$('projectStatus');
 if(s&&a){s.textContent=a.failed?'未保存':a.dirty||a.pending?'保存中…':a.rev?'已保存到本机 '+dateShort(a.updated,true).slice(-8):'输入后自动保存';s.classList.toggle('failed',!!a.failed)}
 if($('projectName'))$('projectName').textContent=vname();
 if($('projectHistory'))$('projectHistory').textContent=`版本对比${a?.count?' · '+a.count:''}`;
 if($('projectProblem')){
  $('projectProblem').innerHTML=a?.failed?`<div class="vFailed">${code(a.failed)}<div>${pb('retry','重试保存','white')}${pb('branch','另存为新项目','white')}</div></div>`:''
 }
}
function topStrip(){
 if(!webMode)return `<div class="vStrip"><span>离线预览　请启动寻策应用以自动保存项目。</span></div>`;
 let rec=vault.active;
 return `<div class="vStrip noPrint"><div><button class="projectPick" data-arc="name" title="修改项目名称"><span id="projectName">${code(vname())}</span>${icon('Pencil',13)}</button><span class="vState" id="projectStatus"></span></div><div>${pb('save','保存版本','quiet','Save')}<button data-arc="history" class="link">${icon('History',16)}<span id="projectHistory">版本对比${rec?.count?' · '+rec.count:''}</span></button></div></div><div id="projectProblem"></div>`
}
function versionLabel(type){
 if(type==='quote')return '供应商报价更新';
 if(type==='rate')return '费用假设调整';
 if(type==='review')return '模型复核';
 if(type==='source')return '核对依据更新';
 if(type==='answer')return '访谈更新';
 if(type==='model')return '模型方案';
 if(type==='question')return '负责人追问';
 return '诊断报告'
}
function enqueueSave(reason='work',manual='',force=false){
 const a=vault.active;
 clearTimeout(draftTimer);
 if(!webMode||!a||vault.loading)return Promise.resolve(true);
 if(!anyWork()&&!a.rev&&!a.pending&&!a.custom){a.dirty=false;noteState();return Promise.resolve(true)}

 const info=projectRecord();
 const digest=projection(info);
 let snapshot;
 if(manual)snapshot={key:'manual-'+newId(),label:manual};
 if(info.report&&digest!==a.autoKey&&(info.vendorEdit===''||manual||!a.autoKey)){
  if(!manual)snapshot={key:digest,label:!a.autoKey?'首次诊断':versionLabel(reason)};
  a.autoKey=digest;a.generatedAt=iso()
 }
 if(snapshot&&!a.generatedAt)a.generatedAt=iso();
 if(info.report)reportStamp();
 const fingerprint=serial(info,a);
 if(!a.failed&&!force&&!manual&&fingerprint===a.queued){a.dirty=false;noteState();return a.writes}
 const stage=info.mode==='chat'?('访谈 '+Object.keys(answers).length+'/10'):(report?.gateTitle||'报告');
 const payload={id:a.id,company:answers.name||'',title:vname(),sector:answers.sector||'',stage,action:'save',activate:true,
  state:clone({...info,writeStamp:wTab+'.'+(++wSerial),autoKey:a.autoKey,generatedAt:a.generatedAt,sessionSeconds:begin?Math.max(0,Math.round((Date.now()-begin)/1000)):0}),snapshot};
 if(snapshot)a.unconfirmed=snapshot;
 if(force&&!snapshot&&a.unconfirmed)payload.snapshot=a.unconfirmed;
 a.lastBody=payload;
 if(a.failed&&!force){a.dirty=true;stashPending();noteState();return Promise.resolve(false)}
 a.queued=fingerprint;a.dirty=false;a.pending++;
 noteState();
 const send=async()=>{
   if(a.failed&&!force){a.pending--;noteState();return false}
   try{
    const data=await requestStore({...payload,rev:a.rev});
    cleanJournal(a,payload.state.writeStamp);a.rev=data.project.rev;a.updated=data.project.updated;a.count=data.project.count;a.failed=null;a.persisted=fingerprint;
    if(payload.snapshot&&a.unconfirmed?.key===payload.snapshot.key)a.unconfirmed=null;
    vault.list=[data.project,...vault.list.filter(x=>x.id!==a.id)];
    if(a===vault.active&&page==='home')renderRecent();
    return true
   }catch(e){
    a.failed=e.message;a.dirty=true;
    if(a===vault.active)tell('未能保存。请保留此页，可重试或另存项目。');
    return false
   }finally{a.pending--;if(a===vault.active)noteState()}
 };
 if(!a.pendingWrite){a.pendingWrite=true;a.writes=send()}else a.writes=a.writes.then(send,send);
 const wait=a.writes;
 wait.finally(()=>{if(wait===a.writes)a.pendingWrite=false});
 return wait
}
function projectChanged(type='draft'){
 if(!webMode||vault.loading||!vault.open||!vault.active)return;
 let rec=vault.active;
 rec.dirty=true;if(['answer','source','rate','model','review','question','quote'].includes(type))rec.intent=type;
 clearTimeout(draftTimer);
 noteState();
 draftTimer=setTimeout(()=>{if(vault.active===rec)enqueueSave(rec.intent||type)},type==='draft'||type==='trial'?240:type==='quote'?380:20)
}
async function safeToSwitch(){
 if(!vault.active||!webMode)return true;
 const previous=vault.active;
 while(previous===vault.active){
  const good=await enqueueSave(previous.intent||'switch');
  if(!good||previous.failed){tell('记录未能保存，请重试或另存项目。');return false}
  if(!previous.pending&&!previous.dirty)return true;
 }
 return false
}
function prepareNew(){
 clearTimeout(draftTimer);vault.active=newRec();visitY=0;bossDraft='';
 resetVendors();manualLock=false;rate={low:150,high:225,custom:false}
}
async function startSeparate(act){
 if(vault.busy||vault.loading)return;
 vault.busy=true;
 try{
  if(!await safeToSwitch())return;
  if(projectDialog.open)projectDialog.close();
  prepareNew();act();projectChanged('new')
 }finally{vault.busy=false}
}
function persistNow(){
 if(!webMode||vault.loading||!vault.active||page==='home'&&!vault.active.dirty)return;
 enqueueSave(vault.active.intent||'hide');stashPending()
}
window.addEventListener('pagehide',persistNow);
document.addEventListener('visibilitychange',()=>{if(document.hidden)persistNow()});
window.addEventListener('beforeunload',e=>{if(webMode&&vault.active){persistNow();if(vault.active.failed||!stashPending()){e.preventDefault();e.returnValue=''}}});
document.addEventListener('input',e=>{
 if(e.target.id==='answer')projectChanged('draft');
 if(e.target.id==='bossQ'){bossDraft=e.target.value;projectChanged('draft')}
 if(e.target.hasAttribute('data-tq'))projectChanged('trial')
});
document.addEventListener('click',e=>{if(e.target.closest('[data-trial]'))projectChanged('trial')});
function hydrate(data,asCopy=false){
 let s=data.state;
 if(!s||s.schema!==1||!s.answers||typeof s.answers!=='object')throw Error('项目格式与当前版本不符。');
 vault.loading=true;clearTimeout(draftTimer);
 try{
  wipeProof();resetAdvice();resetVendors();trialHTML.reset();
  const rec=vault.active=newRec(asCopy?{}:data.project);
  rec.title=asCopy?trim((data.project.title||s.answers.name||'诊断')+' · 副本',60):data.project.title;
  rec.custom=asCopy||!!s.titleSet;
  rec.mode=s.mode==='report'?'report':'chat';
  answers=s.answers;draft=s.draft||{};position=Number.isInteger(s.position)&&s.position>=0&&s.position<questions.length?s.position:0;editing=!!s.editing;
  extras=s.extras??null;rate=s.rate||{low:150,high:225,custom:false};manualLock=!!s.manualLock;isExample=s.isExample||'';
  elapsed=s.elapsed||'';begin=Date.now()-1000*(s.sessionSeconds||0);lastSaved=false;
  evidenceSources=s.evidenceSources||[];borrowed=s.borrowed||{};resolutions=s.resolutions||{};evOverrides=s.evOverrides||{};
  aiDraft=s.aiDraft||null;reviewText=s.reviewText||'';originText=s.originText||'';challengeLog=s.challengeLog||[];reviewModel=s.reviewModel||'';archivedRun=!!s.archivedRun;
  vendors=s.vendors||[];vendorSettings=s.vendorSettings||vendorSettings;trialHTML.resume(s.trial);
  bossDraft=s.bossDraft||'';visitY=s.visitY||0;
  rec.generatedAt=s.generatedAt||'';rec.autoKey=asCopy?'':(s.autoKey||'');
  report=s.completed?s.report||null:null;rec.vendorEdit=s.vendorEdit??'';rec.restoreY=visitY;
  if(s.completed&&questions.every(([k])=>answers[k])&&rec.mode==='report'){showReport()}
  else{if(!editing&&answers[questions[position][0]]){let next=questions.findIndex(([k])=>!answers[k]);if(next>=0)position=next;else editing=true}chat()}
  rec.queued=asCopy?'':serial(projectRecord(),rec);
  noteState()
 }finally{vault.loading=false}
 if(asCopy)projectChanged('copy')
}
async function refreshList(){
 let data=await requestStore({action:'list'});vault.list=data.projects;return data.lastId
}
async function openSaved(id,auto=false){
 if(!auto&&!(await safeToSwitch()))return;
 let data=await requestStore({action:'get',id});
 if(data.project.archived)throw Error('请先从已归档列表恢复项目。');
 if(!auto)await requestStore({action:'active',id});
 if(projectDialog.open)projectDialog.close();
 hydrate(data);
 if(auto)tell('已接续 '+trim(vname(),32))
}
async function boot(){
 vault.open=true;connectModel();
 if(!webMode){home();return}
 vault.loading=true;
 try{
   await recoverIncomplete();const last=await refreshList();vault.loading=false;if(vault.rescueWarning)tell('有待恢复的修改暂未保存，请检查本机项目库。');
   if(location.hash==='#verify'){window.history.replaceState({},'',location.pathname);startProofDemo();return}
   if(last&&vault.list.some(p=>p.id===last&&!p.archived)){await openSaved(last,true);return}
   home()
 }catch(e){vault.loading=false;home();tell('档案暂不可用，点击「项目档案」重试。')}
 finally{vault.loading=false}
}


function renderRecent(){
 const host=$('recentProjects');if(!host)return;
 const rows=vault.list.filter(x=>!x.archived);const group=rows.slice(0,3);
 host.innerHTML=`<section class="box vRecent"><div class="between"><h3>最近项目</h3><div class="row">${pb('all','全部档案 '+icon('ChevronRight',15),'link')}</div></div>
 ${group.length?group.map(x=>`<div class="pShort"><div><b>${code(x.title)}</b><small>${code(x.sector||'未填写行业')}　·　${dateShort(x.updated)}</small></div><span class="pTag">${code(x.stage)}</span>${pb('history:'+x.id,`${x.count} 个版本`,'quiet','History')}${pb('open:'+x.id,'继续'+icon('ArrowRight',15),'link')}</div>`).join(''):'<p>从「新建诊断」开始。输入后自动保存到本机，重开应用可接着填写。</p>'}
 </section>`;
}
function archiveHeader(){
 return webMode?`<div id="recentProjects"></div>`:''
}
function arcOpen(title,sub,html,wide=false){
 vault.sequence++;
 projectDialog.className=wide?'wideArc':'';
 projectDialog.innerHTML=`<div class="arcHead between"><div><h2>${code(title)}</h2><p>${code(sub)}</p></div><ui-appearance></ui-appearance>${pb('close','','quiet','X','aria-label="关闭"')}</div><div class="arcBody">${html}</div>`;
 if(!projectDialog.open)projectDialog.showModal();projectDialog.scrollTop=0
}
function drawRows(){
 const el=$('arcRows');if(!el)return;
 const q=vault.query.trim().toLowerCase();
 const rows=vault.list.filter(t=>t.archived===vault.archived&&[t.title,t.sector,t.company].join(' ').toLowerCase().includes(q));
 const group=new Map();for(const item of rows){const n=item.company||'尚未填写企业';if(!group.has(n))group.set(n,[]);group.get(n).push(item)}
 el.innerHTML=`<div class="countLine">${group.size} 家企业　/　${rows.length} 个项目</div>`+
  ([...group].map(([firm,arr])=>`<section class="pGroup"><div class="firmLine">${icon('Building2',16)}${code(firm)}<span>${arr.length} 个项目</span></div>
  ${arr.map(p=>`<div class="savedRow"><div><b>${code(p.title)}</b>${p.id===rid()?'<span class="usingNow">当前项目</span>':''}<small>${code(p.sector||'行业未填')}　·　${dateShort(p.updated)}　·　${code(p.stage)}</small></div>
  <div class="row">${pb('history:'+p.id,p.count+' 个版本','quiet','History')}${p.archived?pb('restore:'+p.id,'恢复项目','white'):pb('hide:'+p.id,'归档','quiet')+pb('open:'+p.id,'继续','solid')}</div></div>`).join('')}</section>`).join('')||`<p class="vEmpty">${q?'没有符合条件的企业或项目。':vault.archived?'暂无归档项目。':'暂无本机项目，输入第一项访谈回答即可建档。'}</p>`);
}
async function browseProjects(reload=true){
 if(!webMode)return openLocal();
 if(reload&&!await safeToSwitch())return;
 await refreshList();
 arcOpen('企业项目档案','仅保存在当前电脑的用户账户内。可按企业名称、行业或项目名查找。',`
 <div class="arcTabs"><div>${pb('live','进行中',vault.archived?'quiet':'isOn')}${pb('past','已归档',vault.archived?'isOn':'quiet')}</div>${pb('new','新建诊断','solid','Plus')}</div>
 <div class="arcFilter">${icon('Search',18)}<input id="arcSearch" autocomplete="off" aria-label="搜索项目" placeholder="搜索企业、项目或行业" value="${code(vault.query)}"></div><div id="arcRows"></div>
 <div class="vPrivacy">本机记录包含回答、资料摘录、核对依据、已生成的方案及报价。原始附件不入库。归档后仍可恢复。请仅在本人电脑上保存获准使用的资料。</div>`,true);
 drawRows();$('arcSearch').oninput=e=>{vault.query=e.target.value;drawRows()}
}
function localForm(kind){
 const naming=kind==='name';
 if(!anyWork()&&!vault.active?.rev&&!naming)return tell('请先填写访谈内容。');
 arcOpen(naming?'项目名称':'保存诊断版本',naming?'同一家企业可以建立多个项目。':'保留此刻的诊断结果与报价，之后可以与其他版本对比。',
 `<label class="arcLabel">${naming?'项目名':'版本说明'}<input id="arcInput" maxlength="60" value="${code(naming?vname():'')}" placeholder="${naming?'例如，工业泵询价一期':'例如，财务确认预算后'}"></label><div class="rightArc">${pb('close','取消','white')}${pb(naming?'rename':'snap',naming?'保存名称':'保存版本','solid')}</div>`);
 $('arcInput').focus();$('arcInput').select();$('arcInput').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)projectDialog.querySelector('.solid').click()}
}
function versionName(v,i){return `V${vault.history.length-i}　${v.label}　${dateShort(v.created,true)}`}
function versionChoices(pos){
 return vault.history.map((v,i)=>`<option value="${i}" ${i===pos?'selected':''}>${code(versionName(v,i))}</option>`).join('')
}
const numericMoney=n=>n==null?'未填写':'¥'+fmt(n);
function budgetRoom(r){
 const cap=Math.min(r.caps.budget??Infinity,r.caps.firstBudget??Infinity);
 return cap===r.ceiling?'正好用满':(r.ceiling>cap?'超出 ':'剩余 ')+numericMoney(Math.abs(r.ceiling-cap))
}
function describeState(s){
 let r=s.report,z=r?.agents?.[0],a=s.answers||{},c=r?.caps,rows=r?.vendorSummary?.rows||[];
 return [
 ['决策',r?.gateTitle||'访谈中'],['报价与预算',r&&r.caps&&(r.caps.firstBudget!=null||r.caps.budget!=null)?budgetRoom(r):'待核实'],['首选方案',z?.title],['首项上限（含已填其他费用）',r?numericMoney(r.ceiling):''],['总预算',r?numericMoney(c?.budget):''],['首项预算',r?numericMoney(c?.firstBudget):''],['工期限制',c?.days==null?'未填写':c.days+' 个工作日'],
 ['首项工期',z?.duration],['首项人工费',z?.cost],['首期其他费用上限',numericMoney(s.extras)],['费用假设',`每小时 ${s.rate.low}–${s.rate.high} 元`],
 ['三项实施人工费',r?.total],['三项串行工期',r?.duration],['决策理由',r?.decision?.verdict],['核对信息',r?.evidence?.summary||'未附来源'],['核实依据',Object.values(s.resolutions||{}).map(v=>v.note).join('。')],['来源清单',s.evidenceSources?.map(v=>v.label).join('、')],['核对差异',r?.evidence?.items?.filter(t=>t.status!=='取值相符').map(t=>t.label+'　'+t.status+'　'+t.detail).join('\n')],
 ['报价范围',rows.length?r.vendorSummary.scope:'暂无报价'],['报价对照',rows.map(t=>`${t.name}　${t.plan}　${t.cost}　${t.duration}　${t.gap}　${t.note}`).join('\n')],
 ['费用构成',(s.vendors||[]).map(v=>`${v.name||'待命名'}　实施 ${v.setup||'未填'}，一次性 ${v.other||'未填'}，月费 ${v.monthly||'未填'}，${v.tax==='inclusive'?'含税':v.tax==='exclusive'?'另加税 '+(v.taxRate||'未填')+'%':'税费未填'}`).join('\n')],
 ...questions.map(([k],i)=>[keys[i],(k==='flow'?labels[a[k]]:a[k])||'']),['未发送的草稿',Object.entries(s.draft||{}).filter(([k,v])=>v!==a[k]&&v).map(([k,v])=>v).join('\n')],
 ...[0,1,2].map(i=>['方案 '+(i+1),r?.agents?.[i]?[r.agents[i].title,r.agents[i].duration,r.agents[i].cost,r.agents[i].kpi].join('\n'):'']),
 ['生成方式',r?.decision?.source],['复核意见',s.reviewText],['负责人问答',s.challengeLog?.map(t=>t.q+'\n'+t.a).join('\n')]
 ].map(([k,v])=>[k,v||'—'])
}
function compareLine(x,y){
 if(!x.report||!y.report)return '访谈草稿也可以对照。空白表示当时尚未提供。';
 const a=x.report,b=y.report,delta=b.ceiling-a.ceiling,dt=b.agents[0].h-a.agents[0].h,db=b.caps.budget!=null&&a.caps.budget!=null?b.caps.budget-a.caps.budget:null;
 return `总预算${db==null?'缺少可比值':db===0?'未变':(db>0?'增加 ':'减少 ')+'¥'+fmt(Math.abs(db))}，首项费用上限${!delta?'未变':(delta>0?'增加 ':'减少 ')+'¥'+fmt(Math.abs(delta))}，工期上限${dt===0?'未变':(dt>0?'增加 ':'减少 ')+Math.abs(dt)+' 天'}。`+(a.agents[0].title!==b.agents[0].title?'首选方案已改变，请先核实范围。':'')
}
async function refreshDiff(){
 let ref=++vault.sequence;vault.rows=[];$('comparison').textContent='正在读取所选版本…';
 let l=Number($('arcL').value),r=Number($('arcR').value),records=vault.history;
 const getVersion=i=>requestStore({action:'version',id:vault.historyProject.id,versionId:records[i].id});
 const [x,y]=await Promise.all([getVersion(l),getVersion(r)]);
 if(vault.sequence!==ref||!projectDialog.open||!$('comparison'))return;
 vault.rows=[x,y];
 const before=describeState(x.state),after=describeState(y.state);
 const compared=before.map(([title,val],i)=>[title,val,after[i][1],val!==after[i][1]]);
 const changes=compared.filter(t=>t[3]).length;
 const isOne=records.length===1;
 const v=(i)=>'V'+(records.length-i);
 const frozen=isOne||l===r;
 $('comparison').innerHTML=`<div class="vcInfo"><b>${frozen?'查看 '+v(l):changes+' 项变化'}</b><span>${code(frozen?'已保存的本机诊断记录。':compareLine(x.state,y.state))}</span></div>
 <div class="rightArc">${!frozen?`<label><input id="onlyChanges" type="checkbox" ${vault.diffs&&changes?'checked':''}> 只看变化</label>`:''}${y.state.report?pb('historicPDF','下载 '+v(r)+' 报告','white','FileDown'):''}${pb('copyversion:1','从 '+v(r)+' 新建副本','white','Copy')}${pb('diffdownload','导出对照','white','Download')}</div>
 <div id="diffGrid" class="${frozen?'oneVersion':''}"><div class="vdRow vdHead"><b>字段</b>${frozen?'':`<b>${v(l)}　${code(records[l].label)}</b>`}<b>${v(r)}　${code(records[r].label)}</b></div>
 ${compared.map(([k,a,b,changed])=>`<div class="vdRow ${changed?'changed':'same'}"><b>${code(k)}</b>${frozen?'':`<span>${code(a)}</span>`}<span>${code(b)}</span></div>`).join('')}</div>`;
 const cb=$('onlyChanges');
 if(cb){const apply=()=>{$('diffGrid').classList.toggle('hideSame',cb.checked)};cb.onchange=()=>{vault.diffs=cb.checked;apply()};apply()}
}
async function versionPicker(id){
 if(!await safeToSwitch())return;
 let target=id||rid();if(!target||!vault.active?.rev&&!id)return tell('先填写内容再保存版本。');
 await refreshList();
 const m=vault.list.find(v=>v.id===target);
 if(!m)throw Error('未找到本机项目，请重新选择。');
 vault.historyProject=m;vault.history=(await requestStore({action:'versions',id:target})).versions;vault.diffs=true;
 const n=vault.history.length;
 arcOpen('历史诊断对比',m.title+'　·　'+n+' 个版本',`<div class="between rightArc">${pb('all','项目档案','quiet','ArrowLeft')}${target===rid()&&anyWork()?pb('save','保存当前版本','solid','Save'):''}</div>`+
 (n?`<div class="pairSelectors ${n===1?'one':''}"><label ${n===1?'hidden':''}>基准版本<select id="arcL">${versionChoices(n>1?1:0)}</select></label><label>${n===1?'已保存版本':'对照版本'}<select id="arcR">${versionChoices(0)}</select></label></div><div id="comparison">读取记录…</div>`:'<p class="vEmpty">尚未保存版本。可以在访谈中保存草稿版本，完整报告生成时也会自动存版。</p>'),true);
 if(n){$('arcL').onchange=$('arcR').onchange=()=>refreshDiff().catch(e=>tell(e.message));await refreshDiff()}
}
function downloadDiff(){
 let pairs=vault.rows.map(r=>describeState(r.state)), file='企业诊断对比';
 const data=[[file,...vault.rows.map(r=>r.version.label+' '+dateShort(r.version.created,true))],...pairs[0].map(([k,v],i)=>[k,v,pairs[1][i][1]])];
 let csv=data.map(row=>row.map(v=>{v=String(v);return '"'+(/^\s*[-@=+]/.test(v)?"'":'')+v.replace(/"/g,'""')+'"'}).join(',')).join('\r\n');
 download(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}),'寻策-版本对比-'+dateText()+'.csv')
}
async function archiveClick(cmd){
 const [kind,id]=cmd.split(':');
 switch(kind){
 case 'close':projectDialog.close();break;
 case 'all':vault.query='';vault.archived=false;await browseProjects();break;
 case 'live':case 'past':vault.archived=kind==='past';vault.query='';await browseProjects(false);break;
 case 'new':await startSeparate(()=>initCase('',false));break;
 case 'name':case 'save':if(!vault.active)return;localForm(kind);break;
 case 'snap':case 'rename':{
  const title=$('arcInput').value.trim();if(!title){$('arcInput').focus();$('arcInput').placeholder='请填写名称或说明';return}
  if(kind==='rename'){vault.active.title=title;vault.active.custom=true}
  let ok=await enqueueSave(kind,kind==='snap'?title:'');if(!ok)throw Error(vault.active?.failed||'此刻暂时无法保存。');
  projectDialog.close();noteState();tell(kind==='snap'?'已保留独立版本。':'已更新项目名称。');break}
 case 'history':await versionPicker(id);break;
 case 'diffdownload':if(vault.rows.length===2)downloadDiff();break;
 case 'historicPDF':{
  const doc=vault.rows[1]?.state?.report;if(!doc)return;
  const v=clone(doc);
  v.generatedAt=dateShort(vault.rows[1].version.created,true);
  const blob=await makePDF(v);download(blob,'寻策-历史报告-'+v.generatedAt.replaceAll(':','-')+'.pdf');break
 }
 case 'copyversion':{
   if(!await safeToSwitch())return;
   const data=vault.rows[Number(id)];if(!data)return;
   projectDialog.close();hydrate({state:clone(data.state),project:vault.historyProject},true);await enqueueSave('copy','基于历史版本创建');break}
 case 'open':await openSaved(id);break;
 case 'restore':case 'hide':{
   if(!await safeToSwitch())return;
   const found=vault.list.find(v=>v.id===id);if(!found)return;
   await requestStore({action:'archive',id,rev:found.rev,archived:kind==='hide'});
   if(kind==='hide'&&id===rid()){
    clearTimeout(draftTimer);vault.active=null;wipeProof();resetAdvice();resetVendors();trialHTML.reset();answers={};draft={};report=null;position=0;begin=0;elapsed='';isExample='';editing=false;
    home()
   }
   await browseProjects(false);if(page==='home')renderRecent();break}
 case 'retry':if(await enqueueSave('retry','',true))tell('项目已保存。');break;
 case 'branch':{
   const prior=vault.active;if(!prior)return;try{localStorage.removeItem(journalKey(prior))}catch{}const newTitle=trim(vname()+' · 副本',60);
   vault.active=newRec({title:newTitle});vault.active.custom=true;vault.active.mode=prior.mode;
   if(await enqueueSave('branch','冲突副本',true)){noteState();tell('已另存为新项目，原记录保留。')}break}
 }
}
projectDialog.addEventListener('close',()=>{if(!projectDialog.open)vault.sequence++});
document.addEventListener('click',async e=>{
 const el=e.target.closest('button[data-arc]');if(!el||el.disabled)return;
 el.disabled=true;
 try{await archiveClick(el.dataset.arc)}
 catch(error){if(projectDialog.open){let line=$('arcError');if(!line){line=document.createElement('div');line.id='arcError';line.className='vFailed';projectDialog.querySelector('.arcBody').prepend(line)}line.textContent=error.message}else tell(error.message)}
 finally{el.disabled=false}
});

