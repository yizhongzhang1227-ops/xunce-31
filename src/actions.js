
const pop=$('pop');pop.addEventListener('close',()=>{if(runningTask){requestEpoch++;runningTask.abort();runningTask=null}});
function modal(title,content){
 pop.innerHTML=`<div class="between"><h2>${title}</h2><ui-appearance></ui-appearance>${button('close','','X','quiet','aria-label="关闭"')}</div>${content}`;pop.showModal()
}
pop.addEventListener('click',e=>{if(e.target===pop&&e.clientX<pop.getBoundingClientRect().left)pop.close()});
function settings(){
 modal('工期与计价设置',`<p>这里用综合小时费率反推一个人日的费用。默认值是自拟演示假设，可以换成团队实际核算的综合成本或报价。</p><div class="twoRates">
 ${['低档费率','高档费率'].map((k,i)=>`<label>${k}（元/小时）<input type="number" step="1" min="1" max="9999" id="${i?'high':'low'}" value="${i?rate.high:rate.low}"></label>`).join('')}</div>
 <label class="feeLabel">首期其他费用上限（含税费、部署、采购和用量，元）<input id="other" min="0" max="99999999" type="number" step="1" value="${extras??''}" placeholder="暂未核清则留空，确认没有费用才填 0"></label><div class="hintBox" id="daily"></div><p>基础人日覆盖资料、开发、对接和测试。每项工作量上浮 20% 后向上取整作为工期上限，按一人串行估算。其他费用单列，只叠加到首期预算校验。</p><div class="between modalBtns">${button('default','恢复样例费率','','quiet')}${button('apply','应用费率','Check','solid')}</div>`);
 $('low').oninput=$('high').oninput=$('other').oninput=showRates;showRates()
}
function showRates(){
 let l=Number($('low').value),h=Number($('high').value),valid=Number.isInteger(l)&&Number.isInteger(h)&&l>0&&l<=h&&h<=9999&&($('other').value===''&&!$('other').validity.badInput||/^\d{1,8}$/.test($('other').value));
 $('daily').textContent=valid?`每天 8 小时，综合费率 ¥${fmt(l*8)}–${fmt(h*8)}/人日。`:'费率限 1–9999 的整数，低档不得高于高档。其他费用须为非负整数。';pop.querySelector('[data-do="apply"]').disabled=!valid;return valid
}
function accept(v){
 v=v.trim().replace(/\s+/g,' '); if(!v){tell('请先输入回答，或选择一个选项。');return}
 const k=questions[position][0],old=answers[k];if(vault.active)vault.active.intent='answer';answers[k]=v;clearBorrowed(k,v);delete draft[k];lastSaved=false;
 if(v!==old){isExample='';resetAdvice()}
 if((k==='sector'||k==='pain')&&old!==v&&answers.flow){delete answers.flow;report=null}
 let next=questions.findIndex(([key])=>!answers[key]);
 editing=false;
 if(next===-1){elapsed=begin?clock():'';showReport();return}
 position=next;chat()
}
function initCase(id,open){
 if(!vault.active)prepareNew();wipeProof();resetAdvice();extras=null;if(typeof trialHTML.reset==='function')trialHTML.reset();answers={};report=null;editing=false;isExample=id||'';position=0;draft={};elapsed='';begin=Date.now();lastSaved=false;
 if(id){
  let c=pick(id);for(let [k] of questions)answers[k]=k==='flow'?id:c[k];
  if(open){begin=0;showReport();return}
  position=3;editing=true
 }
 chat()
}
let nextAction=null;
function changeRequest(id,open){
 const act=()=>initCase(id,open);if(webMode){startSeparate(act);return}
 if(Object.keys(answers).length&&!isExample&&!lastSaved){nextAction=act;modal('开始另一份诊断？',`<p>当前回答只在本页保留。继续会替换它们，已下载的文件不受影响。</p><div class="between modalBtns">${button('close','返回保留','','white')}${button('switch','继续','','solid')}</div>`)}
 else act()
}
function showHelp(){
 modal('这份建议从哪里来？',`<p>寻策在本机按行业和问题中的关键词匹配流程，再根据用户确认的流程，从 9 类业务、27 项试点方案中挑选并排序。建议优先检查的难点仍需与企业核实。</p>
 <p>资料需要补录、需要对接只读接口或要求隔离部署时，工具会在相应环节追加人日。估算仅供核对试点范围，不能当作市场报价或收益预测。</p>
 <p>后台在本机核对访谈与资料。查公开资料时仅主动访问搜索服务或选定站点，模型提取另需确认。禁止外发时保留本地模式。案例和报价参数均为演示假设，使用本机应用时，访谈、提取出的资料与报价自动存入本机项目档案。若直接打开离线网页，请在关闭前导出。</p>
 <div class="between modalBtns">${button('close','知道了','Check','solid')}</div>`)
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-do]');if(!b||b.disabled)return;
 const [action,id]=b.dataset.do.split(':');
 switch(action){
 case 'ai':confirmModel(id);break;
 case 'request':askServer();break;
 case 'asktip':$('bossQ').value=challengeExamples[+id];$('bossQ').focus();break;
 case 'goAsk':$('bossQ').focus();break;
 case 'revert':resetAdvice();showReport();break;
 case 'constraints':position=9;editing=true;chat();break;
 case 'lock':manualLock=!manualLock;resetAdvice();showReport();tell(manualLock?'已锁定本地模式，模型调用已禁用。':'已解除手动锁，仍遵守访谈中的禁传条件。');break;
 case 'localQ':localAnswer();break;
 case 'recording':if(webMode)startSeparate(playback);else recorded();break;
 case 'connect':openLocal();break;
 case 'help':showHelp();break;
 case 'home':if(await safeToSwitch())home();break;
 case 'chat':if(!begin&&!report&&!Object.keys(answers).length){changeRequest('',false)}else if(report){position=3;editing=true;chat()}else chat();break;
 case 'report':if(report)showReport();break;
 case 'start':changeRequest('',false);break;
 case 'restart':changeRequest('',false);break;
 case 'switch':pop.close();if(nextAction)nextAction();break;
 case 'case':changeRequest(id,true);break;
 case 'load':changeRequest(id,false);break;
 case 'send':accept($('answer').value);break;
 case 'chip':accept(b.dataset.val);break;
 case 'editAll':position=3;editing=true;chat();break;
 case 'edit':position=Number(id);editing=true;chat(true);break;
 case 'cancelEdit':delete draft[questions[position][0]];delete evOverrides[questions[position][0]];editing=false;if(report||questions.every(([k])=>answers[k]))showReport();else{position=questions.findIndex(([k])=>!answers[k]);chat()}break;
 case 'prev':position=Math.max(0,position-1);editing=true;chat();break;
 case 'settings':settings();break;
 case 'default':$('low').value=150;$('high').value=225;$('other').value='';showRates();break;
 case 'close':pop.close();break;
 case 'apply':if(!showRates())return;if(vault.active)vault.active.intent='rate';
 extras=$('other').value===''?null:Number($('other').value);rate={low:+$('low').value,high:+$('high').value,custom:+$('low').value!==150||+$('high').value!==225};pop.close();
 if(report){challengeLog=[];reviewText='';reviewModel='';reviewAt=null;requestEpoch++}lastSaved=false;if(page==='report')showReport(false);if(page==='chat')chat(true);tell('已应用 '+costTxt());break;
 case 'cost':$('costing').scrollIntoView({block:'start'});break;
 case 'pdf':case 'html':await exportReport(action,b);break
 }
});
boot()

