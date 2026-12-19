// Offline browser check: isolated temporary store, no real model call.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const root=path.resolve(__dirname,'..'), port=Number(process.argv[2]||29631);
const baseline='deepseek-v4.1-flash-1214', alternate='qwen4-max';
const url='http://127.0.0.1:'+port;
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'xunce-test-'));
const child=spawn('python3',['-B','server.py'],{
 cwd:path.join(root,'release'),
 env:{PATH:process.env.PATH,XUNCE_DATA_DIR:temp,XUNCE_PORT:String(port)},stdio:['ignore','ignore','inherit']
});
(async()=>{
 let browser;
 try{
  for(let i=0;i<60;i++){
   try {if ((await fetch(url+'/status')).ok) break;} catch {}
   await new Promise(r=>setTimeout(r,100));
  }
  const status=await (await fetch(url+'/status')).json();
  assert.equal(status.checker,baseline);
  assert.deepEqual(status.reviewModels,[baseline,alternate]);
  browser=await chromium.launch();
  const p=await browser.newPage({viewport:{width:390,height:844},colorScheme:'light'});
  const errors=[],calls=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(6000);
  await p.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin!==url)return route.abort();
   if(u.pathname==='/status')return route.fulfill({json:{...status,ready:true}});
   if(u.pathname==='/agency'){
    const body=req.postDataJSON();
    calls.push(body);
    return route.fulfill({json:{model:body.model,answer:'模拟核对结果，仅用于测试。',seconds:0}});
   }
   if(['/','/archive','/verify'].includes(u.pathname))return route.continue();
   return route.abort();
  });
  const click=id=>p.locator('[data-do="'+id+'"]:visible').first().click();
  const ui=p.locator('header ui-appearance select').first();
  const model=p.locator('#reviewModelChoice');
  const choose=t=>ui.selectOption(t);
  const visible=()=>p.waitForFunction(()=>online&&vault.open&&!vault.loading);
  await p.goto(url);await visible();
  assert.equal(await ui.inputValue(),'native');
  await choose('system');await p.emulateMedia({colorScheme:'dark'});
  await p.waitForFunction(()=>document.documentElement.dataset.ui==='dark');
  await choose('light');
  await p.reload();await visible();assert.equal(await ui.inputValue(),'light');
  await p.locator('nav [data-arc=all]').first().click();
  await p.locator('#projectDialog ui-appearance select').selectOption('dark');
  assert.equal(await p.evaluate(()=>document.documentElement.dataset.ui),'dark');
  await p.keyboard.press('Escape');
  await p.evaluate(()=>initCase('event',true));
  await p.waitForFunction(()=>!evPending&&!vault.active?.pending);
  await click('ai:plan');await p.waitForSelector('#promptText');
  assert.equal(await model.count(),0);
  assert.match(await p.locator('#pop').innerText(),/DeepSeek V4.1 Flash 1214/);
  await p.keyboard.press('Escape');
  await click('ai:check');await model.waitFor();
  assert.equal(await model.inputValue(),baseline);
  for(const width of [320,390,768,1280]){
   await p.setViewportSize({width,height:850});
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'page '+width);
   assert.equal(await p.locator('#pop').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'dialog '+width);
  }
  assert.equal(calls.length,0);
  await click('request');await p.waitForFunction(()=>!document.getElementById('pop').open);
  assert.equal(calls[0].model,baseline);
  assert.equal(calls[0].approved,true);
  await p.fill('#bossQ','如何确定验收措施？');
  await click('ai:ask');assert.equal(await model.inputValue(),baseline);
  await model.selectOption(alternate);
  assert.equal(calls.length,1);
  await click('request');await p.waitForFunction(()=>!document.getElementById('pop').open);
  assert.equal(calls[1].model,alternate);
  await click('ai:check');assert.equal(await model.inputValue(),baseline);
  await p.keyboard.press('Escape');
  await click('lock');assert.equal(await p.locator('[data-do="ai:check"]').first().isDisabled(),true);
  assert.equal(calls.length,2);
  await choose('native');assert.equal(await p.evaluate(()=>document.documentElement.hasAttribute('data-ui')),false);
  assert.deepEqual(errors,[]);
  console.log('PASS archive and four themes, system events, persistence, 4 widths, explicit preview, default review, Qwen one-off opt-in, lock');
 }finally{
  if(browser)await browser.close();
  child.kill('SIGTERM');
 }
})().catch(err=>{console.error(err);process.exitCode=1});
