const {chromium}=require('playwright'),fs=require('fs'),assert=require('assert'),path=require('path'),{pathToFileURL}=require('url');
const dir=process.env.DIR,base='http://127.0.0.1:18437/';
assert(dir?.endsWith('寻策-第31题-项目档案版-20261219'));
for(const d of ['qa',dir+'/关键截图',dir+'/样例报告'])fs.mkdirSync(d,{recursive:true});
(async()=>{
 const b=await chromium.launch({headless:true});
 try{
 const p=await b.newPage({viewport:{width:1440,height:952},deviceScaleFactor:1.35});p.setDefaultTimeout(12000);
 const errors=[],calls=[],blocked=[];
 p.on('pageerror',e=>{errors.push(String(e));console.error('PAGE ERR',e)});
 await p.route('**/*',r=>{const q=r.request(),u=new URL(q.url());if(['file:','blob:','data:'].includes(u.protocol))return r.continue();
 const id=q.method()+' '+u.pathname;calls.push(id);
 if(u.origin===new URL(base).origin&&['GET /','GET /status','POST /archive','POST /file','POST /verify'].includes(id))return r.continue();
 blocked.push(id);return r.abort()});
 const doL=id=>p.locator('[data-do="'+id+'"]:visible').first(),go=id=>doL(id).click(),ev=id=>p.locator('[data-ev="'+id+'"]:visible').last().click(),trial=id=>p.locator('[data-trial="'+id+'"]:visible').first().click(),done=async()=>{await p.waitForFunction(()=>!evPending&&!evInProgress);await p.waitForTimeout(220)},get=()=>p.evaluate(()=>report),home=async()=>{if(p.url()!==base||!await p.locator('#app>*').count())await p.goto(base);if(await p.locator('dialog[open]').count())await p.keyboard.press('Escape');await p.waitForFunction(()=>vault.open&&!vault.loading);if(!await p.locator('.landing').count())await go('home');await p.locator('.landing').waitFor();await p.waitForTimeout(140)},wait=ms=>p.waitForTimeout(ms),save=async(k,n,target=dir+'/样例报告')=>{const dl=p.waitForEvent('download',{timeout:35000});await go(k);const f=await dl;await f.saveAs(target+'/'+n)};
 const shot=async(file,sel,height)=>{if(height)await p.setViewportSize({width:1440,height});await p.mouse.move(0,0);await p.evaluate(()=>document.fonts.ready);await wait(180);const opts={path:file,animations:'disabled'};if(sel)await p.locator(sel).screenshot(opts);else await p.screenshot(opts)};
 const mainShot=(name,sel,height)=>shot(dir+'/关键截图/'+name+'.png',sel,height);
 const txt='企业名称：澄野工业泵业\n所属行业：工业泵定制与销售\n员工人数：65 人\n业务难题：核对材料附加费、图纸版次与毛利底线\n月均单量：120 张询价单\n已有工具：企业微信、只读 ERP\n可用资料：授权脱敏索引、材料费率表\n复核岗位：工艺、采购、财务及总经理\n试点限制：总预算 15000 元，试点工期 10 个工作日，ERP 只读。';
 fs.writeFileSync(dir+'/样例报告/虚构客户需求单.txt',txt);
 async function addFile(str,name='测试.txt'){await ev('file');await p.locator('#evFiles').setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(str)});await done()}
 const checkCount=n=>p.evaluate(()=>evLeft().length).then(k=>assert.equal(k,n));
 await home();assert.equal(await p.locator('.featureBtns button').allTextContents().then(x=>x.join('')),'进入访谈试点方案双模型复核记录');
 await mainShot('01-诊断工作台',null,875);
 await ev('demo');await p.waitForSelector('#answer');await done();await checkCount(2);await mainShot('02-三方资料核对',null,1050);
 await ev('list');await ev('detail:team');await p.fill('#evReason','人事负责人确认，公开介绍含外协人员。本次试点按本部在岗员工统计。');
 await shot('qa/employee.png','#sourcesBox');await ev('resolve:team');await ev('close');await checkCount(1);
 await go('send');await done();let r=await get();assert.equal(r.gateTitle,'资料待核');console.log('conflict',r.evidence.summary);
 await save('pdf','01-工业泵-三方核对.pdf');await save('html','01-工业泵-三方核对.html');
 await ev('list');await ev('detail:budget');await mainShot('03-预算分歧与原文','#sourcesBox',1240);
 await ev('editfact:budget');await p.fill('#answer','全部试点总预算不超过1.5万元，10个工作日内必须试出首单。ERP 只读，图纸与客户资料不得上传外部模型。');await go('send');await done();
 r=await get();console.log('revised',r.evidence.summary,r.decision.verdict);await checkCount(0);assert(r.decision.verdict.includes('1,200'));assert.equal(r.caps.budget,15000);
 await p.evaluate(()=>window.scrollTo(0,0));await p.waitForFunction(()=>!document.querySelector('#msg').classList.contains('show'));await wait(400);await mainShot('04-试点预算复算',null,1040);
 await home();await go('case:industrial');await p.waitForSelector('#trialPanel');await done();r=await get();assert.equal(r.ceiling,16200);assert(r.decision.verdict.includes('3,800'));
 await trial('batch');assert((await p.locator('.tqBatchStats').innerText()).includes('0 / 12'));await mainShot('05-首单与批量验收','#trialPanel');
 let record=p.waitForEvent('download');await trial('export');await(await record).saveAs(dir+'/样例报告/工业泵-20条核验记录.txt');
 await trial('good');await trial('sign0');await trial('sign1');assert((await p.locator('[data-tqstatus]').innerText()).includes('完成'));await p.fill('[data-tq=cost]','7600.01');assert((await p.locator('[data-tqstatus]').innerText()).includes('拦截'));
 await go('settings');await p.fill('#other','3801');await go('apply');assert(/超出 ¥1/.test(await p.locator('.brief5').innerText()));assert(/超预算 ¥1[，。]/.test(await p.locator('.gate').textContent()));await go('settings');await go('default');await go('apply');
 await home();await go('recording');await p.waitForSelector('.report');await done();assert((await p.locator('.decision').innerText()).includes('Qwen'));await save('pdf','05-工业泵-双模型复核记录.pdf');
 for(const [i,id] of ['retail','factory','event'].entries()){await home();await go('case:'+id);await p.waitForSelector('.report');await done();r=await get();assert.equal(r.agents.length,3);await save('pdf','0'+(i+2)+'-'+r.name+'.pdf')}
 console.log('All reports saved');
 await home();await go('restart');await p.waitForSelector('#answer');await addFile(txt,'虚构客户需求单.txt');await ev('fill:0');assert.equal(await p.locator('input[data-use]:checked').count(),9);await shot('qa/prefill.png','#sourcesBox');await ev('import:0');await done();
 assert.equal(await p.evaluate(()=>position),4);assert.equal(await p.evaluate(()=>comparisons.some(row=>row.status==='match')),false);await p.locator('[data-val=industrial]').click();await done();assert.equal((await get()).caps.budget,15000);
 await ev('list');await addFile(txt,'第二份相同内容.txt');assert.equal(await p.evaluate(()=>evidenceSources.length),1);await ev('remove:0');await done();await ev('close');assert.equal(await p.evaluate(()=>evidenceSources.length),0);assert.equal((await get()).caps.budget,15000);
 for(let [text,key] of [['总预算：2万美元','budget'],['总预算：人民币壹万元整。','budget'],['总预算：2万元，现改为1万元。','budget'],['总预算2万元（旧），现批复上限1.5万元。','budget'],['首项上限：2000元','firstBudget'],['所有数据不许传给外部模型。','lock']]){
  await home();await go('case:industrial');await p.waitForSelector('.report');await addFile(text);
  if(key==='lock'){assert(await doL('ai:plan').isDisabled());assert(await doL('ai:ask').isDisabled());assert(await doL('ai:check').isDisabled());console.log('locked locally');continue}
  let item=await p.evaluate(k=>comparisons.find(x=>x.key===k),key);
  console.log(key,item?.status,item?.entries.map(e=>e.value));assert(['review','conflict'].includes(item?.status))
 }
 await home();await go('restart');await p.waitForSelector('#answer');
 for(const value of ['白荻烘焙','零售烘焙','28人，3家门店','门店售罄与报损，次日备料不准','retail','每月三千笔','Excel、只读ERP','日报和门店销量','门店经理','首项预算不超过2万元，15个工作日，所有资料不得外发']){if(value==='retail'){await p.locator('[data-val=retail]').click()}else{await p.fill('#answer',value);await go('send')}}
 r=await get();assert.equal(r.name,'白荻烘焙');assert.equal(r.agents.length,3);assert.equal(r.caps.firstBudget,20000);assert(await doL('ai:plan').isDisabled());
 await p.fill('#bossQ','客户报价是否会发给外部模型？');await go('localQ');assert(/本机|锁定/.test(await p.locator('.record').innerText()));
 console.log('10 questions and local Q&A passed');
 const overflow=[];
 for(const width of [1440,1050,846,820,768,690,390,340,320]){
  await p.setViewportSize({width,height:880});await home();
  for(const step of ['home','chat','list','detail:team','close','report','trial','settings']){
   if(step==='chat'){await ev('demo');await done()}else if(['list','detail:team','close'].includes(step))await ev(step);else if(step==='report'){await go('send');await done()}else if(step==='trial'){await trial('batch');await p.locator('#trialPanel').scrollIntoViewIfNeeded()}else if(step==='settings')await go('settings');
   let diff=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(diff>1)overflow.push([width,step,diff]);if(width===390)await shot('qa/mobile-'+step.replace(':','-')+'.png')
  }
  console.log(width,'mobile/desktop passed');
 }
 console.log('Overflow:',overflow);
 await p.goto(pathToFileURL(dir+'/寻策.html').href);await go('recording');await p.waitForSelector('.report');assert((await p.locator('.decision').innerText()).includes('Qwen'));
 console.log('requests',new Set(calls),'blocked',blocked,'errors',errors);assert.equal(overflow.length,0);assert.equal(blocked.length,0);assert.equal(errors.length,0);console.log('PASS');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
