
const webMode=location.protocol==='http:'&&location.hostname==='127.0.0.1';
let extras=null,online=false,shownStatus=false,aiDraft=null,reviewText='',challengeLog=[],originText='',requestEpoch=0,runningTask=null,prepared=null,reviewModel='',preparedContext='',reviewAt=null,archivedRun=false;
const challengeExamples=['为什么不能三项一起买？把最贵的情况也算进去。','如果拿不到合格样本，谁负责叫停？怎样切回原来的流程？','能否保证三个月回本？凭什么？'];
let manualLock=false;
function limitsFor(a){
 const lt=parseLimits([a.limit,a.tools,a.pain,a.source].filter(Boolean).join('。'));
 if(manualLock||proofLock()){lt.blocked=true;lt.isolated=true}
 return lt
}
function gatewayLabel(){if(webMode&&localAlive===false)return '正在重连';return webMode?(online?'本机服务在线':shownStatus?'本地模式':'检查本机服务'):'本地模式'}
function resetAdvice(){
 if(runningTask)runningTask.abort();
 runningTask=null;requestEpoch++;aiDraft=null;reviewText='';challengeLog=[];originText='';reviewModel='';prepared=null;preparedContext='';reviewAt=null;archivedRun=false;
}
function trialBlock(){
 return `<section class="teaser between"><div><small>CEO 试用　/　虚构工业泵厂</small><h3>两万元、十个工作日，能不能先试一单？</h3><p>检查图纸版次、材料附加费和毛利底线。让模型提出方案，再拿一张异常单验证。</p></div><div class="row">${button('case:industrial','试用企业案例'+icon('ArrowRight'),'','solid')}${typeof replay!=='undefined'&&replay?.plan?button('recording','看实测记录','History','white'):''}</div></section>
 ${!webMode?`<p class="startup">当前是离线文件。实时调用请${button('connect','打开本机企业版 ↗','','link')}。若未启动，先运行企业版目录下的「启动寻策.command」。</p>`:''}`;
}
function issueReasons(cost,days,caps){
 const issues=[];
 if(caps.budget!==null&&cost>caps.budget)issues.push('超预算 ¥'+fmt(cost-caps.budget));
 if(caps.days!==null&&days>caps.days)issues.push('超期 '+(days-caps.days)+' 天');
 return issues
}
function decide(r){
 let c=r.caps;
 const firstLimit=c.firstBudget==null?c.budget:c.budget==null?c.firstBudget:Math.min(c.budget,c.firstBudget);
 const one={...c,budget:firstLimit},tight=firstLimit!==null&&c.days!==null;
 const spend=g=>g.h*8*rate.high+(g===r.agents[0]?(extras??0):0);
 for(const g of r.agents){
   let risks=issueReasons(spend(g),g.h,g===r.agents[0]?one:c);
   g.fits=!risks.length;
   g.flag=risks.length?'按上限测算，'+risks.join('，'):(g===r.agents[0]?tight:c.budget!=null&&c.days!=null)?'单独实施在已填上限内':'未填齐预算和期限，待核对';
 }
 const a=r.agents[0],ceiling=spend(a),gap=issueReasons(ceiling,a.h,one),allGap=issueReasons(r.h*8*rate.high+(extras??0),r.h,c),pumpCase=r.flow==='industrial';
 const budget=c.budget!==null?'总预算 ¥'+fmt(c.budget):'预算待确认',deadline=c.days!==null?'限 '+c.days+' 个工作日':'期限待确认';
 let bounds=[budget+(c.firstBudget!=null?'，首项上限 ¥'+fmt(c.firstBudget):''),deadline,c.readonly?(/erp/i.test(r.tools+r.limit)?'ERP 只读':'系统只读'):'不写回业务系统',c.blocked?'禁止外发':c.isolated?'原始资料留在本地':'脱敏样本'].join('，');
 const mismatch=!aiDraft&&r.flow!=='industrial'&&/附加费|毛利底线|工业泵/.test(r.pain+r.sector);
 if(mismatch){a.fits=false;gap.push('所选流程未覆盖工业核价');a.flag='缺少关键核验，建议改选工业定制与核价。'}
 r.gateTitle=!a.fits?'暂缓立项':tight?'仅评估首项':'待确认边界';
 let verdict=!a.fits?'暂缓立项。首项按上限'+gap.join('，')+'，应先缩小范围或调整限制。':!tight?'暂不批准。先向企业核实未填写的预算或期限。':`首项按上限 ¥${fmt(ceiling)}、${a.h} 个工作日测算。余量 ¥${fmt(firstLimit-ceiling)}、${c.days-a.h} 个工作日。`;
 verdict+=allGap.length?'三项合做将'+allGap.join('，')+'。':'后两项须另行评估。';
 r.allGap=allGap;r.ceiling=ceiling;
 const m=aiDraft,owner=trim(r.approval,24);
 let source=originText||(reviewModel?'本地规则初评':'本地规则初评，尚未调用模型');
 if(reviewModel)source+=' / '+reviewModel+' 复核';
 let review=reviewText?reviewText:'尚未独立复核。报价仅含实施人工，另核税费、部署及模型用量后再签约。';
 if(a.fits&&tight&&/已超限|已超期|已超支|重算已超|超出上限|重复加计/.test(review))review='模型意见与本地测算可能冲突，请按人日表核实，勿直接采信。'+review;
 const plan=localSchedule(a,r);
 let genericScope=pumpCase?'一期只处理一个泵型。企业内部按图号和询价日查生效版，按材质与有效日核附加费，财务在本地按未税报价扣除含附加费成本后除以未税报价校验毛利。禁止写回和自动外发。':`起步只试「${a.title}」。交付${clean(a.output)}，不代替审批人，不自动执行。后两项单独决策。`;
 let stop=pumpCase?'任一关键项漏拦、费用规则或毛利底线缺失，立即停用。工艺与财务回到原审批表，保留单号、规则版本和复核记录。':`出现关键漏检、越权或样本无法复核时暂停，由${owner}切回现行人工流程并留存差异。`;
 if(pumpCase){
   r.stage='核价首项按内部文件、单一泵型估算。三项比对各预留至少 1 天开发，另留 1 天资料、2 天测试，再按权限与资料条件追加。'+r.stage;
   r.agents[0].kpi='20 单含 4 错版、4 错费、4 低毛利、8 正常，零漏拦和误报。首单另验。'
 }
 r.extras=extras; r.feeNote=extras===null?'只含人工，其他费用和超支责任须在签约前核清。':'首期另计 ¥'+fmt(extras)+' 其他费用上限，已纳入判断。';
 r.decision={source,bounds:trim(bounds+'。'+r.feeNote+(c.warning?c.warning:''),100),verdict:trim(verdict,105),why:r.reason,scope:m?.scope||genericScope,schedule:!a.fits?'暂不排期。'+a.flag+'。先做无生产接入的样本核对，重新取得报价后再决定。':plan,stop:m?.stop||stop,questions:pumpCase?'采购确认基价含费口径、牌号和计量单位。财务与总经理确认毛利碰线转签、全包价和超支责任。报价、图纸和客户资料不外传，ERP 只读。':m?.questions||`由${owner}确认试点材料授权、验收样本、责任分工和额外成本；未到位前不接入生产。`.replace('；','，'),review:trim(review,180)};
 r.qa=challengeLog.slice(-3);r.planReview=reviewAt;r.scheduleHint=m?.schedule||'';
 r.fullText=allGap.length?'三项按上限合做将'+allGap.join('，')+'，禁止据此整包下单。':'所有方案的对比总价，不等于首期采购额。';
 return r
}
function localSchedule(g,r){
 const d=g.ds,n=g.n,b=d[0]+d[1]+d[2],start=b+1;
 const day=(x,y)=>x===y?'第 '+x+' 天':'第 '+x+'–'+y+' 天';
 return [d[0]?day(1,d[0])+'核资料与授权':'先确认资料授权',day(d[0]+1,b)+'开发与只读对照',day(start,n)+'先测异常再测首单',`最迟第 ${g.h} 个工作日由复核人签署结论。若无可用新单只做历史回放，不标首单通过。`].join('，')
}
function sourceBar(r,frozen){
 return `<div class="sourceBar between"><div><b>${code(r.decision.source)}</b>${archivedRun?'<small>历史实测回放，不是本次实时生成。</small>':''}</div>
 ${frozen?'':`<div class="row">${button('lock',manualLock?'解除手动锁':r.caps.blocked?'已禁止外发':'锁定本地','LockKeyhole','quiet',r.caps.blocked&&!manualLock?'disabled':'')}${aiDraft?button('revert','回到初评','','quiet'):''}${button('ai:plan',aiDraft?'重新设计':'DeepSeek 设计方案','Workflow','solid',r.caps.blocked?'disabled':'')}${button('ai:check','审查方案','ShieldCheck','white',r.caps.blocked?'disabled':'')}</div>`}</div>
 ${!frozen?`<p class="gatewayTip">${r.caps.blocked?'访谈限定数据禁止外发，实时模型已关闭。可使用本地验算。':webMode?'方案、审查和追问默认使用 DeepSeek V4.1 Flash 1214 [1]。确认后才发送摘要，工期和价格在本机计算。':'实时调用请打开本机企业版。'+button('connect','打开企业版 ↗','','link')}</p>`:''}`
}
function verdictPanel(r,frozen){
 let a=r.agents[0],s=r.decision,u=r.caps;
 return `<div class="gate ${!a.fits||r.gateTitle==='资料待核'?'bad':''}"><div class="between"><strong>${code(s.bounds)}</strong>${frozen?'':button('constraints','修改限制','Pencil','link')}</div><p>${code(s.verdict)}</p><p>未经负责人核准全包价，不建议签约。</p></div>`
}
function briefPanel(r,frozen){
 const d=r.decision;
 return `<article id="decision5" class="box decision"><div class="between"><h2>负责人决策单</h2>${frozen?'':button('goAsk','向顾问追问','MessageCircleMore','white')}</div>
 ${facts([['试点范围',d.scope],['阶段安排',d.schedule],['停止条件',d.stop],['签字前核对',d.questions],...(r.flow==='industrial'?[['首单门槛','20 单含错版、附加费异常、低毛利各 4 单和正常 8 单，漏拦与误报均须为零。再用一笔获准的新询价，按工艺、采购、财务和总经理分岗核签。'],['费用口径','按询价日与图号查批准版，核材料牌号、净重、币种和生效日。基价若已含费则不得再次叠加。本页试跑固定使用未含费基价，毛利等于底线仅转人工签批。']]:[])])}
 <div class="challenge"><b>${reviewModel?code(reviewModel)+' 独立复核（建议核实）':'复核状态'}</b><p>${code(d.review)}</p></div>
 </article>${!frozen&&r.flow==='industrial'&&typeof trialHTML==='function'?trialHTML():''}`
}
function qaPanel(r,frozen){
 return `<section class="box qapane" id="questions"><div class="between"><h2>CEO 追问</h2><span class="muted">导出保留最近 3 条</span></div>
 ${r.qa.map(t=>`<div class="record"><b>${code(t.q)}</b><p>${code(t.a)}</p><small>${code(t.source)}</small></div>`).join('')}
 ${frozen?'':`<div class="chips">${challengeExamples.map((q,i)=>button('asktip:'+i,q,'','chip')).join('')}</div><textarea id="bossQ" rows="2" maxlength="130" placeholder="追问方案的风险、成本或验收方法。请勿输入敏感信息。"></textarea><div class="between"><span class="small">追问不增加前面的 10 个访谈问题。</span><div class="row">${button('localQ','本地核对','Calculator','white')}${button('ai:ask','模型回答','SendHorizontal','solid',r.caps.blocked?'disabled':'')}</div></div>`}</section>`
}
function localAnswer(){
 let q=$('bossQ').value.trim();if(!q)return tell('请先写下一个问题。');
 let d=report.decision,a=report.agents[0],reply='';
 if(/隐私|外发|出网|传给|传到|传出|上云|内网|上传|外传|泄露|外部|资料|数据|保密|客户名单|本地处理/.test(q))reply=(report.caps.blocked?'已按访谈限制锁定模型调用。':'本地诊断和首单试跑不会自动发往云端。只有手动确认预览才会把其中的文字发给赛场模型。禁止外发时请锁定本地模式。')+'图纸、客户资料、报价原件和真实底价只留在内网。本工具不连接 ERP 或企业微信，不会改记录或发送报价。';
 else if(report.flow==='industrial'&&/附加费|版次|改图|毛利|碰线|能发|签批/.test(q))reply='先按询价日查批准版次和基价是否含费，材料费只算一次。缺项即拦截，工艺签版、采购核费。毛利按未税价减含费成本后除以未税价计算。低于底线停发，等于底线只转人工，由财务与总经理签批。不能自动对外报价。';
 else if(/回本|回报|保证收益|承诺|利润增长|ROI|赚多少/.test(q))reply='不能承诺收益或回本时间。先由财务记录每单实际工时、返工次数、实施与持续成本，再用相同口径比较试点前后。';
 else if(/预算|价|费用|一起|工期|钱|几天|延期|期限|超支/.test(q))reply=`首项按 ${a.daysText}，上限预留到 ${a.h} 人日，按每天 ¥${fmt(8*rate.high)} 计。${d.verdict} 还要核实税费、采购、许可和运维。`;
 else if(/验收|首单|通过|样本|停止|叫停|失败|回滚/.test(q))reply=a.kpi+' '+d.stop;
 else if(/数据|资料|外发|保密|隐私|审批/.test(q))reply=d.bounds+'。'+a.guard+' '+d.questions;
 else return tell('本地只核对预算、验收、数据限制和回报边界，其他问题请用模型回答。');
 pushAnswer(q,reply,'本地核对')
}
function pushAnswer(q,a,source){
 bossDraft='';if(vault.active)vault.active.intent='question';challengeLog.push({q,a,source});challengeLog=challengeLog.slice(-3);lastSaved=false;showReport(false);$('questions').scrollIntoView({block:'center'})
}


function maxBase(r){
 const c=r.caps;
 const cap=Math.min(c.days??1e9,Math.floor((Math.min(c.budget??1e12,c.firstBudget??1e12)-(extras??0))/(8*rate.high)));
 return cap>=1e7?'待确认':Math.max(0,Math.floor(cap*5/6)-r.extra)
}
function anonymousContext(r){
 const d=r.decision;
 const facts=[`试点方向：${r.workflow}。${clean(d.bounds)}。`,`本地程序另给每项追加 ${r.extra} 人日，再为每项预留20%并向上取整。首期可用基础人日上限：${maxBase(r)}。`];
 if(r.flow==='industrial')facts.unshift('工业定制询价，要求核对图纸有效版次、材料附加费（含重复计费风险）、未税毛利底线。用脱敏编号和本地财务复核标记。必须试一笔新询价，禁止客户与图纸资料外发。')
 if(!r.caps.isolated&&!borrowed.pain&&!borrowed.sector){
  let scrub=s=>s.split(r.name).join('该企业').replace(/1[3-9]\d{9}|[^\s]+@[^\s]+|[0-9]{8,}/g,'[已隐去]');
  facts.unshift('业务类型：'+scrub(r.sector)+'。工作难题：'+scrub(r.pain)+'。')
 }else if(r.flow!=='industrial'){
  facts.unshift('原始资料不外发。以下是抽象的业务候选项，不能假定企业已有所需资料。'+pick(r.flow).agents.map(t=>t.title).join('、'))
 }
 if(r.flow==='industrial')facts.push('验收采用20单，4错版、4错费、4低毛利、8正常。漏拦与误报均须为零，毛利等于底线只转签批。');
 if(/暂无|无样本|纸质|待整理/.test(r.source))facts.push('历史样本不齐，先补录再评估。');
 facts.push('请明确责任人、停用条件和试点验收方法。不要给收益承诺或编造报价。');
 if(currentEvidence())facts.push(proofPrompt());return facts.join('\n')
}
function reviewContext(r){
 const a=r.agents[0],d=r.decision;
 return [anonymousContext(r).split('\n').filter(line=>!line.startsWith('本地程序另给')).join('\n'),`首项候选：${a.title}。动作：${clean(a.process)}。验收建议：${clean(a.kpi)}。首项资料、开发、对接、测试人日依次为 ${a.ds.join('/')}。已含权限测试等追加工作量，合计 ${a.n} 人日，上浮20%并向上取整后 ${a.h} 人日。此数已经包含全部人日预留，请勿重复加计。`, `本机计算：首项${a.duration}，${a.cost}；三项共${r.duration}，${r.total}。${d.verdict} 单项与合计表只列人工，决策另核其他费用。`, `停止条件：${aiDraft?d.stop:a.guard}`].join('\n')
}
const defaultTextModel='deepseek-v4.1-flash-1214';
const alternateReviewModel='qwen4-max';
function confirmModel(mode){
 if(report.caps.blocked)return tell('此项目禁止外发。');if(!webMode)return openLocal();
 if(!online)return tell('当前未连接本机模型服务。请检查启动方式，再刷新页面。');
 if(report.caps.blocked)return tell('访谈要求禁止外发，本报告只在本机处理。');
 if(runningTask)return tell('已有请求在进行中，请稍候。');
 let q=mode==='ask'?$('bossQ').value.trim():'';
 if(mode==='ask'&&parseLimits(q).blocked)return tell('追问包含禁传要求，请改用本地核对。');
 if(mode==='ask'&&!q)return tell('请先输入追问。');
 let text=mode==='plan'?anonymousContext(report):reviewContext(report);
 if(q&&challengeLog.length){let prior=challengeLog.at(-1);text+='\n上轮追问：'+prior.q+'\n上轮意见（请核对）：'+prior.a}
 if(q)text+='\nCEO追问：'+q;
 prepared={mode,q};
 const pickModel=mode==='plan'
  ? '<p>方案设计 · DeepSeek V4.1 Flash 1214 [1]</p>'
  : `<label class="modelChoice">本次${mode==='check'?'审查':'追问'}使用
     <select id="reviewModelChoice" aria-label="本次使用的模型">
      <option value="${defaultTextModel}" selected>DeepSeek V4.1 Flash 1214 [1]</option>
      <option value="${alternateReviewModel}">Qwen4 Max [2]</option>
     </select></label>`;
 modal(mode==='plan'?'设计三项试点':mode==='check'?'审查方案':'追问方案',`${pickModel}<p>下方是提交给 SAIG 赛场模型的全部业务文字。请删掉姓名、客户、图纸内容和真实底价，可补充经过许可的流程描述。不会发送原始文件或试跑表格。</p>
 <textarea maxlength="3300" id="promptText" ${mode==='plan'?'':'readonly'} aria-label="待发送业务摘要">${code(text)}</textarea>
 <div id="statusNote" class="hintBox">${mode==='plan'?'核对后可编辑摘要。成功后替换当前方案，清空旧复核和追问。':'如需修改，请返回编辑原问题或业务资料。'} 每次调用使用赛事额度。</div>
 <div class="between modalBtns">${button('close','取消','','white')}${button('request','确认发送','SendHorizontal','solid')}</div>`);
}
async function askServer(){
 const text=$('promptText').value.trim(),{mode,q}=prepared;
 const status=$('statusNote'),b=pop.querySelector('[data-do="request"]');if(!text||runningTask)return;
 if(report.caps.blocked||manualLock||proofLock())return tell('此项目禁止外发。');
 const select=$('reviewModelChoice'),model=select?.value||defaultTextModel;
 const modelName=model===alternateReviewModel?'Qwen4 Max':'DeepSeek V4.1 Flash 1214';
 if(select)select.disabled=true;
 const key=++requestEpoch,ctl=new AbortController();runningTask=ctl;let start=Date.now();
 b.disabled=true;b.textContent='处理中…';pop.querySelector('textarea').readOnly=true;
 const tick=()=>{status.textContent=`${modelName} ${mode==='plan'?'正在编排试点':mode==='ask'?'正在回答':'正在复核'}，已等候 ${Math.round((Date.now()-start)/1000)} 秒。关闭窗口将忽略本次结果。`};
 tick();let poll=setInterval(tick,1000),expiry=setTimeout(()=>ctl.abort(),141000);
 try{
  let res=await fetch('/agency',{method:'POST',headers:{'Content-Type':'application/json','X-Xunce':'31'},body:JSON.stringify({approved:true,mode,model,text}),signal:ctl.signal});
  let obj=await res.json();
  if(key!==requestEpoch)return;
  if(!res.ok||obj.error)throw Error(obj.error||'模型响应异常，已保留原报告。');
  let receipt=`${obj.model} · ${obj.seconds} 秒`;
  if(mode==='plan'){
   if(report.flow==='industrial'&&!['版','附加费','毛利'].every(w=>JSON.stringify(obj.plan.agents[0]).includes(w)))throw Error('模型首项没有覆盖三项强制核验，已拦截。请补充限制再试。');
   if(vault.active)vault.active.intent='model';aiDraft=obj.plan;originText=receipt;preparedContext=text;reviewText='';reviewModel='';challengeLog=[];archivedRun=false;
  }else if(mode==='check'){if(vault.active)vault.active.intent='review';reviewText=obj.answer;reviewModel=receipt}
  runningTask=null;pop.close();lastSaved=false;
  if(mode==='ask'){pushAnswer(q,obj.answer,receipt)}
  else{showReport(mode==='plan');if(mode==='check')document.querySelector('.decision').scrollIntoView({block:'center'})}
  tell('已收到 '+receipt)
 }catch(e){
   if(key!==requestEpoch)return;
   status.textContent=(e.name==='AbortError'?'请求超时，保留已有报告。':e.message||'网络未响应，保留已有报告。')+' 未使用模拟回答。';
   b.disabled=false;b.innerText='重试';if(select)select.disabled=false;if(mode==='plan')pop.querySelector('textarea').readOnly=false
 }finally{clearInterval(poll);clearTimeout(expiry);if(key===requestEpoch)runningTask=null}
}
function openLocal(){
 modal('打开双模型企业版',`<p>如果正在使用离线文件版，请在交付包中双击「寻策.app」。已有服务时直接打开下面的链接。新窗口不会读取此页的回答，请先导出现有报告。</p><p><a href="http://127.0.0.1:18333/" rel="noopener noreferrer" target="_blank">打开本机企业版 ↗</a></p>`)
}
function recorded(){
 if(Object.keys(answers).length&&!isExample&&!lastSaved){nextAction=()=>playback();modal('切换到实测回放？',`<p>当前未下载的回答会被替换。</p><div class="between modalBtns">${button('close','取消','','white')}${button('switch','继续','','solid')}</div>`);return}
 playback()
}
function playback(){
 initCase('industrial',true);rate={low:150,high:225,custom:false};
 aiDraft=replay.plan;preparedContext=replay.context;archivedRun=true;
 reviewText=replay.review;reviewModel='Qwen4 Max 实测';originText='DeepSeek V4.1 Flash 实测回放';challengeLog=replay.qa.slice();showReport()
}
async function connectModel(){
 await checkHost()
}

