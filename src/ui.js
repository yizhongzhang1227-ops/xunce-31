/* A native select keeps keyboard, screen reader and mobile picker behavior. */
;(() => {
  const root = document.documentElement;
  const key = 'saig.xunce.appearance.v1';
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  const modes = ['system', 'light', 'dark', 'native'];
  const meta = document.querySelector('meta[name="theme-color"]');
  const initial = meta?.content;
  let choice = 'native';
  function read() {
    try { return localStorage.getItem(key); } catch { return choice; }
  }
  function apply(value) {
    choice = modes.includes(value) ? value : 'native';
    const effective = choice === 'system' ? (scheme.matches ? 'dark' : 'light') : choice;
    if (effective === 'native') root.removeAttribute('data-ui');
    else root.dataset.ui = effective;
    if (meta) meta.content = effective === 'native' ? initial : effective === 'dark' ? '#121416' : '#ffffff';
    document.querySelectorAll('ui-appearance select').forEach(el => {
      el.value = choice;
      el.title = el.getAttribute('aria-label') + ' · ' + el.selectedOptions[0].text;
    });
  }
  function populate(host) {
    const en = root.lang.startsWith('en');
    const label = en ? 'Appearance' : '外观';
    const titles = en ? ['System', 'Light', 'Dark', 'Original'] :
      ['跟随系统', '浅色（白）', '深色（黑）', '原生风格'];
    const select = document.createElement('select');
    select.setAttribute('aria-label', label);
    modes.forEach((value, i) => select.add(new Option(titles[i], value)));
    select.value = choice;
    select.title = label + ' · ' + select.selectedOptions[0].text;
    select.addEventListener('change', () => {
      apply(select.value);
      try { localStorage.setItem(key, choice); } catch { /* tab-only */ }
    });
    host.replaceChildren(en ? 'Theme' : label, select);
  }
  apply(read());
  customElements.define('ui-appearance', class extends HTMLElement {
    connectedCallback() { populate(this); }
  });
  new MutationObserver(() => document.querySelectorAll('ui-appearance').forEach(populate))
    .observe(root, {attributes: true, attributeFilter: ['lang']});
  const sync = () => { if (choice === 'system') apply(choice); };
  if (scheme.addEventListener) scheme.addEventListener('change', sync);
  else scheme.addListener(sync);
  addEventListener('storage', e => { if (e.key === key || e.key === null) apply(read()); });
  addEventListener('pageshow', e => { if (e.persisted) apply(read()); });
})();


const icon=(n,w=18)=>`<svg width="${w}" height="${w}" class="icon" aria-hidden="true" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><use href="#i${n}"/></svg>`;
const button=(action,txt,ic='',cls='',extra='')=>`<button type="button" data-do="${action}" class="${cls}" ${extra}>${ic?icon(ic):''}${txt}</button>`;
let answers={},page='home',position=0,editing=false,report=null,rate={low:150,high:225,custom:false},begin=0,elapsed='',isExample='',draft={},resultsPage='',lastSaved=false;
const costTxt=()=>`¥${fmt(rate.low*8)}–${fmt(rate.high*8)}/人日`;
const tell=s=>{clearTimeout(tell.timer);$('msg').textContent=s;$('msg').className='show';tell.timer=setTimeout(()=>$('msg').className='',2700)};
const clock=()=>{let time=begin?Math.max(0,Math.floor((Date.now()-begin)/1000)):0;return `${String(Math.floor(time/60)).padStart(2,'0')}:${String(time%60).padStart(2,'0')}`};
setInterval(()=>{if($('timer')&&begin)$('timer').textContent=clock()},1000);

const logo=`<svg aria-hidden="true" width="33" height="33" viewBox="0 0 34 34"><rect width="34" height="34" rx="8" fill="#2456cf"/><path fill="white" d="M6 9H14L19 15 14 20Z M19 9H28L22 16H14Z M6 25 12 18H20L14 25Z M15 19 20 14 28 25H20Z"/></svg>`;
function bluePrint(){
 const rep=(n,fn)=>Array.from({length:n},(_,j)=>fn(j)).join('');
 const ring=(x,y,rx,ry)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`;
 const gear=(x,y,r,h,n)=>rep(n,i=>ring((x+r*Math.cos(i*2*Math.PI/n)).toFixed(1),(y+h*Math.sin(i*2*Math.PI/n)).toFixed(1),2.2,2.2));
 return `<svg class="planDraw" viewBox="0 0 506 254" aria-label="离心泵示意图" role="img">
 <defs><pattern id="g" width="17" height="17" patternUnits="userSpaceOnUse"><path d="M17 0H0V17" fill="none" stroke="#dce6fa" stroke-width=".75"/></pattern><pattern id="h" width="5" height="5" patternUnits="userSpaceOnUse"><path d="m0 5 5-5" stroke="#6e8ed2" stroke-width=".65"/></pattern></defs>
 <rect width="506" height="254" fill="#f5f8fe"/><rect width="506" height="254" fill="url(#g)"/>
 <g fill="none" stroke="#86a3db" stroke-width=".85"><path d="M48 46H455 M48 48V201 M455 46V210 M28 145H482 M89 14V210 M195 26V215 M48 224H455 M48 209V229 M455 209V229" stroke-dasharray="5 4"/>
 <path d="M48 219v10m0-5H455v-5m0 5v5M48 224l9-3v6zM455 224l-9-3v6zM36 74v131M30 74h27M30 205h28M31 79l10-10M31 210l10-10"/></g>
 <g stroke="#355ba2" fill="#f7faff" stroke-width="1.22" stroke-linecap="round" stroke-linejoin="round">
 <path d="M74 196H440V207H74Z"/><path d="M76 201H439M102 195v-8h82v8M254 195v-9h57v9M358 195v-9h53v9"/><path fill="#e2eafb" d="M261 185l12-33h24l7 33zm104 0 6-33h22l11 33z"/>
 <path d="M367 78h43q39 2 39 53t-39 52h-43z" fill="#e2ebfb"/>${rep(6,i=>`<path d="M${414+i*5} ${84+i*1.9}q${26-i*3} ${47-i*1.9} 0 ${93-i*3.8}"/>`)}
 <path d="M264 78h132q21 0 21 53t-21 52H264Z"/><path d="M275 82h117q11 0 15 17H273Zm0 97h117q11 0 15-17H273Z" fill="#dfebff"/>${rep(14,i=>`<path d="M270 ${89+6.5*i}H${395+Math.sin(i/13*Math.PI)*15}"/>`)}
 <rect x="301" y="67" width="54" height="37" rx="2"/><path d="M296 64h64v6h-64Z M301 72h54M306 100h44"/><path d="M318 64v-4a10 10 0 0 1 20 0v4m-15 0v-4a5 5 0 0 1 10 0v4" fill="none"/><circle cx="311" cy="80" r="2"/><circle cx="345" cy="80" r="2"/>
 <path d="M265 77q-26 4-26 54t26 53h10q-13-5-13-53t13-54Z"/><path d="M266 81q-20 51 0 101" fill="none"/>
 <path d="M160 110h89v51h-89z" fill="url(#h)"/><path d="M191 105h46v58h-46zM195 110h38v47h-38z"/><path d="M204 111v45m3-45v45m16-45v45m-3-45v45M196 133h36M196 137h36" fill="none"/>
 <path fill="#e0eafd" d="M107 174h54l14 13h-78Z"/><path d="M134 77h23c40 0 49 32 49 55s-13 55-49 55h-23z"/><path d="M166 79q53 48 0 107" fill="none"/>
 <path d="M94 121V54h46v68" fill="#e6efff"/><path d="M85 52h64v8H85zm7 8h50v5H92zm7-12h36v4H99Z"/>
 ${rep(4,i=>`<path d="M${90+i*18} 50v13"/>`)}
 ${ring(137,134,56,56)}${ring(137,134,51,51)}${ring(137,134,39,39)}${gear(137,134,46,46,12)}
 <path d="M137 100c-41 0-49 55-7 68q26 7 42-24q-14 18-32 9q-30-18-3-53Z" fill="url(#h)"/>
 <path d="M134 110q18-1 18 24t-18 24H74v-48Z" fill="#e8f0ff"/>
 <path d="M127 111q18 25 0 46M124 111q18 25 0 46M118 113v41M78 118h43M78 151h43" fill="none"/>
 <path d="M64 102h12v64H64Z"/>${ring(64,134,11,32)}${ring(64,134,7.1,21)}
 <path d="M48 134H467M137 69v129" stroke-dasharray="10 3 1 3" stroke-width=".75" fill="none"/>
 <g fill="#2456cf" stroke="none">${[97,137,173,275,298,377,399].map(x=>`<rect x="${x}" y="191" width="5" height="7"/>`).join('')}</g></g>
 <g stroke="#577fc8" fill="none"><path d="M142 102l53-68h37M375 99l39-59h49M216 145l-7 34h-15"/><circle cx="142" cy="102" r="3" fill="white"/><circle cx="375" cy="99" r="3" fill="white"/></g><g font-size="11" fill="#335795" font-family="Menlo,monospace"><text x="198" y="30">01</text><text x="424" y="36">02</text><text x="210" y="240">P84 / B03</text></g></svg>`
}
function head(){
 const links=[['home','工作台','PanelsTopLeft'],['chat','诊断访谈','ClipboardList'],['report','方案报告','FileText']];
 $('header').innerHTML=`<div class="max header"><button class="brand" data-do="home">${logo}<strong>寻策</strong><span>企业诊断</span></button>
 <nav>${links.map(([v,t,k])=>button(v,t,k,page===v?'tab active':'tab',v==='report'&&!report?'disabled':'')).join('')}${webMode?pb('all','项目档案','tab','FolderOpen'):''}</nav>
 <div class="row slim"><ui-appearance></ui-appearance><span class="secure"><i></i><span id="onlineLabel">${webMode?(localAlive===false?'服务重连中':'本机服务在线'):'离线模式'}</span></span>${button('settings','计价设置','Settings2','light')}</div></div>`
}
function home(){
 page='home';head();
 const active=anyWork();
 $('app').innerHTML=`<div class="max landing">
 <div class="between pageHead"><h1>诊断工作台</h1><div class="row">${button('help','使用说明','CircleHelp','quiet')}${button('restart','新建诊断','Plus','solid')}</div></div>
 ${active?`<aside class="currentWork"><div><b>${code(answers.name||'未命名访谈')}</b>　${report?'报告已生成':'已完成 '+Object.keys(answers).length+' / 10 问'}</div>${button(report?'report':'chat',(report?'返回报告':'继续访谈')+icon('ArrowRight',15),'','link')}</aside>`:''}
 ${archiveHeader()}<article class="featured">
 <div class="mainCase"><div class="caseKey">工业制造 <span>/</span> 虚构案例</div>
 <h2>澄野工业泵业</h2><p>图纸版本、材料附加费和毛利底线，能否在报价前一次核清？</p>
 <div class="metrics"><div><small>口头预算</small><strong>¥20,000</strong></div><div><small>书面预算</small><strong>¥15,000</strong></div><div><small>试点期限</small><strong>10 <em>工作日</em></strong></div><div><small>资料分歧</small><strong>2 <em>项</em></strong></div></div>
 <div class="row featureBtns">${webMode?evButton('demo','进入访谈'+icon('ArrowRight',16),'solid'):button('connect','本机访谈','ArrowUpRight','solid')}${button('case:industrial','试点方案','FileText','white')}${button('recording','双模型复核记录','History','quiet')}</div></div>
 <div class="art">${bluePrint()}</div></article>
 <section class="other"><div class="between"><h3>行业案例</h3><span>虚构企业，支持改写后重新测算</span></div>
 <div class="caseTable"><div class="tr labelrow"><span>企业</span><span>行业</span><span>待解决的问题</span><span>操作</span></div>
 ${examples.map((e,i)=>`<div class="tr"><b>${icon(['Presentation','CakeSlice','Factory'][i],18)}${code(e.name)}</b><span>${e.sector}</span><span>${['变更记录、报价和装车清单版本不一','跨店库存余缺不均，次日排产难判断','工单图纸变更后，出货批次需要复核'][i]}</span><div>${button('load:'+e.id,'带入访谈','','quiet')}<i></i>${button('case:'+e.id,'查看报告'+icon('ArrowUpRight',14),'','link')}</div></div>`).join('')}</div></section>
 <footer><span>寻策　/　SAIG 2026　·　第 31 题</span><span>${webMode?'本机自动保存 · 档案与提交包分开存放':'离线预览 · 关闭前请导出报告'}</span></footer></div>`;
 window.scrollTo(0,0);renderRecent();if(webMode&&vault.open)refreshList().then(()=>{if(page==='home')renderRecent()}).catch(()=>{})
}

function pretty(k,v){return k==='flow'?code(labels[v]):code(v)}
const keys=['企业','业务','规模','难题','流程','单量','工具','资料','复核','限制'];
function chat(keep=false){
 page='chat';head();let q=questions[position],key=q[0],active=draft[key]??(editing?answers[key]:'')??'',guess=match(answers);
 const history=questions.map(([k,t],i)=>!answers[k]||i===position||(editing&&currentEvidence()&&i>position)?'':`<div class="older"><div>${icon('Check',15)}${keys[i]}<span>${code(t)}</span></div>${button('edit:'+i,pretty(k,answers[k])+icon('Pencil',13),'','response')}</div>`).join('');
 let flowNote=guess?`我从“${code(guess.keys.slice(0,3).join('、'))}”判断，你可能想先看${labels[guess.id]}。请确认或改选。`:'暂时没有明确匹配。请选择最接近的流程，建议会按该流程生成。';
 let desc=key==='flow'?flowNote:key==='source'?`例如${prompts[answers.flow]}。仅需描述内容，不要提交实际数据。`:q[2];
 let opts=key==='flow'?Object.keys(labels).sort((a,b)=>Number(b===guess?.id)-Number(a===guess?.id)):q[5];
 let currentQ=key==='volume'?'“'+labels[answers.flow]+'”每月大约要处理多少？':q[1];
 $('app').innerHTML=`<section class="max survey">
 <div class="between topLine">${button('home','返回工作台','ArrowLeft','quiet')}<div class="row">${icon('Clock3',16)}<span id="timer">${clock()}</span><span class="sep"></span>第 ${position+1} / 10 问</div></div>
 ${topStrip()}<div id="proofBanner"></div><div class="two"><article class="box dialog"><div class="between dialogHead"><h2>${logo}诊断访谈</h2>${button('restart','重新开始','RotateCcw','quiet')}</div><div class="progress"><i style="width:${10*Object.keys(answers).length}%"></i></div>
 <div class="transcript" id="transcript">
 ${history||`<p class="intro">你好，我是寻策。我们会先了解业务，再一起确定试点范围。可以上传资料，也可以直接回答。</p>`}
 <div class="now"><span class="eyebrow">问题 ${String(position+1).padStart(2,'0')}　/　${keys[position]}</span><h2>${code(currentQ)}</h2><p>${desc}</p></div></div>
 <div class="composer"><div id="proofHint"></div>
 ${opts.length?`<div class="chips ${key==='flow'?'flow':''}">${opts.map((s,i)=>button('chip:'+i,(key==='flow'?code(labels[s])+(s===guess?.id?'　<b>推荐</b>':''):code(s)),'','chip '+(key==='flow'&&s===guess?.id?'best':''),`data-val="${code(s)}"`)).join('')}</div>`:''}
 ${key!=='flow'?`<div class="composeField"><textarea id="answer" rows="2" maxlength="${q[3]}" placeholder="" aria-label="${code(q[1])}">${code(active)}</textarea>
 <div class="between"><span class="small"><span id="len">${active.length}</span> / ${q[3]}　<span class="desktop">回车发送</span></span>${button('send',(editing?'保存修改':position===9?'生成报告':'发送')+icon(position===9?'ArrowRight':'SendHorizontal',16),'','solid')}</div></div>`:''}
 <div class="between composerBottom">${button(editing?'cancelEdit':'prev',editing?'取消修改':'上一步','ArrowLeft','quiet',position===0&&!editing?'disabled':'')}<span>${editing?'修改后会重新计算报告':key==='flow'?'点击选项继续':'点击选项或自行输入'}</span></div>
 </div></article>
 <aside class="box notes"><div id="proofSide"></div><div class="between"><h3>${icon('NotebookPen',19)}访谈摘要</h3><small>${Object.keys(answers).length} / 10</small></div>
 <div class="facts">${questions.map(([k],i)=>`<button data-do="edit:${i}" class="${i===position?'current':''}" ${!answers[k]?'disabled':''}><span>${keys[i]}</span><b>${answers[k]?pretty(k,answers[k]):i===position?'正在填写':'—'}</b>${answers[k]?icon('Pencil',13):''}</button>`).join('')}</div>
 <div class="priceInfo"><div class="between"><b>${icon('Calculator',15)}测算费率</b>${button('settings','调整','','link')}</div>${costTxt()}<p>按资料、开发、对接、测试分别估算。</p></div></aside></div></section>`;
 if(key!=='flow'){
  let input=$('answer');input.placeholder=q[4];input.maxLength=q[3];input.oninput=()=>{$('len').textContent=input.value.length;draft[key]=input.value;proofDraft(key,input.value)};
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();accept(input.value)}};
  if(innerWidth>750)input.focus({preventScroll:true})
 }
 initProofView();let sc=$('transcript');sc.scrollTop=sc.scrollHeight;
 if(!keep)window.scrollTo(0,0);noteState();projectChanged('position')
}

