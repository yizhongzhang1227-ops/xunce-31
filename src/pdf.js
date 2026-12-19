async function makePDF(r){
  // Local export only. Canvas uses the system CJK font.
  const c=document.createElement('canvas'),W=840,H=1188,scale=2,g=c.getContext('2d',{alpha:false});
  c.width=W*scale;c.height=H*scale;
  const dark='#182431',blue='#2355C4',soft='#F2F6FC',white='#FFFFFF',body='#263647',dim='#58697C',rule='#D8E0EB',mid='#A7B5C7';
  const l=54,end=786,w=end-l,images=[],clean=s=>String(s??'').replace(/\s+/gu,' ').trim()||'—';
  const decision=r.decision&&typeof r.decision==='object'?r.decision:null;
  const qs=Array.isArray(r.qa)?r.qa.filter(item=>item&&typeof item==='object').slice(-3):[];
  const basePages=3+Number(!!decision)+Number(qs.length>0);
  const project=String(r.projectLabel??'').trim(),stamp=String(r.generatedAt??'').trim();
  const identity=project&&clean(project)!==clean(r.name)?clean(r.name)+'  /  '+clean(project):clean(r.name);
  g.scale(scale,scale);g.fontKerning='normal';g.textBaseline='top';g.lineCap='round';
  const set=(size,weight=400)=>g.font=`${weight} ${size}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`;
  const rect=(x,y,dx,dy,col)=>{g.fillStyle=col;g.fillRect(x,y,dx,dy)};
  function txt(s,x,y,size=15,col=dark,weight=400,align='left',width=1000){
    set(size,weight);g.fillStyle=col;g.textAlign=align;g.fillText(clean(s),x,y,width)
  }
  function wrap(s,width){
    // Keep a monetary amount, ranges, dates and common units on the same line.
    const tokens=clean(s).match(/(?:[¥￥] *)?[0-9０-９]+(?:[,.][0-9０-９]+)*(?: *[–—~-] *[¥￥]?[0-9０-９]+(?:[,.][0-9０-９]+)*){0,2}(?: *(?:个工作日|个自然日|工作日|人日|万元|元|天|人|份|条|件|笔|单|%|％))?|[a-zA-Z]+(?:[._-][a-zA-Z0-9]+)*|./gu);
    let parts=[],lines=[],row=[];
    const span=v=>g.measureText(v).width,opening=/^[（《【「“‘]$/u,closing=/^[，。！？、：；）】》」”’…%％]$/u;
    function append(t){
      const last=parts.at(-1);
      if(last&&(closing.test(t)||opening.test(last.at(-1)))&&span(last+t)<=width)parts[parts.length-1]+=t;
      else parts.push(t);
    }
    for(const t of tokens)if(t.length>1&&span(t)>width)Array.from(t).forEach(append);else append(t);
    for(const token of parts){
      if(row.length&&span(row.join('')+token)>width){lines.push(row);row=[]}
      if(row.length||token!==' ')row.push(token);
    }
    if(row.length)lines.push(row);
    if(lines.length>1){
      const tail=lines.at(-1),prev=lines.at(-2);
      while(prev.length>2&&span(tail.join(''))<Math.min(70,width*0.20)&&span(prev.at(-1)+tail.join(''))<=width){
        const el=prev.pop();if(el!==' ')tail.unshift(el)
      }
    }
    return lines.map(a=>a.join('').trim()).filter(Boolean);
  }
  function paragraph(s,x,y,width,height,size=16,col=dark,weight=400,space=1.45,align='left'){
    let lines,step;
    do {set(size,weight);lines=wrap(s,width);step=size*space;
      if((lines.length-1)*step+size<=height||size<8)break;
      size-=0.25;
    }while(true);
    lines.forEach((line,j)=>txt(line,x,y+step*j,size,col,weight,align,width));
  }
  const mark=(x,y)=>{
    g.save();g.translate(x,y-1);
    g.beginPath();g.moveTo(8,0);g.arcTo(33,0,33,33,8);g.arcTo(33,33,0,33,8);
    g.arcTo(0,33,0,0,8);g.arcTo(0,0,33,0,8);g.closePath();
    g.fillStyle='#2456CF';g.fill();g.scale(33/34,33/34);
    g.fillStyle=white;g.fill(new Path2D('M6 9H14L19 15 14 20Z M19 9H28L22 16H14Z M6 25 12 18H20L14 25Z M15 19 20 14 28 25H20Z'));
    g.restore()
  };
  function metric(label,value,x,y,width,size=23){
    txt(label,x,y,14,dim,500,'left',width);
    txt(value,x,y+26,size,dark,650,'left',width);
  }
  function rows(entries,y,height,width,size=16,lineRatio=1.4,minPad=14){
    // Fit the whole block before drawing so long replies never borrow space from the next row.
    let lengths,pad,lineHeight;
    do {
      set(size);lineHeight=size*lineRatio;
      lengths=entries.map(([,s])=>wrap(s,width).length*lineHeight);
      pad=(height-lengths.reduce((u,v)=>u+v,0))/entries.length;
      if(pad>=minPad||size<8)break;
      size-=0.25;
    }while(true);
    entries.forEach(([key,s],i)=>{
      rect(l,y,w,1,rule);
      txt(key,l+1,y+pad/2+2,Math.min(15,size),dim,600);
      paragraph(s,end-width-6,y+pad/2+1,width,lengths[i]+1,size,body,400,lineRatio);
      y+=lengths[i]+pad;
    });
  }
  // Measure with the same local font used for drawing. Each field and its
  // resolution stay together, even when mixed CJK / numeric values run long.
  function evidenceSheets(e){
    const list=v=>Array.isArray(v)?v.filter(d=>d&&typeof d==='object'):[];
    const sources=list(e?.sources),items=list(e?.items);
    if(!sources.length&&!items.length)return [];
    const sheets=[],blocks=[],bodyWidth=w-63;
    const measure=(s,width,size,weight=400,lead=22)=>{
      set(size,weight);
      const lines=wrap(s,width);
      // Keep a trailing amount and its unit together on the next line.
      for(let j=1;j<lines.length;j++){
        const amount=lines[j-1].match(/[¥￥]?[0-9][0-9,.]*$/)?.[0];
        if(amount&&/^(?:万元|元|个工作日|天|人日|台|件|人|份|单)/.test(lines[j])&&
          lines[j-1].length>amount.length&&g.measureText(amount+' '+lines[j]).width<=width){
          lines[j-1]=lines[j-1].slice(0,-amount.length).trimEnd();
          lines[j]=amount+' '+lines[j];
        }
      }
      return {height:lines.length*lead,paint(x,y,col=dark){
        lines.forEach((v,j)=>txt(v,x,y+lead*j,size,col,weight,'left',width));
      }};
    };
    const seq=n=>String(n).padStart(2,'0');
    const intro=measure(e.summary||'请对照原始材料核实访谈内容，再确认实施范围和费用。',w-38,16,500,23);
    let links=false;
    sources.forEach((s,i)=>{
      let host='';
      try{
        const raw=String(s.url||'').trim();
        if(raw){
          const parsed=new URL(raw.includes('://')?raw:'https://'+raw);
          if(/^https?:$/.test(parsed.protocol))host=parsed.hostname;
        }
      }catch{}
      if(host)links=true;
      const name=measure(s.label||'未命名材料',bodyWidth,16,600,22);
      const meta=measure([s.kind==='public'?'公开网页':'上传材料',host,s.time,s.method].filter(Boolean).join('　'),bodyWidth,14,400,20);
      const h=name.height+meta.height+18;
      blocks.push({group:1,h,draw(y){
        rect(l,y,w,1,rule);
        txt(seq(i+1),l+8,y+12,14,blue,600);
        name.paint(l+53,y+10);
        meta.paint(l+53,y+14+name.height,dim);
      }});
    });
    items.forEach((item,i)=>{
      const name=measure(item.label||'未命名字段',bodyWidth-164,17,650,23);
      const detail=measure(item.detail,bodyWidth,15.5,400,22);
      const conclusion=measure(item.resolution||'尚未记录处理结果，请由负责人核实。',bodyWidth-56,15,500,21);
      const h=10+name.height+5+detail.height+6+conclusion.height+13;
      const status=clean(item.status||'待核实');
      const pending=/冲突|不符|不一致|差异|待|未|缺|分歧|存疑|矛盾|异常/.test(status);
      blocks.push({group:2,h,draw(y){
        rect(l,y,w,1,rule);
        txt(seq(i+1),l+8,y+12,14,blue,600);
        name.paint(l+53,y+10);
        set(14,600);
        const badge=Math.min(150,g.measureText(status).width+22);
        if(pending)rect(end-badge-8,y+8,badge,25,'#E8EFFC');
        txt(status,end-8-badge/2,y+13,14,pending?blue:dim,600,'center',badge-12);
        const top=y+15+name.height;
        detail.paint(l+53,top);
        txt('处理',l+53,top+detail.height+6,15,blue,650);
        conclusion.paint(l+109,top+detail.height+6);
      }});
    });
    if(!items.length)blocks.push({group:1,h:68,draw(y){
      rect(l,y,w,68,soft);
      paragraph('暂无可核对的字段。请检查原始材料中的数值、日期和适用范围，并补充访谈记录。缺少可比较的数据时，不能判定双方一致。',l+12,y+12,w-24,50,16,dim);
    }});
    // Prefer fewer pages, then balance the rows. Repeat section headings so a
    // standalone continuation still identifies the type and extent of evidence.
    const start=215,limit=1099,bar=43;
    const dp=Array(blocks.length+1);
    dp[blocks.length]={cost:0};
    for(let i=blocks.length-1;i>=0;i--){
      let y=start+(i===0?intro.height+40:0),prev=0;
      for(let j=i;j<blocks.length;j++){
        const b=blocks[j];
        y+=b.h+(prev===b.group?0:bar+(prev?15:0));
        if(y>limit&&j>i)break;
        const splitSources=b.group===1&&blocks[j+1]?.group===1;
        const cost=1e8+(limit-y)**2+(splitSources?1e6:0)+dp[j+1].cost;
        if(!dp[i]||cost<dp[i].cost)dp[i]={cost,next:j+1};
        prev=b.group;
      }
    }
    for(let i=0;i<blocks.length;){
      const stop=dp[i].next;
      sheets.push(blocks.slice(i,stop));i=stop;
    }
    return sheets.map((sheet,n)=>()=>{
      const subtitle=sources.length+' 份来源，'+items.length+' 个核对字段。'+(links?'网页来源列示域名，完整链接见网页报告。':'')+'核验时请以原始资料为准。';
      page(basePages+n+1,n?'来源与核对清单（续）':'来源与核对清单',subtitle);
      let y=start,prev=0;
      if(!n){
        rect(l,y,w,intro.height+24,soft);
        intro.paint(l+19,y+12);y+=intro.height+40;
      }
      for(const b of sheet){
        if(b.group!==prev){
          if(prev)y+=15;
          rect(l,y,w,1.25,mid);
          txt(b.group===1?'资料来源':'逐项核对',l+1,y+10,16,dark,650);
          txt(b.group===1?'材料名称、出处及提取方式':'字段、原文定位及处理结果',end-2,y+11,14,dim,500,'right');
          y+=bar;prev=b.group;
        }
        b.draw(y);y+=b.h;
      }
      rect(l,y,w,1,rule);
    });
  }
  // The quote module owns pricing and eligibility. Preserve its comparison
  // order, monetary strings, units and warnings without recalculating them.
  function vendorSheets(v,offset){
    const entries=Array.isArray(v?.rows)?v.rows.filter(d=>d&&typeof d==='object'):[];
    if(!entries.length)return [];
    const warn='#914217',attention=s=>/超|待补|待核|未填|未确认|未排序|缺失|范围不同|已变更|名称重复/.test(s);
    const period=Number.isInteger(+v.period)&&+v.period>0?'比较周期 '+v.period+' 个月':'比较周期待确认';
    const summary=clean(v.scope||'报价范围、税费和交付条件须由项目负责人及采购确认。');
    const columns=[
      ['name','供应商',l+8,171,'left'],
      ['plan','报价范围',l+192,88,'left'],
      ['cost','含税合计',l+437,145,'right'],
      ['duration','工期',l+558,108,'right'],
      ['gap','预算差额',end-8,154,'right']
    ];
    set(15,500);
    const scopeLines=wrap(summary,w-36),scopeHeight=scopeLines.length*22+24;
    const header=215+scopeHeight+19,top=header+43,bottom=1057,capacity=bottom-top;
    const rowsToPlace=[];
    for(const record of entries){
      const cells=columns.map(([key,,x,width,align])=>{
        const text=clean(record[key]),weight=key==='name'||key==='cost'||key==='gap'?600:400;
        const color=(key!=='name'&&attention(text))||(key==='duration'&&/超期/.test(record.note))?warn:key==='cost'?blue:body;
        let size=15.5;
        set(size,weight);
        if(align==='right')while(size>12&&g.measureText(text).width>width){size-=0.25;set(size,weight)}
        if(key==='name')while(size>14&&wrap(text,width).length>2){size-=0.25;set(size,weight)}
        return {x,width,align,weight,size,color,lines:wrap(text,width)}
      });
      const lineH=22,fieldsH=Math.max(...cells.map(c=>c.lines.length))*lineH;
      set(14);
      const notes=wrap(record.note,w-84),maxNotes=Math.max(1,Math.floor((capacity-fieldsH-39)/20));
      // Normal rows stay intact. Repeat the identifying cells only if an
      // exceptionally long note cannot fit on an empty sheet.
      for(let start=0;start<notes.length;start+=maxNotes){
        const subset=notes.slice(start,start+maxNotes),height=fieldsH+subset.length*20+39;
        rowsToPlace.push({height,draw(y){
          for(const c of cells)c.lines.forEach((s,j)=>txt(s,c.x,y+15+j*lineH,c.size,c.color,c.weight,c.align,c.width));
          const noteY=y+21+fieldsH;
          txt(start?'续':'核对',l+8,noteY,14,attention(record.note)?warn:dim,550);
          subset.forEach((s,j)=>txt(s,l+70,noteY+j*20,14,dim,400,'left',w-84));
          rect(l,y+height-1,w,1,rule)
        }});
      }
    }
    // Find the fewest sheets and group the rows with balanced white space.
    const dp=[{cost:0,prev:-1}];
    rowsToPlace.forEach((_,j)=>{
      let used=0,best;
      for(let i=j;i>=0;i--){
        used+=rowsToPlace[i].height;
        if(used>capacity&&i<j)break;
        const cost=dp[i].cost+1e8+(capacity-used)**2;
        if(!best||cost<best.cost)best={cost,prev:i};
      }
      dp.push(best);
    });
    const sheets=[];
    for(let j=rowsToPlace.length;j>0;j=dp[j].prev)sheets.unshift(rowsToPlace.slice(dp[j].prev,j));
    return sheets.map((sheet,n)=>()=>{
      page(offset+n+1,n?'供应商报价比较（续）':'供应商报价比较',period+'，共 '+entries.length+' 份报价。不同实施范围的报价应分开评估。');
      rect(l,215,w,scopeHeight,soft);
      scopeLines.forEach((s,j)=>txt(s,l+18,227+j*22,15,body,500,'left',w-36));
      rect(l,header,w,1.2,mid);
      columns.forEach(([,label,x,width,align])=>txt(label,x,header+13,14,dim,550,align,width));
      rect(l,top-1,w,1,mid);
      let y=top;
      for(const b of sheet){b.draw(y);y+=b.height}
      const noteY=Math.min(bottom+14,y+22);
      paragraph('请核对原始报价单的有效期、税费和交付范围。缺失项目需向供应商确认，报价比较不构成采购批准。',l+8,noteY,w-16,40,14,dim,400,1.38);
    });
  }
  const appendix=evidenceSheets(r.evidence);
  const quotes=vendorSheets(r.vendorSummary,basePages+appendix.length);
  const totalPages=basePages+appendix.length+quotes.length;
  function page(i,title,sub){
    rect(0,0,W,H,white);mark(l,39);
    txt('寻策',95,43,22,dark,700);rect(157,46,1,19,rule);
    txt('企业诊断',174,47,14,dim,500);
    txt(stamp?'诊断版本  '+stamp:r.date,end,47,14,dim,500,'right',stamp?440:250);
    rect(l,87,w,1,rule);
    txt(title,l,115,i===1?36:32,dark,700,'left',w);
    if(i===1&&project)paragraph(identity,l,163,w,44,19,dim,500,1.2);
    else if(i===1)txt(sub,l,169,20,dim,500,'left',w);
    else paragraph(sub,l,164,w,43,15.5,dim,400,1.35);
    rect(l,1116,w,1,rule);
    if(project)paragraph(identity,l,1134,w-106,35,13,dim,500,1.26);
    else txt(r.name,l,1137,13,dim,500,'left',510);
    txt(`${String(i).padStart(2,'0')} / ${String(totalPages).padStart(2,'0')}`,end,1136,14,dark,550,'right')
  }
  async function save(){
    const b=await new Promise((resolve,reject)=>c.toBlob(a=>a?resolve(a):reject(Error('浏览器无法生成 PDF 图像')),'image/jpeg',0.968));
    images.push(new Uint8Array(await b.arrayBuffer()))
  }
  const a=r.agents;
  page(1,'企业 AI 转型诊断报告',r.name);
  rect(l,216,w,192,soft);
  txt(decision?'优先评估流程':'建议试点',l+22,238,15,blue,600);
  txt(a[0].title,l+22,268,26,dark,650,'left',w-272);
  if(a[0].cost)txt('实施人工费  '+a[0].cost,end-22,241,14,dim,500,'right',304);
  if(a[0].duration)txt(a[0].duration,end-22,273,17,body,550,'right',210);
  paragraph(r.reason,l+22,315,w-44,74,17,body,400,1.43);
  txt('企业现状',l,447,22,dark,650);
  txt(r.sample?'虚构案例':'根据访谈整理',end,454,14,dim,400,'right');
  const facts=[['业务领域',r.sector],['团队规模',r.team],['目前的难点',r.pain],['业务量',r.volume],['在用工具',r.tools],['可用资料',r.source],['复核角色',r.approval],['实施限制',r.limit]];
  rows(facts,490,479,w-126);
  rect(l,969,w,1,rule);
  metric('三项合计实施人工费',r.total,l+1,1005,381,25);
  rect(l+419,1005,1,55,rule);
  metric('三项串行工期',r.duration,l+452,1005,271,24);
  await save();
  page(2,'智能体实施建议','试点使用经授权的样本，验收标准由双方确认。');
  a.forEach((ag,i)=>{
    const y=211+i*299;
    rect(l,y,w,1.25,mid);
    txt(String(i+1).padStart(2,'0'),l+1,y+17,18,blue,650);
    txt(ag.title,l+45,y+15,20,dark,650,'left',w-309);
    if(ag.duration&&ag.cost)txt(ag.duration+'    /    '+ag.cost,end,y+19,14,dim,500,'right',248);
    const left=[['问题',ag.problem],['输入',ag.input],['处理',ag.process],['输出',ag.output]];
    const right=[['复核',ag.owner],['例外',ag.guard],['试点',ag.pilot],['验收',ag.kpi]];
    rect(418,y+60,1,215,rule);
    // Use shared baselines across both columns. Reserve a third line only
    // in rows that actually need it.
    const widths=[305,308],columns=[left,right];
    let size=15.5,lead,blocks,pad,counts;
    do{
      set(size);lead=size*1.32;
      blocks=columns.map((pairs,col)=>pairs.map(([,s])=>wrap(s,widths[col])));
      counts=left.map((_,j)=>Math.max(blocks[0][j].length,blocks[1][j].length));
      pad=(218-counts.reduce((n,b)=>n+b*lead,0))/3;
      if(pad>=8||size<=8)break;
      size-=0.25;
    }while(true);
    let yy=y+59;
    counts.forEach((count,j)=>{
      columns.forEach((pairs,col)=>{
        const x=col?435:l+1;
        txt(pairs[j][0],x,yy+1,Math.min(14,size),dim,600);
        blocks[col][j].forEach((text,k)=>txt(text,x+43,yy+lead*k,size,body,400,'left',widths[col]));
      });
      yy+=lead*count+Math.min(pad,29);
    });
  });
  await save();
  page(3,'工期与预算',decision?'以下为三项工作全部实施的估算，首期试点范围与限制见第 4 页。':'以下为三项工作全部实施的估算，建议先验证一项业务流程。');
  rect(l,216,w,106,soft);
  metric('三项合计实施人工费',r.total,l+21,239,370,28);
  rect(l+419,239,1,60,rule);
  metric('单人串行工期',r.duration,l+452,239,250,25);
  txt('分项估算',l,359,21,dark,650);
  const xcol=[l+1,l+211,l+492,end-1],widths=[200,165,107,211];
  rect(l,400,w,1.25,mid);
  ['智能体','基础人日分解','预计工期','实施人工费'].forEach((v,i)=>txt(v,xcol[i],414,14,dim,550,i>=2?'right':'left'));
  rect(l,441,w,1,rule);
  a.forEach((ag,i)=>{
    let y=442+i*67;
    [ag.title,ag.daysText,ag.duration,ag.cost].forEach((v,j)=>{
      const weight=j===0||j===3?600:400;
      let size=15.5;
      set(size,weight);
      while(size>12&&wrap(v,widths[j]).length>1&&j>0){size-=0.25;set(size,weight)}
      const h=wrap(v,widths[j]).length===1?24:13;
      paragraph(v,xcol[j],y+h,widths[j],42,size,j===3?blue:body,weight,1.29,j>=2?'right':'left');
    });
    rect(l,y+66,w,1,rule);
  });
  txt('人日分解依次为资料整理、流程开发、系统对接和测试培训。',l+1,663,14,dim,400);
  const sections=[['实施范围',r.stage],['人日费率与来源',r.rate],['估算方法','区间下限按基础人日乘低档费率计算。上限按各项人日增加 20% 并向上取整后乘高档费率计算。按一人依次实施估算，未计税费、软硬件采购、模型用量和运维。试点估算不构成收益承诺。']];
  sections.forEach(([key,s],i)=>{
    const y=[722,867,953][i],h=[100,44,100][i];
    txt(key,l+1,y,17,dark,650);
    paragraph(s,l+1,y+30,w-2,h,16,body,400,1.43);
  });
  await save();
  if(decision){
    const d=decision;
    page(4,'试点决策依据',d.source);
    rect(l,213,w,123,soft);
    txt('本期决策',l+20,230,15,blue,600);
    paragraph(d.verdict,l+20,258,w-40,68,19,dark,600,1.34);
    rows([['预算与期限',d.bounds],['优先理由',d.why],['试点边界',d.scope],['阶段安排',d.schedule],['停止条件',d.stop],['待确认事项',d.questions],['复核意见',d.review]],354,739,w-123,16,1.4,16);
    await save();
  }
  if(qs.length){
    const clipped=(s,n)=>{const chars=Array.from(clean(s));return chars.length>n?chars.slice(0,n-1).join('')+'…':chars.join('')};
    const trimmed=qs.some(item=>[[item.q,130],[item.a,240],[item.source,60]].some(([value,n])=>Array.from(clean(value)).length>n));
    page(basePages,'决策问答记录','按提问顺序收录最近 '+qs.length+' 条对话。'+(trimmed?'末尾的省略号表示内容节选。':''));
    let y=219;
    qs.forEach((item,i)=>{
      const maxH=Math.min(402,882/qs.length),q=clipped(item.q,130),answer=clipped(item.a,240),source=clipped(item.source,60);
      const col=l+63,textW=w-72;
      let size=qs.length===3?16.5:18,qH,aH,sH,pad;
      do {
        set(size+0.5,600);qH=wrap(q,textW).length*(size+0.5)*1.29;
        set(size);aH=wrap(answer,textW).length*size*1.35;
        set(13);sH=wrap(source,textW).length*13*1.28;
        pad=(maxH-qH-aH-sH-4)/4;
        if(pad>=8||size<=10)break;
        size-=0.25;
      }while(true);
      pad=Math.min(23,pad);
      rect(l,y,w,1.25,mid);
      
      txt('0'+(i+1),l+1,y+pad+4,16,blue,650);
      paragraph(q,col,y+pad+3,textW,qH+1,size+0.5,dark,600,1.29);
      let ay=y+qH+3*pad+3;
      txt('答复',l+1,ay+1,14,dim,600);
      paragraph(answer,col,ay,textW,aH+1,size,body,400,1.35);
      const sy=ay+aH+pad*0.68;
      txt('来源',l+1,sy,13,dim,500);
      paragraph(source,col,sy,textW,sH+1,13,dim,400,1.28);
      y+=maxH;
    });
    await save();
  }
  for(const draw of appendix){draw();await save()}
  for(const draw of quotes){draw();await save()}
  // Byte-counted streams make the xref independent of the number of pages.
  const enc=new TextEncoder(),chunks=[],offset=[0];let len=0;
  const push=value=>{const buf=typeof value==='string'?enc.encode(value):value;chunks.push(buf);len+=buf.length};
  const obj=(id,data)=>{offset[id]=len;push(`${id} 0 obj\n${data}\nendobj\n`)};
  push('%PDF-1.4\n%');push(Uint8Array.of(226,227,207,211,10));
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
  obj(2,'<< /Type /Pages /Kids ['+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] /Count '+images.length+' >>');
  images.forEach((im,i)=>{
    const id=3+i*3;
    obj(id,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.890] /Resources << /XObject << /Img ${id+2} 0 R >> >> /Contents ${id+1} 0 R >>`);
    const content='q 595.276 0 0 841.890 0 0 cm /Img Do Q\n';
    obj(id+1,`<< /Length ${content.length} >>\nstream\n${content}endstream`);
    offset[id+2]=len;
    push(`${id+2} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /BitsPerComponent 8 /ColorSpace /DeviceRGB /Filter /DCTDecode /Length ${im.length} >>\nstream\n`);
    push(im);push('\nendstream\nendobj\n')
  });
  const ref=len;
  push(`xref\n0 ${offset.length}\n0000000000 65535 f \n`);
  offset.slice(1).forEach(o=>push(`${String(o).padStart(10,'0')} 00000 n \n`));
  push(`trailer\n<< /Size ${offset.length} /Root 1 0 R >>\nstartxref\n${ref}\n%%EOF\n`);
  c.width=1;c.height=1;
  return new Blob(chunks,{type:'application/pdf'})
}
