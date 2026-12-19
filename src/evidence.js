
const evBox=$('sourcesBox'),evFields={name:'企业名称',sector:'所属行业',team:'员工人数',stores:'门店数量',volume:'月均单量',budget:'总预算',firstBudget:'首项预算上限',days:'试点工期',erp:'ERP 权限'},evNames={public:'公开资料',upload:'客户文件',chat:'访谈回答'},evStates={match:'取值相符',single:'单方信息',conflict:'不一致',review:'口径待核',resolved:'人工确认'};
const evMap={name:'name',team:'team',stores:'team',volume:'volume',sector:'sector',days:'limit',budget:'limit',firstBudget:'limit',erp:'tools'};
let evidenceSources=[],comparisons=[],resolutions={},borrowed={},evTimer=0,evSeq=0,evRun=0,evPage='list',evErr='',evPending=false,evFlag=false,evFocus='',evRendered='',evPreview=null,evPick=[],evLookupName='',evInProgress=false,evHint='',evOverrides={},evDrafting=false,evPublicPending=null;
const evButton=(act,txt,sty='white',disabled=false)=>`<button type="button" data-ev="${act}" class="${sty}" ${disabled?'disabled':''}>${txt}</button>`;
const currentEvidence=()=>!!evidenceSources.length;
const evSource=id=>evidenceSources.find(s=>s.id===id);
const evLeft=()=>evList(15).filter(a=>['conflict','review'].includes(a.status)&&(!resolutions[a.key]||resolutions[a.key].sig!==evKey(a)));
const proofLock=()=>evidenceSources.some(s=>s.lock);
function isLocked(){
 const v=$('answer')?.value||'';
 return manualLock||proofLock()||limitsFor(answers).blocked||parseLimits(v).blocked
}
function wipeProof(){
 evidenceSources=[];comparisons=[];resolutions={};borrowed={};evOverrides={};evLookupName='';evSeq++;evRun++;evRendered='';evErr='';evPending=false;evDrafting=false;evPreview=null;evPick=[];evHint='';evInProgress=false;evPublicPending?.abort();clearTimeout(evTimer);if(evBox.open)evBox.close()
}
function clearBorrowed(k,v){if(borrowed[k]?.value!==v)delete borrowed[k];if(evOverrides[k]?.value===v)borrowed[k]=evOverrides[k];delete evOverrides[k]}
const demoEntry=()=>`<div class="evStart"><div><span class="tile">${icon('ScanText',24)}</span><div><h3>三方核对演示</h3><p>公开介绍、客户文件和访谈说法不一。看看哪几项会影响试点。</p></div></div>${webMode?evButton('demo','开始核对 '+icon('ArrowRight',16),'solid'):button('connect','打开本机访谈','ArrowUpRight','solid')}</div>`;
function demoSnapshot(){
 return [
 {id:'sample-public',kind:'public',method:'虚构公开页演练',label:'澄野工业泵业 · 模拟官网',time:dateText(),url:'',facts:[
 ['name','澄野工业泵业','企业名称为澄野工业泵业。'],['team','80 人','公司现有员工 80 人。'],['sector','工业泵定制与销售','主营业务为工业泵定制与销售。']
 ].map(([key,value,quote],i)=>({key,value,quote,loc:'模拟简介第 '+(i+1)+' 行'}))},
 {id:'sample-upload',kind:'upload',method:'虚构文件演练',label:'试点需求确认单（模拟）',time:dateText(),url:'',facts:[
 ['name','澄野工业泵业','企业名称：澄野工业泵业'],['team','65 人','在职员工 65 人。'],['volume','120 张询价单','月均处理 120 张询价单。'],['budget','1.5 万元','总预算上限 1.5 万元。'],['days','10 个工作日','试点工期为 10 个工作日。'],['erp','只读','ERP 只读。']
 ].map(([key,value,quote],i)=>({key,value,quote,loc:'模拟文件第 '+(i+1)+' 行'}))}
 ]
}
function badges(){
 const n=evLeft().length,confirmed=comparisons.filter(x=>x.status==='match').length;
 if(evErr)return ['err','核对未完成'];
 if(!webMode)return ['','离线访谈'];
 if(evPending)return ['','正在核对…'];
 if(!currentEvidence())return ['','尚无对照来源'];
 if(n)return ['alert',n+' 项待核'];
 return [confirmed?'pass':'',confirmed?confirmed+' 项一致':'暂无待核差异']
}
function statusFor(row){return resolutions[row.key]?.sig===evKey(row)?'resolved':row.status}
function tag(row){const type=statusFor(row);return `<span class="evTag ${type}">${evStates[type]||'待核实'}</span>`}
const evList=(n=8)=>[...comparisons].sort((x,y)=>orderEvidence(x)-orderEvidence(y)).slice(0,n);
function evBanner(){
 const [cls,s]=badges();
 let ext=isLocked(),actions=webMode?`${evButton('web',icon('Search',16)+'查公开资料','white',ext)}${evButton('file',icon('FileUp',16)+'上传资料')}${evButton('list','查看核对 '+icon('ChevronRight',16),'solid')}`:button('connect','打开本机访谈','ArrowUpRight','white');
 return `<div class="evBar"><div><b>${icon('ScanText',20)} 来源核对</b><span class="evTag ${cls}">${s}</span>${ext?'<small>已禁止外部检索</small>':''}</div><div>${actions}</div></div>`
}
function evRefresh(){
 let a=$('proofBanner'),side=$('proofSide'),hint=$('proofHint');
 if(a)a.innerHTML=evBanner();
 if(side){
  let row=evLeft()[0];
  let hintText=evErr||(!webMode?'网页文件仅供离线访谈。启动本机服务后可核对。':evPending?'正在与本机资料逐项对照。':row?row.prompt:!currentEvidence()?'上传文件或读取企业官网，逐项对照访谈回答。':comparisons.length?'回答变化后自动重查，点字段可看原文。':'没有可对照的资料字段。');
  side.innerHTML=`<div class="evSide"><div class="evCounts">${['public','upload','chat'].map(k=>`<div><span>${evNames[k]}</span><b>${k==='chat'?Object.keys(answers).length:evidenceSources.filter(s=>s.kind===k).length}<small>${k==='chat'?' 项':' 份'}</small></b></div>`).join('')}</div>
  ${webMode&&currentEvidence()?evList(3).map(x=>evButton('detail:'+x.key,`<b>${code(x.label)}</b>${tag(x)}`,'evSmall')).join(''):''}
  <p class="${row||evErr?'evCaution':''}">${code(hintText)}</p></div>`
 }
 if(hint){
  const k=questions[position]?.[0],u=evidenceSources.find(s=>s.hints?.[k]&&!answers[k]&&s.hints[k].length<=questions[position][3]);
  const row=evLeft().find(i=>evMap[i.key]===k);
  hint.innerHTML=row?`<div class="evSuggest">${evButton('detail:'+row.key,code(row.label)+'有差异，查看各方说法 ↗','link')}</div>`:u?`<div class="evSuggest">文件建议　${code(trim(u.hints[k],40))} ${evButton('take:'+u.id,'填入后核对','link')}</div>`:'';
 }
 if(evBox.open&&!evInProgress&&evPage==='list')drawEvidence('list','',evHint);
 if(evBox.open&&!evInProgress&&evPage==='detail'&&!evPending&&evBox.querySelector('.evRefreshing'))drawEvidence('detail');
 if(page==='chat'&&$('transcript')&&document.activeElement===$('answer'))$('transcript').scrollTop=$('transcript').scrollHeight;
}
function evKey(i){return JSON.stringify([answers.name,i.status,i.entries.map(e=>[e.source,e.value,e.quote])])}
async function evPost(path,d,signal){
 const resp=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Xunce':'31'},body:JSON.stringify(d),signal});
 const data=await resp.json();if(!resp.ok||data.error)throw Error(data.error||'服务未响应。请确认已运行交叉验证版。');return data
}
function calcEvidence(a,partial=false){
 const run=++evSeq;clearTimeout(evTimer);evDrafting=partial;
 const view=JSON.stringify([a,evidenceSources.map(t=>t.id),borrowed,partial]);
 if(!webMode||!currentEvidence()){
   evPending=false;comparisons=[];evRendered='';evErr='';evRefresh();return
 }
 if(evRendered===view){evPending=false;evRefresh();return}
 evPending=true;evErr='';evRefresh();if(page==='report')evControls(true);
 evTimer=setTimeout(async()=>{
   try{
    const sources=evidenceSources.map(({id,kind,url,facts})=>({id,kind,url,facts}));
    const out=await evPost('/verify',{answers:a,sources,borrowed:{...borrowed,...evOverrides}});
    if(run!==evSeq)return;
    evRendered=view;comparisons=out.items||[];
    if(!partial)for(const key of Object.keys(resolutions)){
      let row=comparisons.find(z=>z.key===key);
      if(!row||evKey(row)!==resolutions[key].sig)delete resolutions[key]
    }
   }catch(e){if(run!==evSeq)return;evRendered=view;evErr='本机核对暂不可用，不能认定资料一致。';comparisons=[]}
   if(run!==evSeq)return;
   evPending=false;evRefresh();
   if(page==='report')showReport(false);else if(!partial&&page==='chat')projectChanged('proof');
 },partial?320:25)
}
function evControls(pending){
 for(let q of ['pdf','html','ai:plan','ai:check','ai:ask']){
  const b=document.querySelector('#app [data-do="'+q+'"]');if(b)b.disabled=pending||(q.startsWith('ai:')&&isLocked())
 }
}
function initProofView(){
 const k=questions[position]?.[0],typing=page==='chat'&&$('answer')?.value&&$('answer').value!==answers[k];
 if(typing)calcEvidence({...answers,[k]:$('answer').value},true);else calcEvidence(answers);
 if(page==='report'&&currentEvidence())evControls(evPending)
}
function proofDraft(k,v){
 if(!currentEvidence()){if(k==='limit'||k==='source'||k==='pain')evRefresh();return}
 calcEvidence({...answers,[k]:v},true)
}
function proofPrompt(){
 const n=evLeft().length;
 return n||evErr?'资料尚有未核项，结论仅作假设。请把口径、证据和审批列为试点前提。':'已使用本地资料辅助核对。仍需由负责人核验关键资料。'
}
function sourceName(e){
 if(e.kind==='chat')return e.loc==='由同份资料预填'?'预填':'访谈';
 let idx=evidenceSources.findIndex(s=>s.id===e.source);
 return (e.kind==='public'?'公开':'文件')+(idx<0?'':idx+1)
}
function attachProof(r){
 if(!currentEvidence())return;
 let count=evLeft().length;
 let summary=evErr||evPending&&'本机核对正在更新，暂不能确认。'||`${evidenceSources.length} 份资料，${comparisons.filter(x=>x.status==='match').length} 项一致，${count} 项待核，${Object.keys(resolutions).length} 项已记录处理依据。单方信息尚未交叉印证。`;
 r.evidence={summary,sources:evidenceSources.map(s=>({label:trim(s.label,60),kind:s.kind,url:s.url||'',method:s.method,time:s.time})),items:evList(12).map(t=>({
   label:t.label,status:evStates[statusFor(t)],detail:trim(t.entries.map(e=>sourceName(e)+' '+e.value+(e.kind==='chat'?'':'（'+e.loc+'）')).join(' / '),199),
   resolution:trim(resolutions[t.key]?.note||(['review','conflict'].includes(t.status)?t.prompt:t.status==='match'?'公开或文件口径相符，仍需核实资料来源。':'暂缺第二来源。'),90)
 }))};
 if(count||evPending||evErr){
  r.gateTitle='资料待核';
  r.decision.verdict=trim((evPending||evErr?'来源核对未完成。':`${count} 项资料未核清。`)+`仅可按访谈试算，暂缓签约。`+r.decision.verdict,105);
  r.decision.questions=trim(evLeft().map(o=>o.prompt).join(' ')||r.decision.questions,150)
 }
}
function proofReport(r,frozen){
 if(!r.evidence)return frozen?'':`<div id="proofBanner"></div>`;
 return `<section class="evResult">${frozen?'':'<div id="proofBanner"></div>'}<h3>来源与核对记录</h3><p>${code(r.evidence.summary)}</p>
  <details class="proofFold" ${frozen?'open':''}><summary>原文位置与处理记录</summary><div class="evLabels">${r.evidence.sources.map((s,i)=>`<div><b>${s.kind==='public'?'公开':'文件'}${i+1}　${code(s.label)}</b>　${code(s.method)}　${code(s.time)}${s.url?`　<a target="_blank" rel="noopener noreferrer" href="${code(s.url)}">${code(s.url)}</a>`:''}</div>`).join('')}</div>
  ${r.evidence.items.map(x=>`<div class="evR"><b>${code(x.label)} · ${code(x.status)}</b><div>${code(x.detail)}<small>${code(x.resolution)}</small></div></div>`).join('')}</details></section>`
}


function evHead(){
 return `<div class="between evTop"><div><h2>资料与交叉核对</h2><p>${code(answers.name||'新访谈')}　·　${evidenceSources.length} / 6 份资料</p></div><ui-appearance></ui-appearance>${evButton('close',icon('X'),'quiet')}</div>
 <div class="evTabs">${[['list','核对结果'],['web','公开资料'],['file','客户上传']].map(([k,t])=>evButton(k,t,(evPage==='detail'?'list':evPage)===k?'selected':'')).join('')}</div>`
}
function drawEvidence(view,body='',message=''){
 evHint=message;
 const scroll=evBox.scrollTop;
 evPage=view;
 if(view==='list'&&!body)body=evidenceList();
 if(view==='file'&&!body)body=filePanel();
 if(view==='web'&&!body)body=webPanel();
 if(view==='detail'&&!body)body=sourceEntries(evFocus);
 evBox.dataset.view=view;evBox.innerHTML=evHead()+`<div id="evPane">${message?`<div class="evNotice">${code(message)}</div>`:''}${body}</div>`;
 if(!evBox.open)evBox.showModal();
 evBox.scrollTop=view==='list'?scroll:0;
 if(view==='file'&&$('evFiles'))$('evFiles').onchange=e=>receiveFiles([...e.target.files])
}
function evidenceList(){
 const [cls,s]=badges();
 return `${queueSummary()}<div class="between evTitle"><h3>来源清单</h3><span class="evTag ${cls}">${s}</span></div>
 <div class="evSources">${evidenceSources.map((t,i)=>`<div class="evSource"><span class="evSrcTag">${t.kind==='upload'?'文件':'公开'}${i+1}</span><div><b>${code(t.label)}</b>${readyHints(t).length?'　'+evButton('fill:'+i,'带入 '+readyHints(t).length+' 项回答','link'):''}<small>${code(t.method)} · ${t.facts.length} 项提取　${code(t.time||'')}${t.limited?'　仅前段已解析':''}</small>
 ${t.url?`<a href="${code(t.url)}" rel="noreferrer noopener" target="_blank">${code(t.url)}</a>`:''}
 ${t.lock?'<small>资料注明禁传，外部功能自动锁定</small>':''}</div>${evButton('remove:'+i,'移除','quiet')}</div>`).join('')||'<p>还没有添加资料。您可以先聊天，或从公开页面和客户文件中找线索。</p>'}</div>
 <div class="evInfo">${evErr?code(evErr):evDrafting?'正在比对输入草稿，提交回答后再记录核实结论。':'取值相符只说明记录一致。绿色标记表示已记录人工核对依据。'}</div>
 ${evErr?evButton('retry','重新核对'):''}
 ${evMatrix()}
 <div class="evButtons">${evButton('elock',manualLock?'解除手动锁':isLocked()?'已按要求禁止外发':'锁定本地','quiet',isLocked()&&!manualLock)}${evButton('close',page==='chat'?'返回访谈':'返回报告','solid')}</div>`
}
function sourceEntries(key){
 if(evPending)return '<p class="evRefreshing">正在更新证据…</p>';
 const row=comparisons.find(o=>o.key===key);
 if(!row)return '<p>回答已变更，请返回核对结果。</p>';
 const record=resolutions[key]?.sig===evKey(row)?resolutions[key]:null;
 return `<div class="evButtons">${evButton('list',icon('ArrowLeft',16)+'所有字段','quiet')}${tag(row)}</div><h2>${code(row.label)}</h2>
 <p class="evQuestion"><b>建议复核岗位　${signOwner(key)}</b><br>${code(row.prompt)}</p>${row.entries.map(e=>{
 let src=evSource(e.source);
 return `<article class="evQuote"><div class="between"><strong>${code(e.value)}</strong><span>${code(sourceName(e))}</span></div>
 <p>“${evMark(e)}”</p><small>${code(src?.label||'客户访谈')}　${code(e.loc||'')} ${src?.url?`<a target="_blank" rel="noopener noreferrer" href="${code(src.url)}">打开原文 ↗</a>`:''}</small></article>`}).join('')}
 ${evExplainField(key)}
 ${record?`<div class="evNote">已记录　${code(record.note)}　${evButton('undo:'+key,'撤销','link')}</div>`:''}
 ${['conflict','review'].includes(row.status)&&!evDrafting&&!record&&row.entries.some(e=>e.kind==='chat')?`<label class="evWhy">确认保留当前访谈的依据<textarea id="evReason" maxlength="90" rows="2" placeholder="例如，项目负责人确认，官网用的是全集团去年的统计口径。"></textarea></label>`:''}
 <div class="evButtons">${evButton('editfact:'+key,'修改访谈回答','white')}${['conflict','review'].includes(row.status)&&!evDrafting&&!record&&row.entries.some(e=>e.kind==='chat')?evButton('resolve:'+key,'确认保留并记录','solid'):evButton('list','返回核对','solid')}</div>
 <p>录入结论前请与客户核实。原始差异始终可见，修改相关回答或来源后需重新核对。</p>`
}
function webPanel(){
 if(isLocked())return `<div class="evNotice">当前资料或设置禁止外发。仅可在本机上传文件、继续访谈和核对。</div>${evButton('list','返回核对')}`;
 if(!webMode)return `<p>公开检索需要启动本机服务。</p>`;
 return `<p>可以只查公开企业名，或直接粘贴官网介绍页、公告或公开 PDF。搜索候选页面不会被当作证据。</p>
 <label class="evWhy">企业名称或 HTTPS 网址<input id="evQuery" maxlength="1500" autocomplete="off" placeholder="输入公开名称或 https://…" value="${code(evLookupName||answers.name||'')}"></label>
 <p>名称搜索仅向 Bing 发送上方文字和检索词。直接输入网址只读取该公开页面。请勿粘贴有密码或访问凭据的链接。</p>
 <details class="evReplace" id="manualPublic"><summary>网页打不开？粘贴公开原文</summary><p>仅在本机提取，不会联网访问或发送给模型。请填出处，结果明确标为“人工摘录，未联网核实”。</p><label class="evWhy">网页标题或公开资料名称<input id="manualTitle" maxlength="70" placeholder="例如，某企业年度报告第 16 页"></label><label class="evWhy">出处网址（可选）<input id="manualAddress" maxlength="1200" value="${code(/^https:\/\//i.test(evLookupName)?evLookupName:'')}" placeholder="https://…"></label><label class="evWhy">公开原文<textarea id="manualRows" maxlength="10000" rows="5" placeholder="不要粘贴未公开的客户资料"></textarea></label><div class="evInfo" id="pasteState">粘贴内容不等于原网站已核实。</div>${evButton('paste','本机提取摘录','solid')}</details>
 <div class="evButtons">${evButton('sampleUrl','试填公开官网','link')}${evButton('browse',icon('Search',16)+'搜索或读取','solid')}</div>
 ${evPick.length?`<h3>选择匹配本企业的网页</h3><p>注意核实同名公司、子公司和资料日期。系统不会自动认定站点为官方。</p><div class="evOptions">${evPick.map((t,i)=>evButton('read:'+i,`<div><b>${code(t.title)}</b><small>${code(trim(t.url,125))}</small></div>${icon('ChevronRight')}`,'evPageBtn')).join('')}</div>`:''}`
}
function filePanel(){
 return `<p>把文档或表格交给本机解析。文件及抽取的证据不自动发送给模型，不改变已填答案。</p>
 <label class="evUpload">${icon('FileUp',29)}<b>选择一个或多个客户文件</b><span>PDF、DOCX、XLSX、CSV、TXT、MD</span>
 <input id="evFiles" type="file" multiple accept=".pdf,.docx,.xlsx,.csv,.txt,.md"></label>
 <p>每份不超过 8 MB，最多 6 个来源。提取前 500 段或 5 万字。PDF 仅处理前 250 页的文字层。扫描件请先转文字。Excel 读取已保存值。</p>
 <div class="evNote"><b>易识别的格式</b><div>一行一个字段，或把列名放在首行。可以列企业名称、所属行业、员工人数、月均单量、总预算、首项上限、试点工期与 ERP 权限。</div>
 ${evButton('template','下载虚构示例 TXT','link')}</div>
 <p>在访谈中，可批量带入文件中明确标注的回答，再逐个核实。同一份资料导入两次不增加核对来源。</p>`
}
function excerptView(){
 const t=evPreview;
 if(!t||isLocked())return webPanel();
 return `<div class="evButtons">${evButton('web','← 重新查找','quiet')}<small>${code(t.time)}</small></div>
 <h3>${code(t.label)}</h3><a href="${code(t.url)}" target="_blank" rel="noreferrer noopener">${code(t.url)} ↗</a>
 <p>以下为取得的公开片段。只提取其中能逐字定位的名称、行业、员工或门店规模和单量。搜索摘要、猜测和无出处的数字均不采纳。</p>
 <div class="evScroll">${t.rows.map((r,j)=>`<p><b>${j+1} · ${code(r.loc)}</b> ${code(r.text)}</p>`).join('')}</div>
 <p>选用 DeepSeek V4.1 Flash 1214 [1] 将把上方公开片段发送至赛场模型，消耗赛事额度，不附客户回答或文件。也可以只做本机提取。</p><div class="evButtons">${evButton('extract:local','仅本机提取')}${evButton('extract:ai','确认用 DeepSeek 提取','solid',!online)}</div>
 ${t.links?.length?`<div class="evInfo">如果首页没有事实，可以改读介绍页。</div><div class="chips">${t.links.map((l,i)=>evButton('follow:'+i,code(l.title),'chip')).join('')}</div>`:''}`
}
function evClose(){
 evRun++;evInProgress=false;evPublicPending?.abort();evPublicPending=null;evBox.close()
}
evBox.addEventListener('cancel',event=>{event.preventDefault();evClose()});
evBox.addEventListener('keydown',e=>{if(e.target.id==='evQuery'&&e.key==='Enter'){e.preventDefault();evClick('browse')}});
function changedSources(){
 projectChanged('source');
 evRendered='';evDrafting=false;resolutions={};comparisons=[];resetAdvice();lastSaved=false;
 if(page==='report')showReport(false);else initProofView()
}
function saveSource(o){
 if(evidenceSources.length>=6)throw Error('最多保留 6 份来源，请先移除不需要的资料。');
 if(evidenceSources.some(t=>o.id===t.id||(o.url&&o.url===t.url)))throw Error('已收录相同内容或网址，不会重复计入。');
 evidenceSources.push(o)
}
function evBusy(note){
 const no=++evRun;evInProgress=true;
 evBox.innerHTML=`<div class="evPending"><span class="evSpinner"></span><h3>${code(note)}</h3><p>关闭会忽略本次结果。已发送的请求可能已计入额度。</p>${evButton('close','取消等候')}</div>`;
 return no
}
async function browse(url='',type='read'){
 if(isLocked())return drawEvidence('list');
 const v=(url||$('evQuery')?.value||'').trim();
 if(!v)return drawEvidence('web','','请先输入公开企业名或完整网页地址。');
 const isURL=/^https:\/\//i.test(v);
 if(type==='read'&&!isURL&&(/[./:]/.test(v)&&/\/|:\s|www\.|\.(?:com|cn|org)\b/i.test(v)))return drawEvidence('web','','网页地址须从 https:// 开始。');
 if(type==='read')evLookupName=v;
 const mode=type!=='read',job=evBusy(mode?(type==='local'?'本机正在提取':'DeepSeek 正在比对原句'):isURL?'正在读取公开原文':'正在查找公开网页');
 evPublicPending=new AbortController();
 const ctrl=evPublicPending;const expire=setTimeout(()=>ctrl.abort(),mode?144000:18000);
 try{
   const out=await evPost(mode?'/extract':isURL?'/page':'/search',mode?{method:type,approved:type==='ai',token:evPreview.token}:isURL?{url:v}:{query:v},evPublicPending.signal);
   if(job!==evRun)return;
   evInProgress=false;
   if(mode){saveSource(out);changedSources();drawEvidence('list','','已保留 '+out.facts.length+' 条原文证据。');return}
   if(out.rows){evPreview=out;drawEvidence('web',excerptView());return}
   evPick=out.links||[];drawEvidence('web','',out.errorNote||'')
 }catch(e){if(job===evRun){evInProgress=false;drawEvidence('web',mode?excerptView():'',e.name==='AbortError'?'来源读取超时。可切换官网链接，或用「粘贴公开原文」在本机核对。':e.message||'网络无法连接，请更换来源。')}}finally{clearTimeout(expire)}
}
async function receiveFiles(files){
 if(!files.length)return;
 let msg=[],n=0,job=evBusy('正在本机分析客户文件');
 const staged=[];for(let f of files.slice(0,6)){
  if(job!==evRun)return;
  try{
   if(f.size>8*1024*1024)throw Error('单个文件不能超过 8 MB。');
   let s=await new Promise((res,rej)=>{let r=new FileReader();r.onload=()=>res(r.result.split(',')[1]);r.onerror=()=>rej(Error('读取失败'));r.readAsDataURL(f)});
   if(job!==evRun)return;
   const out=await evPost('/file',{filename:f.name,data:s});
   if(job!==evRun)return;
   staged.push(out);if(!out.facts.length)msg.push(f.name+' 没有可比字段，请检查文本或表头。')
  }catch(e){msg.push(f.name+' '+e.message)}
 }
 if(job!==evRun)return;
 for(let out of staged){try{saveSource(out);n++}catch(e){msg.push(e.message)}}evInProgress=false;if(n)changedSources();
 if(files.length>6)msg.push('每次最多添加 6 份。');
 drawEvidence('list','',`已加入 ${n} 份。`+msg.join('　'))
}
async function evClick(cmd,el){
 const [k,id]=cmd.split(':');
 switch(k){
  case 'fill':evPrefill(+id);break;
  case 'import':useHints(+id);break;
  case 'suggest':{
   const k=evMap[id],f=comparisons.find(r=>r.key===id)?.entries.find(o=>o.id===el.dataset.fact);
   const v=el.dataset.val;if(!v||!f)return;
   evClose();position=questions.findIndex(q=>q[0]===k);editing=!!answers[k];chat();
   $('answer').value=v;evOverrides[k]={id:f.source,value:v,key:id,factValue:f.value};$('answer').dispatchEvent(new Event('input'));$('answer').focus();break}
  case 'paste':await acceptPaste(el);break;
  case 'demo':
    if(webMode){startSeparate(startProofDemo);break}
    if(Object.keys(answers).length&&!isExample&&!lastSaved){nextAction=startProofDemo;modal('打开核对演示？',`<p>继续将替换未下载的访谈与来源。建议先保存当前报告。</p><div class="evButtons">${button('close','返回','','white')}${button('switch','继续','','solid')}</div>`)}
    else startProofDemo();break;
  case 'close':evClose();break;
  case 'file':case 'list':case 'web':drawEvidence(k);break;
  case 'detail':evFocus=id;drawEvidence('detail');break;
  case 'sampleUrl':$('evQuery').value='https://www.huawei.com/cn/corporate-information';break;
  case 'browse':await browse();break;
  case 'read':await browse(evPick[+id].url);break;
  case 'follow':await browse(evPreview.links[+id].url);break;
  case 'extract':await browse('extract',id);break;
  case 'retry':evRendered='';calcEvidence(answers);break;
  case 'template':download(new Blob(['\ufeff',demoText],{type:'text/plain;charset=utf-8'}),'澄野-虚构需求确认单.txt');break;
  case 'remove':{
   const src=evidenceSources.splice(+id,1)[0];
   for(let key of Object.keys(borrowed))if(borrowed[key].id===src?.id){borrowed[key].detached=true}
   changedSources();drawEvidence('list');break}
  case 'take':{
   const key=questions[position][0],hint=evSource(id)?.hints?.[key];
   if(hint&&$('answer')){$('answer').value=hint;borrowed[key]={id,value:hint};$('answer').dispatchEvent(new Event('input'));$('answer').focus()}break}
  case 'editfact':{
   evClose();position=questions.findIndex(t=>t[0]===evMap[id]);editing=!!answers[evMap[id]];chat();break}
  case 'resolve':{
   let note=$('evReason').value.trim(),row=comparisons.find(e=>e.key===id);
   if(note.length<4){$('evReason').placeholder='请说明核实时间、负责人或统计范围';$('evReason').value='';$('evReason').focus();return}
   projectChanged('source');resolutions[id]={note:'按访谈保留。'+note,sig:evKey(row)};resetAdvice();lastSaved=false;
   if(page==='report')showReport(false);else evRefresh();drawEvidence('list');break}
  case 'undo':projectChanged('source');delete resolutions[id];resetAdvice();lastSaved=false;if(page==='report')showReport(false);else evRefresh();drawEvidence('list');break;
  case 'elock':manualLock=!manualLock;changedSources();drawEvidence('list');break
 }
}
function startProofDemo(){
 initCase('industrial',true);evidenceSources=demoSnapshot();position=2;editing=true;report=null;evLookupName='';chat();evRefresh()
}
const demoText='企业名称：澄野工业泵业\n所属行业：工业泵定制与销售\n员工人数：65 人\n月均单量：120 张询价单\n总预算：15000 元\n试点工期：10 个工作日\nERP 权限：只读\n';
document.addEventListener('click',e=>{let b=e.target.closest('[data-ev]');if(!b||b.disabled)return;evClick(b.dataset.ev,b)});


function readyHints(src){
 return Object.entries(src?.hints||{}).filter(([k,v])=>!answers[k]&&k!=='flow'&&v&&v.length<=questions.find(t=>t[0]===k)?.[3])
}
function evPrefill(index){
 const pairs=readyHints(evidenceSources[index]);
 if(!pairs.length)return drawEvidence('list');
 const table=pairs.map(([k,v])=>`<label class="evSelect"><input type="checkbox" checked data-use="${k}"><span>${keys[questions.findIndex(t=>t[0]===k)]}</span><b>${code(v)}</b></label>`).join('');
 drawEvidence('fill',`<h3>确认从文件带入的回答</h3><p>${code(evidenceSources[index].label)}。只填尚未作答的项目，流程仍由你确认。带入的内容保留文件来源，不会当作第二份独立证据。</p>${table}
 <div class="evButtons">${evButton('list','返回')}${evButton('import:'+index,'填入勾选项，继续访谈','solid')}</div>`)
}
function useHints(i){
 const src=evidenceSources[i],selected=[...evBox.querySelectorAll('[data-use]:checked')].map(el=>el.dataset.use);
 if(!selected.length)return;
 for(let [k,v] of readyHints(src))if(selected.includes(k)){
  answers[k]=v;borrowed[k]={id:src.id,value:v};delete draft[k]
 }
 evClose();isExample='';lastSaved=false;resolutions={};resetAdvice();report=null;editing=false;position=questions.findIndex(([k])=>!answers[k]);if(position<0)showReport();else chat()
}
function evExplainField(k){
 const row=comparisons.find(x=>x.key===k);
 if(!row)return;
 const mapped=evMap[k],idx=questions.findIndex(q=>q[0]===mapped);
 const current=answers[mapped]||'';
 const canTake=row.entries.filter(e=>e.kind!=='chat').filter(e=>e.value.length<=questions[idx][3]);
 if(!canTake.length)return '';
 const preview=canTake.map((e,i)=>{
  const ch=row.entries.find(v=>v.kind==='chat'&&current.includes(v.value));
  let dest=current;
  if(ch&&ch.value)dest=current.replace(ch.value,()=>e.value);
  else if(k==='budget'||k==='days'||k==='firstBudget')dest=[current,evFields[k]+' '+e.value].filter(Boolean).join('，');
  else if(k==='erp')dest=[current,'ERP '+e.value].filter(Boolean).join('，');
  else if((k==='team'||k==='stores')&&current)dest=[current,e.value].join('，');
  else dest=e.value;
  if(dest===current||dest.length>questions[idx][3]||!e.value||/美元|美金|欧元|港币|¥|\$|USD/i.test(e.value)&&k!=='team')return '';
  return `<div class="evOptionRow"><div><b>参考${code(sourceName(e))}</b><p>${code(dest)}</p></div><button type="button" data-ev="suggest:${k}" data-source="${code(e.source)}" data-fact="${code(e.id)}" data-val="${code(dest)}" class="white">预填并编辑</button></div>`
 }).join('');
 return preview?`<details class="evReplace"><summary>参考资料修改回答</summary><p>仅预填，确认文字后再发送。与文件或公开资料同源的字段不会重复计证。</p>${preview}</details>`:''
}


async function acceptPaste(el){
 const name=$('manualTitle').value.trim(),excerpt=$('manualRows').value.trim(),raw=$('manualAddress').value.trim(),msg=$('pasteState');
 const job=evRun;
 let address='';
 if(!name||excerpt.length<6){msg.textContent='请填写资料名称，并粘贴有明确数值或业务事实的原文。';return}
 if(raw){
  try{let u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||/token=|key=|password=|session=|sig=/i.test(u.search))throw Error();address=u.href}
  catch{msg.textContent='请使用不含凭据的公开 HTTPS 网址，或只填出处名称。';return}
 }
 el.disabled=true;msg.textContent='本机正在核对摘录。';
 try{
   const bits=new TextEncoder().encode(excerpt);
   const out=await evPost('/file',{filename:'摘录.txt',data:btoa(String.fromCharCode(...bits))});
   if(job!==evRun||!evBox.open||!msg.isConnected)return;
   if(!out.facts.length){msg.textContent='没有找到可核对字段，请提供企业名称、员工人数、门店等明确原文。';return}
   out.label=name;out.kind='public';out.method='人工摘录，未联网核实';out.url=address;out.hints={};out.manual=true;
   saveSource(out);changedSources();drawEvidence('list','','摘录未经在线核查，请保留原始出处。')
 }catch(e){msg.textContent=e.message}finally{el.disabled=false}
}

