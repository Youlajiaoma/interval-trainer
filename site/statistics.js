/* 图表无第三方依赖：不会联网，不修改练习页。 */
(function (root) {
  'use strict';
  const $=id=>document.getElementById(id);
  const fmtPct=(correct,total)=>total?Math.round(100*correct/total)+'%':'—';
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
    const t=s.totals,grid=create('div','stats-kpi-list');
    const recent7=s.recent7||{answered:0,correct:0};
    const cards=[[s.totalLabel||'答题总数',String(t.answered)],
      ['正确率',s.accuracyUnavailable?'—':fmtPct(t.correct,t.answered)],
      ['练习天数',String(s.practiceDays)],
      ['近七天正确率',s.accuracyUnavailable?'—':fmtPct(recent7.correct,recent7.answered)]];
    for(const [title,value] of cards){
      const c=create('div','stats-kpi');c.append(create('span','stats-kpi-label',title),create('strong','stats-kpi-value',value));grid.appendChild(c);
    }
    replace('stats-summary',grid);
  }
  function renderCalendar(s,now){
    closeCalendarDetail();
    const calendarRoot=$('stats-calendar'),viewportWidth=root.innerWidth||390,gap=viewportWidth<=620?3:4;
    const calendarWidth=Number(calendarRoot.clientWidth)||Math.max(180,Math.min(900,viewportWidth-(viewportWidth<=620?58:88)));
    const previousSquare=Math.max(1,(calendarWidth-gap*6)/7-2),targetSquare=previousSquare*2/3;
    const columns=Math.max(1,Math.round((calendarWidth+gap)/(targetSquare+2+gap)));
    const days=s.calendarForDays?s.calendarForDays(columns*7):s.last49;
    const activityValues=[...new Set(days.map(day=>Number(day.answered)||0).filter(count=>count>0))].sort((a,b)=>a-b);
    const activityLevels=new Map(activityValues.map((count,index)=>[
      count,activityValues.length===1?4:Math.round(index*6/(activityValues.length-1))+1
    ]));
    const wrap=create('div','stats-calendar-wrap');
    const daysEl=create('div','stats-heatmap');
    daysEl.style.gridTemplateRows='repeat(7,minmax(0,1fr))';
    daysEl.style.gridTemplateColumns=`repeat(${Math.max(1,Math.ceil(days.length/7))},minmax(0,1fr))`;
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
        ? s.accuracyUnavailable ? `${date} · 翻看闪卡 ${d.answered} 张`
          : `${date} · 答题 ${d.answered} 题 · 正确 ${d.correct} 题 · 正确率 ${fmtPct(d.correct,d.answered)}`
        : `${date} · 没有练习记录`;
      detail.classList.remove('hidden');
      activeCalendarDetail={square,detail};positionDetail(square);
    }
    for(const d of days){
      const square=create('button','stats-heat');square.type='button';
      const n=d.answered;
      square.dataset.level=String(n===0?0:activityLevels.get(Number(n))||1);
      square.setAttribute('aria-label',s.accuracyUnavailable
        ? `${d.day}：翻看闪卡 ${n} 张，点击查看详情`
        : `${d.day}：${n} 题，正确率 ${fmtPct(d.correct,n)}，点击查看详情`);
      square.setAttribute('aria-controls','stats-calendar-detail');square.setAttribute('aria-pressed','false');
      square.addEventListener('click',()=>showDetail(d,square));
      daysEl.appendChild(square);
    }
    wrap.append(daysEl);
    const caption=create('div','stats-heat-caption');caption.append(create('span','',`${Math.max(0,days.length-1)} 天前`),create('span','','今天'));
    wrap.append(caption,detail);replace('stats-calendar',wrap);
    if(!Number(calendarRoot.clientWidth)&&root.requestAnimationFrame)root.requestAnimationFrame(()=>{if(Number(calendarRoot.clientWidth))renderCalendar(s,now);});
  }
  function readReview(review,enabled,period,now){
    const s=review.statistics(period,now),current=review.analysis(enabled,now);
    const recent7=review.statistics(7,now).totals;
    const calendarForDays=days=>review.statistics(days,now).trend;
    return {...s,recent7:{answered:recent7.answered,correct:recent7.correct},
      last49:calendarForDays(49),calendarForDays,yesterdayWrong:current.yesterdayWrong,
      due:current.due.length,storageAvailable:review.storageAvailable};
  }
  function init(getStatistics){
    let resizeTimer=null;
    function render(){
      // A page kept open across updates can retain the former note-only hiding class.
      $('stats-dialog').classList.remove('sight-stats-active');
      const now=Date.now();
      const s=getStatistics('all',now);
      renderSummary(s);renderCalendar(s,now);
      const warn=$('stats-storage-warning');warn.textContent=s.storageAvailable && window.IntervalPwaStorageAdapter?.available !== false?'记录自动保存在本机 IndexedDB。卸载应用或清除站点数据仍可能丢失，建议定期导出备份。':(window.IntervalPwaStorageAdapter?.failureMessage || '本浏览器不允许持久保存记录！请勿依赖当前练习数据。');
    }
    if(root.addEventListener)root.addEventListener('resize',()=>{
      if(!$('stats-dialog').open)return;
      root.clearTimeout(resizeTimer);resizeTimer=root.setTimeout(render,120);
    },{passive:true});
    return {render};
  }
  root.IntervalStats=Object.freeze({init,readReview});
})(typeof window!=='undefined'?window:globalThis);
