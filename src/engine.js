
'use strict';
const $=id=>document.getElementById(id), pick=id=>plans.find(c=>c.id===id), fmt=v=>v.toLocaleString('zh-CN'), code=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),trim=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s,clean=s=>s.replace(/[。，；、.,!！\s]+$/,'');
const dateText=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
const words={
 industrial:'定制询价 工业泵 泵业 附加费 定制泵 毛利底线 核价 毛利 图号 定制件 工业报价 报价底线',
 event:'活动搭建 会展 展览 展陈 展会 舞台 物料 点位 背景板 桁架 装车 改稿 布展 展台 撤场',
 retail:'烘焙 面包 连锁蛋糕 蛋糕房 糕点 甜品 中央厨房 售罄 排产 报损 跨店 调拨 余量 剩余 临期',
 factory:'加工厂 制造 工厂 五金 工单 图纸 改图 版次 机加工 金属 工艺 车间 质检 出货 批次 装箱',
 service:'售后 客服 退款 客诉 咨询 退货 投诉 退换 评价 回答 回复 工单分流 重复提问 差评 解答 客户服务',
 sales:'线索 报价 跟单 销售 商机 客户跟进 转化 回访 询价 丢单 拜访 销售跟进 成交 潜客 客户跟踪 经销商 续约 拜访记录',
 ops:'订单 履约 打单 物流 出库 录入 配送 发货 订单号 对单 错单 漏单 抄单 收货 库存 快递 错发 下单',
 knowledge:'知识 培训 入职 制度 考核 新人 上岗 学习 教学 教育 资料检索 标准流程 SOP 知识库 课程 教师',
 admin:'文档 对账 财务 合同 核验 发票 会议 纪要 报销 审核 协作 对比 归档 文件 表单 审批 催办'
};
const labels={industrial:'工业定制与核价',event:'会展变更与物料',retail:'烘焙排产与调拨',factory:'加工工单与出货',service:'客户咨询与售后',sales:'销售跟进与报价',ops:'订单录入与履约',knowledge:'企业知识与培训',admin:'文档审核与协作'};
const primaryHints={industrial:['询价 版本 毛利 附加费 报价 定制 单价','追溯 追查 图号 变更','审计 历史 费率'],event:['改稿 变更 尺寸 改尺寸 版本 改版','单价 报价 错价 漏报','装车 漏装 发车'],retail:['排产 预订 产量','门店 调拨 跨店','报损 损耗 原因'],factory:['图纸 改图 版次 版本','交期 进度 停滞','出货 质检 批次'],
 service:['分流 转给 路由 分单','答复 回答 回复 政策 退货','跟进 逾期 超时 超期 工单'],
 sales:['交接 需求 交班','报价 询价 单价 折扣','跟进 回访 线索 商机'],
 ops:['录入 抄单 错单 漏单','进度 延期 超期 交期','对账 签收 回单 拆单'],
 knowledge:['查找 检索 制度 搜索','陪练 培训 新人 入职','更新 过期 修订'],
 admin:['发票 审批 报销 必填 材料','会议 纪要 催办','版本 条款 合同 文稿']};
function match(a){
 let ranked=plans.map(p=>{
  let score=0,keys=[];
  for(let w of words[p.id].split(' ')){
   const text=w.toLowerCase(),hit=(a.pain||'').toLowerCase().includes(text),sect=(a.sector||'').toLowerCase().includes(text);
   if(hit||sect){score+=(hit?4:0)+(sect?2:0)+Number(text.length>2);keys.push(w)}
  }
  return {id:p.id,score,keys}
 }).sort((x,y)=>y.score-x.score);
 return ranked[0].score?ranked[0]:null
}
function recommend(c,a){
 const grams=s=>{let seen=new Set();for(let i=0;i<s.length-1;i++){let k=s.slice(i,i+2);if(/^[\u4e00-\u9fa5]{2}$/.test(k)&&!['客户','工作','问题','需要','容易','系统','记录','现在','处理','使用','我们','每日','常常','没有'].includes(k))seen.add(k)}return [...seen]};
 return c.agents.map((o,i)=>{
   const t=grams(a.pain).filter(k=>(o.title+o.process+o.problem+o.input).includes(k)),h=(primaryHints[c.id]?.[i]||'').split(' ').filter(k=>k&&a.pain.includes(k));
   let score=t.length+3*h.length;
   return {...o,score,evidence:h.sort((a,b)=>b.length-a.length).filter((s,i,list)=>!list.slice(0,i).some(d=>d.includes(s))),i}
 }).sort((x,y)=>y.score-x.score||x.i-y.i);
}
const money=(n,h,r)=>'¥'+fmt(n*r.low*8)+' – '+fmt(h*r.high*8);
const period=(n,h)=>n+'–'+h+' 个工作日';
function diagnose(a,rate){
 const c=pick(a.flow),ranked=aiDraft?.agents || recommend(c,a),caps=limitsFor(a);
 let scarce=/暂无|还没|没有|无记录|无资料|未整理|待整理|无样本|不完整|^无$|纸质|手写|缺失/.test(a.source),
 isolate=caps.isolated||/内网|敏感|保密|私有|本地部署|不出|脱敏|离线/.test(a.limit),join=!/无接口|没.*接口|不能对接|无系统|只读|仅.*文件|不.*集成|不要.*接口|不.*对接|无需.*接口/.test(a.limit)&&/接口联调|对接|API|同步接入|系统集成|读接口|接口接入/i.test(a.limit),
 stage=[scarce?'先整理少量授权样本，每项资料整理加 2 人日。':'以现有资料可做抽样为前提。',join?'预留一个已开放的只读接口，每项对接加 2 人日。':'首期用文件导入，不回写业务系统。',isolate?'隔离环境由企业提供，各项权限测试加 1 人日。':'用脱敏副本测试。'].join('');
 const scoped=clean(a.approval),agents=ranked.map((o,i)=>{
  let ds=o.days.slice();if(c.id==='industrial'&&i===0)ds=ds.map((x,j)=>Math.max(x,[1,3,0,2][j])); if(scarce)ds[0]+=2;if(join)ds[2]+=2;if(isolate)ds[3]++;
  let n=ds.reduce((v,j)=>v+j,0),h=Math.ceil(n*1.2);
  let owner=o.owner;
  if(!aiDraft&&c.approval!==a.approval)owner=c.name?scoped+'负责复核，另确认岗位分工。':scoped+'牵头。'+o.owner;
  return {...o,problem:(!aiDraft&&a.name!==c.name&&c.name?'待核实的风险，'+o.problem.replace('两车间','相关车间').replace('同一订单拆批出货','若同一订单拆批出货'):o.problem),evidence:o.evidence||[],owner,ds,n,h,cost:money(n,h,rate),duration:period(n,h),daysText:ds.join(' + ')+' = '+n+' 人日'}
 });
 let n=agents.reduce((v,j)=>v+j.n,0),h=agents.reduce((v,j)=>v+j.h,0),first=agents[0];
 let trigger=first.evidence.length?'提到“'+first.evidence.slice(0,2).join('、')+'”':'确认了“'+labels[a.flow]+'”流程';
 let reason=aiDraft?aiDraft.why:trim('访谈中'+trigger+'，建议从'+first.title+'开始。'+(scarce?'先整理授权样本，资料补齐后再测试。':'')+first.pilot,84);
 const multiple=/分店|家店|门店|车间|分部|分公司|个团队/.test(a.team);
 let scope=multiple?'先选一个门店或作业单元验证，再考虑跨组使用。':/暂未统计|不清|未知/.test(a.volume)?'先记录一周处理量，再确认抽样规模。':'先回放历史记录，样本不足时顺延测试。';
 if(/跨店/.test(first.title))scope='先选同一区域的两家店核对可调数量。';
 if(/系统|ERP|CRM/i.test(a.tools)&&!join)scope+= '仅取授权导出件。';
 if(c.id==='factory')scope='先选一个车间，用现有工单回放。';
 if(c.id==='retail')scope='先选同一区域的两家门店进行小范围验证。';
 if(scarce)scope='资料不足时暂停上线，先补齐样本。';
 let sourceLabel=rate.custom?'访谈中设定的测算费率':'演示假设，非市场询价';
 let notes=scarce?'先请'+scoped+'整理一批可复核的样本，样本不足则暂缓上线。':'由'+scoped+'先核对所需字段与可用资料，缺失项补齐后再试跑。';
 return {...a,caps,extra:(scarce?2:0)+(join?2:0)+(isolate?1:0),date:dateText(),stage:stage+scope,reason,notes,workflow:labels[c.id],rate:`${sourceLabel}。每人日按 8 小时，综合单价 ¥${fmt(rate.low)}–${fmt(rate.high)}/小时，折合 ¥${fmt(rate.low*8)}–${fmt(rate.high*8)}/人日。`,total:money(n,h,rate),duration:period(n,h),n,h,agents,ratePlan:{...rate}}
}
const questions=[
 ['name','这次为哪家企业做诊断？','可以只写简称或代号，请勿输入真实客户隐私。',24,'例如，青禾商贸',[]],
 ['sector','你们主要做什么业务？','用一句短语描述行业和主营业务。',24,'例如，连锁餐饮、设备销售', ['活动搭建','连锁烘焙','金属加工','社区零售','教育服务','企业服务']],
 ['team','有多少人或几家门店参与这项业务？','请说下团队规模，也可以带上岗位分工。',30,'例如，三家门店，12 人',['1–5 人','6–20 人','21–50 人','51–100 人','100 人以上']],
 ['pain','最近哪件事最费力，或者最容易做错？','讲一个实际场景，我会据此推荐优先检查的流程。',200,'例如，客户改了要求，报价员却还在用旧版清单',[]],
 ['flow','这次先检查哪一段流程？','请从下方选择最接近的一项，系统会据此调整后续访谈。',20,'',[]],
 ['volume','这项工作通常每月要处理多少？','可以估个范围，方便安排第一轮试点的规模。',36,'例如，每月 300 笔，有时集中在月底',['每月不到 50 笔','每月 50–500 笔','每月 500 笔以上','暂未统计']],
 ['tools','这项工作目前用什么工具完成？','只需要工具名称，无需上传原始文件。',55,'例如，微信收集，再录入 ERP',['微信与 Excel','纸质单据','企业微信与共享表格','本地 ERP','CRM 与邮件']],
 ['source','哪些资料可以拿来做试点？','请描述可用的资料类型和完整程度。',55,'例如，近一个月已脱敏的订单表',['暂无可用记录','只有纸质资料','有脱敏表格','散落的聊天记录，待整理']],
 ['approval','谁负责核对结果并拍板？','请填写岗位，保留关键决策的人工复核。',30,'例如，运营主管',['负责人','门店店长','项目经理','销售主管','运营主管','部门经理']],
 ['limit','试点的预算上限、交付期限和数据限制是什么？','可合在一句话里。未明确的条件会标为待确认，敏感原件请勿粘贴。',180,'例如，总预算2万元，10个工作日，只读 ERP，图纸不外发',['总预算2万元，10个工作日，ERP只读','仅在内网运行，所有数据禁止外发','暂未明确，先用脱敏样本']]
];
const prompts={industrial:'仅限本地的版次索引、材料规则表或审批依据',event:'改稿记录、点位表或装车单',retail:'销售明细、报损表或各店盘点记录',factory:'图纸版本目录、工单或出货台账',sales:'询价邮件、客户跟进记录或历史报价',service:'客服对话、处理规范或售后记录',knowledge:'培训手册、制度文件或常见问题',ops:'订单导出表、物流轨迹或签收单',admin:'历史文档、审核清单或会议纪要'};
const formula='低值按基础人日乘低档费率，高值按各项人日上浮 20% 后向上取整乘高档费率。单人串行，不含税费、软硬件采购、模型用量和运维。仅供试点讨论，不承诺收益。';

