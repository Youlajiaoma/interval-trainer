/* 图表无第三方依赖：不会联网，不修改练习页。 */
(function (root) {
  'use strict';
  const $=id=>document.getElementById(id);
  const names=['纯一度','小二度','大二度','小三度','大三度','纯四度','三全音','纯五度','小六度','大六度','小七度','大七度','纯八度'];
  const fmtPct=(correct,total)=>total?Math.round(100*correct/total)+'%':'—';
  const safeDate=(s)=>s.slice(5).replace('-','/');
  const label=(s,unit,clef)=>s.label?s.label(unit,clef):names[unit];
  function create(tag,cls,text) {
    const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;
  }
  function replace(id,el){$(id).replaceChildren(el);}
  const empty=(message)=>create('p','stats-empty',message);
  let activeCalendarDetail=null;
  function closeCalendarDetail(){
    if(!activeCalendarDetail)return;
    activeCalendarDetail.square.classList.remove('is-selected');
    activeCalendarDetail.square.setAttribute('aria-pressed','false');
    activeCalendarDetail.detail.classList.add('hidden');
    activeCalendarDetail=null;
  }
  document.addEventListener('pointerdown',event=>{
    if(!activeCalendarDetail)return;
    if(activeCalendarDetail.square.contains(event.target)||activeCalendarDetail.detail.contains(event.target))return;
    closeCalendarDetail();
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape')closeCalendarDetail();});
  function renderSummary(s) {
    const t=s.totals, grid=create('div','stats-kpi-list');
    const cards=[['答题总数',t.answered+''],['正确率',fmtPct(t.correct,t.answered)],['练习天数',s.practiceDays+' 天'],['连续练习',s.streak+' 天']];
    for (const [title,value] of cards) {
      const c=create('div','stats-kpi');c.append(create('span','stats-kpi-label',title),create('strong','stats-kpi-value',value));grid.appendChild(c);
    }
    replace('stats-summary',grid);
  }
  function renderTrend(s) {
    const entries=s.trend;
    if (!s.totals.answered){replace('stats-trend',empty('当前时间段还没有答题记录。'));return;}
    // 时间范围过长时聚合到最多 42 个桶；避免全时间数据挤在一根轴上。
    const buckets=[];const bucketWidth=Math.max(1,Math.ceil(entries.length/42));
    for (let i=0;i<entries.length;i+=bucketWidth) {
      const subset=entries.slice(i,i+bucketWidth);
      buckets.push({day:subset[subset.length-1].day,answered:subset.reduce((x,d)=>x+d.answered,0),correct:subset.reduce((x,d)=>x+d.correct,0)});
    }
    const width=680,height=205,left=34,right=12,top=21,bottom=35,graphW=width-left-right,graphH=height-top-bottom;
    const maxNum=Math.max(1,...buckets.map(d=>d.answered));
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox',`0 0 ${width} ${height}`);svg.setAttribute('role','img');
    svg.setAttribute('aria-label','每日答题次数柱状图与每日答题正确率折线图');svg.classList.add('stats-chart');
    const ns='http://www.w3.org/2000/svg';
    function el(tag,attrs){const node=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));svg.append(node);return node;}
    for(let n=0;n<=3;n++){
      const y=top+graphH*(1-n/3);
      el('line',{x1:left,y1:y,x2:width-right,y2:y,stroke:'#35374d','stroke-width':1});
      const txt=el('text',{x:4,y:y+4,fill:'#999bb1','font-size':10});txt.textContent=String(Math.round(maxNum*n/3));
    }
    const slot=graphW/Math.max(1,buckets.length),barW=Math.max(2,Math.min(18,slot*.52));
    const pts=[];
    buckets.forEach((d,i)=>{
      const cx=left+slot*(i+.5);
      const h=d.answered/maxNum*graphH;
      if (d.answered) {const bar=el('rect',{x:cx-barW/2,y:top+graphH-h,width:barW,height:h,rx:Math.min(4,barW/3),fill:'#6e648f'});const ti=document.createElementNS(ns,'title');ti.textContent=`${d.day}：${d.answered} 题`;bar.append(ti);}
      if(d.answered)pts.push(`${cx},${top+graphH*(1-d.correct/d.answered)}`);
    });
    // 不跨越无练习日连接正确率曲线，以免产生不存在的趋势。
    let seg=[];
    function flush(){if(seg.length>1)el('polyline',{points:seg.join(' '),fill:'none',stroke:'#c5a7ff','stroke-width':2.6,'stroke-linecap':'round','stroke-linejoin':'round'});seg=[];}
    buckets.forEach((d,i)=>{
      if(!d.answered){flush();return;}
      const x=left+slot*(i+.5),y=top+graphH*(1-d.correct/d.answered);seg.push(`${x},${y}`);
      el('circle',{cx:x,cy:y,r:Math.min(3.6,Math.max(1.6,slot*.15)),fill:'#c5a7ff'});
    });flush();
    if(buckets.length){const labels=[0,Math.floor((buckets.length-1)/2),buckets.length-1];for(const i of [...new Set(labels)]){
      const x=left+slot*(i+.5);const t=el('text',{x,y:height-9,fill:'#9698b0','font-size':11,'text-anchor':'middle'});t.textContent=safeDate(buckets[i].day);
    }}
    const wrap=create('div','stats-chart-wrap');wrap.append(svg);
    const leg=create('div','stats-legend');leg.append(create('span','legend-bars','答题数'),create('span','legend-line','正确率'));wrap.append(leg);
    replace('stats-trend',wrap);
  }
  function renderCalendar(s,now){
    closeCalendarDetail();
    const calendarRoot=$('stats-calendar'),viewportWidth=root.innerWidth||390,gap=viewportWidth<=620?3:4;
    const calendarWidth=Number(calendarRoot.clientWidth)||Math.max(180,Math.min(900,viewportWidth-(viewportWidth<=620?58:88)));
    const previousSquare=Math.max(1,(calendarWidth-gap*6)/7-2),preferredSquare=previousSquare*2/3;
    const columns=Math.max(1,Math.round((calendarWidth+gap)/(preferredSquare+2+gap)));
    const days=s.period==='all'&&s.calendarForDays?s.calendarForDays(columns*7):s.trend;
    const displayColumns=Math.max(1,Math.ceil(days.length/7));
    const targetSquare=Math.max(1,Math.min(preferredSquare,(calendarWidth-gap*(displayColumns-1))/displayColumns));
    const activityValues=[...new Set(days.map(day=>Number(day.answered)||0).filter(count=>count>0))].sort((a,b)=>a-b);
    const activityLevels=new Map(activityValues.map((count,index)=>[
      count,activityValues.length===1?4:Math.round(index*6/(activityValues.length-1))+1
    ]));
    const wrap=create('div','stats-calendar-wrap');
    const daysEl=create('div','stats-heatmap');
    daysEl.style.gridTemplateRows='repeat(7,minmax(0,1fr))';
    daysEl.style.gridTemplateColumns=`repeat(${displayColumns},${targetSquare}px)`;
    daysEl.style.justifyContent=displayColumns===1?'center':'space-between';
    const detail=create('div','stats-heat-detail hidden');
    detail.id='stats-calendar-detail';detail.setAttribute('role','status');detail.setAttribute('aria-live','polite');
    function positionDetail(square){
      const squareRect=square.getBoundingClientRect(),detailWidth=detail.offsetWidth||280,detailHeight=detail.offsetHeight||52;
      if(!Number.isFinite(squareRect.left))return;
      const viewWidth=root.innerWidth||390,viewHeight=root.innerHeight||800,gap=10,edge=12;
      const centerX=squareRect.left+squareRect.width/2,centerY=squareRect.top+squareRect.height/2;
      const rightLeft=squareRect.right+gap,leftLeft=squareRect.left-detailWidth-gap;
      let left,top,side;
      if(rightLeft+detailWidth<=viewWidth-edge){
        side='right';left=rightLeft;top=Math.max(edge,Math.min(centerY-detailHeight/2,viewHeight-detailHeight-edge));
      }else if(leftLeft>=edge){
        side='left';left=leftLeft;top=Math.max(edge,Math.min(centerY-detailHeight/2,viewHeight-detailHeight-edge));
      }else{
        left=Math.max(edge,Math.min(centerX-detailWidth/2,viewWidth-detailWidth-edge));
        if(squareRect.top-detailHeight-gap>=edge){side='top';top=squareRect.top-detailHeight-gap;}
        else{side='bottom';top=squareRect.bottom+gap;}
      }
      detail.style.left=`${Math.round(left)}px`;detail.style.top=`${Math.round(top)}px`;
      detail.style.setProperty('--stats-heat-arrow-x',`${Math.round(Math.max(16,Math.min(detailWidth-16,centerX-left)))}px`);
      detail.style.setProperty('--stats-heat-arrow-y',`${Math.round(Math.max(16,Math.min(detailHeight-16,centerY-top)))}px`);
      detail.dataset.side=side;
    }
    function showDetail(d,square){
      if(activeCalendarDetail?.square===square){closeCalendarDetail();return;}
      closeCalendarDetail();
      for(const item of daysEl.children){item.classList.remove('is-selected');item.setAttribute('aria-pressed','false');}
      square.classList.add('is-selected');square.setAttribute('aria-pressed','true');
      const [year,month,day]=d.day.split('-').map(Number),date=`${year} 年 ${month} 月 ${day} 日`;
      detail.textContent=d.answered
        ? `${date} · 答题 ${d.answered} 题 · 正确 ${d.correct} 题 · 正确率 ${fmtPct(d.correct,d.answered)}`
        : `${date} · 没有练习记录`;
      detail.classList.remove('hidden');
      activeCalendarDetail={square,detail};positionDetail(square);
    }
    for(const d of days){
      const square=create('button','stats-heat');square.type='button';
      square.style.width=`${targetSquare}px`;square.style.height=`${targetSquare}px`;
      const n=d.answered;
      square.dataset.level=String(n===0?0:activityLevels.get(Number(n))||1);
      square.setAttribute('aria-label',`${d.day}：${n} 题，正确率 ${fmtPct(d.correct,n)}，点击查看详情`);
      square.setAttribute('aria-controls','stats-calendar-detail');square.setAttribute('aria-pressed','false');
      square.addEventListener('click',()=>showDetail(d,square));
      daysEl.appendChild(square);
    }
    wrap.append(daysEl);
    const caption=create('div','stats-heat-caption');caption.append(create('span','',`${Math.max(0,days.length-1)} 天前`),create('span','','今天'));
    wrap.append(caption,detail);replace('stats-calendar',wrap);
    if(!Number(calendarRoot.clientWidth)&&root.requestAnimationFrame)root.requestAnimationFrame(()=>{if(Number(calendarRoot.clientWidth))renderCalendar(s,now);});
  }
  function renderIntervals(s){
    const wrap=create('div','stats-interval-list');
    const observed=(s.directional?s.byDirection:s.byInterval).filter(i=>i.answered>0).sort((a,b)=>
      a.correct/a.answered-b.correct/b.answered || b.answered-a.answered);
    if(!observed.length){replace('stats-intervals',empty(`练习后这里会显示各${s.unit||'音程'}的正确率。`));return;}
    for(const row of observed){
      const item=create('div','stats-interval-row');
      item.append(create('span','stats-interval-name',`${row.direction===1?'↑ ':row.direction===-1?'↓ ':''}${label(s,row.semi,row.clef)}`));
      const track=create('div','stats-interval-track'),fill=create('span','stats-interval-fill');
      fill.style.width=(100*row.correct/row.answered).toFixed(2)+'%';track.append(fill);item.append(track);
      item.append(create('span','stats-interval-value',`${fmtPct(row.correct,row.answered)}  ·  ${row.correct}/${row.answered}`));wrap.append(item);
    }
    replace('stats-intervals',wrap);
  }
  function renderConfusions(s){
    const rows=(s.directional?s.directionConfusions:s.confusions).slice(0,7);
    if(!rows.length){replace('stats-confusions',empty('目前没有误判记录。'));return;}
    const wrap=create('div','stats-confusion-list');
    for(const r of rows){const line=create('div','stats-confusion-row');
      line.append(create('span','',`${r.direction===1?'↑ ':r.direction===-1?'↓ ':''}${label(s,r.actual,r.clef)} → ${label(s,r.chosen,r.clef)}`),create('strong','',`${r.count} 次`));wrap.append(line);
    }replace('stats-confusions',wrap);
  }
  function readReview(review,enabled,period,now){
    const s=review.statistics(period,now),current=review.analysis(enabled,now);
    const calendarForDays=days=>review.statistics(days,now).trend;
    return {...s,last49:calendarForDays(49),calendarForDays,yesterdayWrong:current.yesterdayWrong,
      due:current.due.length,storageAvailable:review.storageAvailable};
  }
  function init(getStatistics){
    const select=$('stats-period');
    let resizeTimer=null;
    function render(){
      // A page kept open across updates can retain the former note-only hiding class.
      $('stats-dialog').classList.remove('sight-stats-active');
      const now=Date.now();const value=select.value;
      const s=getStatistics(value==='all'?'all':Number(value),now);
      $('stats-performance-title').textContent=`各${s.unit||'音程'}表现`;
      $('stats-confusions-title').textContent=`易混淆${s.unit||'音程'}`;
      renderSummary(s);renderTrend(s);renderCalendar(s,now);renderIntervals(s);renderConfusions(s);
      const warn=$('stats-storage-warning');warn.textContent=s.storageAvailable && window.IntervalPwaStorageAdapter?.available !== false?'记录自动保存在本机 IndexedDB。卸载应用或清除站点数据仍可能丢失，建议定期导出备份。':(window.IntervalPwaStorageAdapter?.failureMessage || '本浏览器不允许持久保存记录！请勿依赖当前练习数据。');
    }
    select.addEventListener('change',() => root.TonaloomMotion.content($('stats-panels'),render));
    if(root.addEventListener)root.addEventListener('resize',()=>{
      if(!$('stats-dialog').open)return;
      root.clearTimeout(resizeTimer);resizeTimer=root.setTimeout(render,120);
    },{passive:true});
    return {render};
  }
  root.IntervalStats=Object.freeze({init,readReview});
})(typeof window!=='undefined'?window:globalThis);
