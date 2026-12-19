
function facts(entries){return `<dl>${entries.map(([key,text])=>`<div><dt>${key}</dt><dd>${code(text)}</dd></div>`).join('')}</dl>`}
function renderReport(r,frozen=false){
 const first=r.agents[0],toolbar=frozen?'':`<div class="between topLine noPrint">${button('home','工作台','ArrowLeft','quiet')}<div class="row controls">${button('editAll','修改回答','PenLine','white')}${button('html','导出网页','FileCode2','white')}${button('pdf','下载 PDF','Download','solid')}</div></div>`;
 let isDemo=isExample&&[pump,...examples].some(e=>e.name===r.name);
 return `<section class="max report">${toolbar}${frozen?'':topStrip()}
 <div class="box rHead"><div class="between"><span class="eyebrow">寻策　/　企业 AI 转型诊断报告</span><span class="muted">${isDemo?'虚构案例　·　':''}${r.date}</span></div>
 <h1>${code(r.name)}</h1>${r.projectLabel&&r.projectLabel!==r.name?`<p class="muted">项目　${code(r.projectLabel)}</p>`:''}<div class="meta">${code(r.sector)}　/　${code(r.team)}　/　${code(r.volume)}</div>
 ${decisionTop(r,frozen)}
 <details class="judgement" ${frozen?'open':''}><summary>查看判断依据及预算口径</summary>${verdictPanel(r,frozen)}<p class="why5">${code(r.reason)}</p></details>
 ${sourceBar(r,frozen)}</div>
 ${frozen?'':reportNavigation(r)}
 ${candidates(r,frozen)}${!frozen||vendors.length?renderVendors(r,frozen):''}
 <section class="box facts5" id="proof5"><h2>企业现状</h2><div class="factsBox"><div class="problem"><h3>业务卡点</h3><p>${code(r.pain)}</p><p class="muted">${code(r.notes)}</p></div>
 <div>${facts([['已有工具',r.tools],['可用资料',r.source],['人工复核',r.approval],['试点限制',r.limit]])}</div></div>${proofReport(r,frozen)}</section>
 ${briefPanel(r,frozen)}<div class="between heading"><div><h2>三项智能体建议</h2><p>${code(r.workflow)}　/　各项独立测算，试点门槛供双方确认。</p></div>${frozen?'':button('cost','查看人日明细'+icon('ArrowDown',15),'','link noPrint')}</div>
 <div class="grid3 plans">${r.agents.map((g,i)=>`<article class="box plan" id="plan${i}"><div class="between"><b class="index">0${i+1}</b><span>${i===0?r.gateTitle:'暂缓，单独评估'}</span></div>
 <h3>${code(g.title)}</h3><p class="linePrice">${g.duration}　/　${g.cost}</p>
 <p class="fit ${g.fits?'':'warn'}">${code(g.flag)}</p><p class="hyp">${code(g.problem)}</p>
 ${facts([['输入',g.input],['处理',g.process],['交付',g.output],['复核',g.owner],['例外',g.guard]])}
 <div class="pilot"><b>先做什么</b><p>${code(g.pilot)}</p></div><div class="pilot target"><b>如何验收</b><p>${code(g.kpi)}</p></div></article>`).join('')}</div>
 <article class="box costing" id="costing">
 <div class="between"><div><h2>报价依据</h2><p class="muted">${code(r.fullText)}</p></div>${frozen?'':button('settings','调整费率','SlidersHorizontal','white noPrint')}</div>
 <div class="totals"><div><span>三项全部实施</span><strong>${r.total}</strong></div><div><span>预计总工期</span><strong>${r.duration}</strong></div><div><span>综合人日费率</span><strong>${costTxt()}</strong></div></div>
 <div class="tableWrap"><table><thead><tr><th>智能体</th><th>资料整理</th><th>流程开发</th><th>系统对接</th><th>测试培训</th><th>合计人日</th><th>实施人工</th></tr></thead><tbody>
 ${r.agents.map(g=>`<tr><td>${code(g.title)}</td>${g.ds.map(d=>`<td>${d}</td>`).join('')}<td>${g.n}–${g.h}</td><td>${g.cost}</td></tr>`).join('')}
 <tr><td>合计</td>${[0,1,2,3].map(i=>`<td>${r.agents.reduce((n,s)=>n+s.ds[i],0)}</td>`).join('')}<td>${r.n}–${r.h}</td><td>${r.total}</td></tr></tbody></table></div>
 ${facts([['工作范围',r.stage],['费率来源',r.rate],['测算规则',formula],['首项复算',`${first.daysText}，向上预留至 ${first.h} 人日。低值为 ${first.n} × ${fmt(rate.low*8)}，高值为 ${first.h} × ${fmt(rate.high*8)}，得 ${first.cost}。`]])}
 </article>${qaPanel(r,frozen)}<footer><span>寻策　/　企业诊断　·　基于访谈的初步建议，待企业核实</span><span>${elapsed?'本次访谈用时 '+elapsed:'可独立选做一项试点'}</span></footer></section>`
}
function showReport(scroll=true){
 page='report';head();report=decide(diagnose(answers,rate));report.sample=!!isExample;attachProof(report);reportStamp();$('app').innerHTML=renderReport(report);if(scroll)window.scrollTo(0,0);if($('bossQ'))$('bossQ').value=bossDraft;initProofView();noteState();
 const a=vault.active;
 if(a&&a.restoreY!==undefined){
  if(a.vendorEdit!==''&&vendors[Number(a.vendorEdit)])xcOffers.mount(Number(a.vendorEdit));
  const y=a.restoreY;
  window.scrollTo(0,y);
  if(!evPending){delete a.restoreY;requestAnimationFrame(()=>{if(a===vault.active&&page==='report')window.scrollTo(0,y)})}
 }
 projectChanged('report')
}
function download(blob,filename){
 let a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=filename;a.style.display='none';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),45000)
}
async function exportReport(type,b){
 await enqueueSave('export');reportStamp();
 const filename=report.name.replace(/[\\/:*?"<>|]/g,'_')+'-企业AI诊断-'+report.date;
 if(type==='html'){
   const data=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${code(report.name)}　诊断报告</title><style>${document.querySelector('style').textContent}</style></head><body>${renderReport(report,true)}</body></html>`;
   download(new Blob([data],{type:'text/html;charset=utf-8'}),filename+'.html')
 }else{
   const old=b.innerHTML;b.disabled=true;b.innerText='生成中…';
   try{let file=await makePDF(report);download(file,filename+'.pdf')}
   catch(e){tell('当前浏览器无法下载 PDF，请先导出网页，再用打印功能存为 PDF。');return}
   finally{b.innerHTML=old;b.disabled=false}
 }
 lastSaved=true;tell('已生成文件，请查看浏览器下载列表。')
}

