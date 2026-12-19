const {chromium}=require('playwright'),path=require('path'),{pathToFileURL}=require('url'),assert=require('assert');
(async()=>{const b=await chromium.launch({headless:true});try{
const p=await b.newPage({offline:true});await p.goto(pathToFileURL(path.resolve('one.html')).href);await p.emulateMedia({media:'print'});await p.evaluate(()=>document.fonts.ready);
const pos=await p.evaluate(()=>[...document.querySelector('main').children].map(k=>[k.nodeName,Math.round(k.getBoundingClientRect().top),Math.round(k.getBoundingClientRect().bottom)]));
console.table(pos);if(pos.at(-1)[2]>1110)console.warn('TOO LOW');assert(process.env.DIR.endsWith('寻策-第31题-项目档案版-20261219'));
await p.pdf({preferCSSPageSize:true,printBackground:true,path:process.env.DIR+'/一页说明.pdf'});
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
