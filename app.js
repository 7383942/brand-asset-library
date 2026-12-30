/* 用推 · 种草投放资产库 — 基于乐纯 UI v1.1 */
(function(){
'use strict';

var LS={
  get:function(k,d){try{var v=localStorage.getItem(k);return v?JSON.parse(v):d;}catch(e){return d;}},
  set:function(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}
};
var KEYS={
  filters:'ytal-v02-filters', sort:'ytal-v02-sort', favs:'ytal-v02-favs', tab:'ytal-v02-tab'
};
var FILTER_KEYS=['month','sku','platform','channel','ctype','tier','direction','reported','hot'];
var TOP_FILTERS=[
  {key:'month',label:'月份'},
  {key:'sku',label:'SKU线'},
  {key:'platform',label:'平台'},
  {key:'channel',label:'渠道'}
];
var MORE_GROUPS=[
  {key:'ctype',label:'内容形式'},
  {key:'tier',label:'达人层级'},
  {key:'direction',label:'内容方向',wrap:true},
  {key:'reported',label:'报备 / 水下'},
  {key:'hot',label:'爆文候选'}
];
var DIM_LABEL={platform:'平台',ctype:'内容形式',tier:'达人层级',channel:'渠道'};
var NUM_KEYS={cost:1,pv:1,likes:1,cpm:1};
var TEXT_KEYS={date:1,sku:1,product:1,platform:1,ctype:1,creator:1,tier:1,channel:1,direction:1,hot:1};

var DATA=null;
var STATE=(function(){var s=LS.get(KEYS.filters,{});var out={};FILTER_KEYS.forEach(function(k){out[k]=(s&&s[k])?s[k]:'ALL';});return out;})();
var TAB=LS.get(KEYS.tab,'all');
var SORT=(function(){var s=LS.get(KEYS.sort,null);return (s&&s.key)?{key:s.key,dir:s.dir||-1}:{key:'date',dir:-1};})();
var FAVS=LS.get(KEYS.favs,{})||{};
var DIM_TAB='platform';
var SEARCH_OPEN=false;
var MORE_OPEN=false;
var TIME_ANCHOR=null;
var TIP_TIMER=null;

function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(m){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m];});}
function attr(v){return esc(v);}
function norm(v){return (v==null||v==='')?'未标注':String(v);}
function siteBase(){return location.origin+location.pathname.replace(/[^\/]*$/,'');}
function assetPerma(id){return siteBase()+'#asset/'+encodeURIComponent(id);}
function sourceOf(r){
  if(!r||!DATA)return null;
  var list=DATA.sources||[];
  for(var i=0;i<list.length;i++){
    var s=list[i];
    if(r.sourceUrl&&(s.original===r.sourceUrl||s.url===r.sourceUrl))return s;
  }
  if(r.sourceMonth){
    var mm=String(r.sourceMonth).slice(5,7);
    for(var j=0;j<list.length;j++){
      if(list[j].id==='M'+parseInt(mm,10))return list[j];
    }
  }
  return null;
}
function sourcePerma(s){return s&&s.url?siteBase()+s.url:'';}
function labelOf(v){return v==='ALL'?'全部':norm(v);}
function fmtW(v,dec){if(v==null||v===''||isNaN(Number(v)))return '';var n=Number(v);if(Math.abs(n)>=10000){return (n/10000).toFixed(dec==null?1:dec).replace(/\.0$/,'')+'w';}return n.toLocaleString('en-US',{maximumFractionDigits:dec==null?0:dec});}
function fmtCpm(v){if(v==null||v===''||isNaN(Number(v)))return '';var n=Number(v);return (Math.round(n*10)/10).toLocaleString('en-US',{maximumFractionDigits:1});}
function fmtPct(v){if(v==null||v===''||isNaN(Number(v)))return '';return Math.round(Number(v)*100)+'%';}
function fmtRaw(v,dec){if(v==null||v===''||isNaN(Number(v)))return '';return Number(v).toLocaleString('en-US',{maximumFractionDigits:dec==null?2:dec});}
function countBy(rows,key){var m={};rows.forEach(function(r){var v=norm(r[key]);m[v]=(m[v]||0)+1;});return m;}
function uniqCount(rows,key){var s={};rows.forEach(function(r){var v=r[key];if(v!=null&&v!=='')s[v]=1;});return Object.keys(s).length;}

function matchFilter(r,key,val){
  if(!val||val==='ALL')return true;
  return norm(r[key])===val;
}
function filtersActive(){return FILTER_KEYS.some(function(k){return STATE[k]&&STATE[k]!=='ALL';});}
function rowsBase(){return DATA.rows.filter(function(r){return FILTER_KEYS.every(function(k){return matchFilter(r,k,STATE[k]);});});}
function rowsForExcluding(exclude){
  var ex={};exclude.forEach(function(k){ex[k]=1;});
  return DATA.rows.filter(function(r){return FILTER_KEYS.every(function(k){return ex[k]||matchFilter(r,k,STATE[k]);});});
}
function sortRows(rows){
  var k=SORT.key,dir=SORT.dir;
  return rows.slice().sort(function(a,b){
    var av=a[k],bv=b[k];
    var an=(av==null||av===''),bn=(bv==null||bv==='');
    if(TEXT_KEYS[k]){
      if(an&&bn)return 0; if(an)return 1; if(bn)return -1;
      return String(av).localeCompare(String(bv),'zh-Hans-CN')*dir;
    }
    if(an&&bn)return 0; if(an)return 1; if(bn)return -1;
    return (Number(av)-Number(bv))*dir;
  });
}
function rowsVisible(){
  var rows=rowsBase();
  if(TAB==='brand')rows=rows.filter(function(r){return r.scope==='品牌市场';});
  else if(TAB==='cut')rows=rows.filter(function(r){return r.scope==='切果NOW';});
  else if(TAB==='fav')rows=rows.filter(function(r){return !!FAVS[r.id];});
  return sortRows(rows);
}
function saveState(){LS.set(KEYS.filters,STATE);LS.set(KEYS.tab,TAB);LS.set(KEYS.sort,SORT);LS.set(KEYS.favs,FAVS);}
function setFilter(key,val){
  if(FILTER_KEYS.indexOf(key)<0)return;
  STATE[key]=(STATE[key]===val && val!=='ALL')?'ALL':val;
  saveState();
  renderDataModules();
  syncUI();
}
function resetAll(){
  FILTER_KEYS.forEach(function(k){STATE[k]='ALL';});
  closeTime();
  TAB='all';
  saveState();
  closeMenus();
  renderDataModules();
  syncUI();
}
function emptyState(title,desc,action){
  return '<div class="lc-state"><div class="t">'+esc(title)+'</div><div class="d">'+esc(desc)+'</div>'+(action||'')+'</div>';
}
function clearAction(){return '<span class="x" data-clear="1">清除筛选</span>';}
function setHost(id,html){var el=document.getElementById(id);if(el)el.innerHTML=html;}
function emptyFor(id,title,desc,action){
  var el=document.getElementById(id);
  if(!el)return;
  el.innerHTML=emptyState(title,desc,action);
  el.classList.add('is-empty');
}

/* ---------------- data load ---------------- */
function loadData(){
  showLoading();
  var url;
  try{url=new URL('data.json',location.href).href+'?t='+Date.now();}catch(e){url='data.json?t='+Date.now();}
  fetch(url,{cache:'no-store'}).then(function(res){
    if(!res.ok)throw new Error('HTTP '+res.status);
    return res.json();
  }).then(function(d){
    if(!d||!d.rows||!d.meta)throw new Error('数据格式错误');
    DATA=d;
    // drop stale saved filters that no longer exist in this dataset
    FILTER_KEYS.forEach(function(k){
      if(STATE[k]&&STATE[k]!=='ALL'){
        var vals={};DATA.rows.forEach(function(r){vals[norm(r[k])]=1;});
        if(!vals[STATE[k]])STATE[k]='ALL';
      }
    });
    if(!['all','brand','cut','fav'].includes(TAB))TAB='all';
    saveState();
    initSearch();
    buildFilterUI();
    renderTopMeta();
    renderStaticModules();
    renderDataModules();
    syncUI();
    applyHash();
  }).catch(function(err){
    showError(err&&err.message?err.message:'网络错误');
  });
}
function showLoading(){
  var sk='<div class="lc-skel">'+Array(8).join('<i></i>')+'</div>';
  ['kpis','skudist','platformBody','tableHost','skumonthBody','topBody','sourcesBody','governanceBody'].forEach(function(id){
    var el=document.getElementById(id);if(!el)return;
    el.classList.remove('is-empty');
    el.innerHTML=sk;
  });
}
function showError(msg){
  var html='<div class="lc-state err"><div class="t">数据加载失败</div><div class="d">'+esc(msg)+' · 请检查网络后重试</div><span class="x" data-retry="1">重试</span></div>';
  ['kpis','skudist','platformBody','tableHost','skumonthBody','topBody','sourcesBody','governanceBody'].forEach(function(id){
    var el=document.getElementById(id);if(!el)return;
    el.classList.remove('is-empty');
    el.innerHTML=html;
  });
}

/* ---------------- header / meta ---------------- */
function renderTopMeta(){
  var m=DATA.meta;
  var h1=document.getElementById('h1');if(h1)h1.textContent=m.title||'用推 · 种草投放资产库';
  var chip=document.getElementById('chip');if(chip)chip.textContent=(m.version||'v0.2')+' · 数据至 '+(m.asOf||m.generated||'');
  var gt=document.getElementById('govTag');if(gt)gt.textContent=(m.version||'v0.2')+' · '+(m.asOf||'');
  var dc=document.getElementById('directionCount');if(dc)dc.textContent='有源 '+(m.directionCovered||0)+' / '+m.total;
}

/* ---------------- filter UI ---------------- */
function valuesFor(key){
  var cnt=countBy(DATA.rows,key);
  var vals=Object.keys(cnt);
  if(key==='month')vals=(DATA.meta.months||vals).filter(function(m){return cnt[m];});
  else if(key==='sku')vals=(DATA.meta.skus||vals).filter(function(s){return cnt[s];});
  else if(key==='hot')vals=['是','否'].filter(function(v){return cnt[v];});
  else vals.sort(function(a,b){return (cnt[b]-cnt[a])||a.localeCompare(b,'zh-Hans-CN');});
  return vals;
}
function optHtml(key,v,kind,wrap){
  var label=labelOf(v);
  var cls=kind==='more'?('fopt'+(wrap?' wrap':'')):('dd-item'+(wrap?' wrap':''));
  var ck='<svg class="ck" viewBox="0 0 10 8"><path d="M1 4l2.5 2.5L9 1"/></svg>';
  if(kind==='more')return '<div class="'+cls+'" data-key="'+attr(key)+'" data-val="'+attr(v)+'" data-tip="按'+esc(label)+'筛选"><span class="t">'+esc(label)+'</span>'+ck+'</div>';
  return '<div class="'+cls+'" data-key="'+attr(key)+'" data-val="'+attr(v)+'">'+esc(label)+'<span class="sub">'+esc(label==='全部'?'':label)+'</span>'+ck+'</div>';
}
function buildFilterUI(){
  var bar=document.getElementById('filterBar');if(!bar)return;
  var html='';
  TOP_FILTERS.forEach(function(f){
    var vals=valuesFor(f.key);
    var opts='<div class="dd-item" data-key="'+attr(f.key)+'" data-val="ALL">全部</div>';
    vals.forEach(function(v){opts+=optHtml(f.key,v,'dd',false).replace(/<span class="sub">.*?<\/span>/,'');});
    // simpler option html with no subtitle
    opts='<div class="dd-item" data-key="'+attr(f.key)+'" data-val="ALL">全部<svg class="ck" viewBox="0 0 10 8"><path d="M1 4l2.5 2.5L9 1"/></svg></div>';
    vals.forEach(function(v){
      opts+='<div class="dd-item" data-key="'+attr(f.key)+'" data-val="'+attr(v)+'">'+esc(v)+'<svg class="ck" viewBox="0 0 10 8"><path d="M1 4l2.5 2.5L9 1"/></svg></div>';
    });
    html+='<div class="dd" data-key="'+attr(f.key)+'"><button class="dd-btn" data-dd="'+attr(f.key)+'" aria-haspopup="listbox" aria-expanded="false"><span class="k">'+esc(f.label)+'</span><span class="lbl">全部</span><svg class="chev" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg></button><div class="dd-menu" hidden>'+opts+'</div></div>';
  });
  html+='<div class="dd" id="moreWrap"><button class="dd-btn" data-more="1" aria-haspopup="dialog" aria-expanded="false"><span class="k">更多</span><span class="lbl">筛选</span><span class="badge" id="moreBadge" hidden></span><svg class="chev" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg></button></div>';
  bar.innerHTML=html;
  // more panel
  var mp=document.getElementById('morePanel');
  if(!mp){mp=document.createElement('div');mp.id='morePanel';mp.className='more-panel';mp.hidden=true;document.body.appendChild(mp);}
  var mh='';
  MORE_GROUPS.forEach(function(g){
    var vals=valuesFor(g.key);
    var opts='<div class="fopt'+(g.wrap?' wrap':'')+'" data-key="'+attr(g.key)+'" data-val="ALL"><svg class="ck" viewBox="0 0 10 8"><path d="M1 4l2.5 2.5L9 1"/></svg><span class="t">全部</span></div>';
    vals.forEach(function(v){
      opts+='<div class="fopt'+(g.wrap?' wrap':'')+'" data-key="'+attr(g.key)+'" data-val="'+attr(v)+'"><svg class="ck" viewBox="0 0 10 8"><path d="M1 4l2.5 2.5L9 1"/></svg><span class="t">'+esc(v)+'</span></div>';
    });
    mh+='<div class="fg"><div class="fh">'+esc(g.label)+'</div>'+opts+'</div>';
  });
  mh+='<div class="fg"><div class="fh">复用等级</div><div class="fopt off"><svg class="ck" viewBox="0 0 10 8"></svg><span class="t">本版无源字段，待补（见缺口 G09）</span></div></div>';
  mp.innerHTML=mh;
  syncFilterOptions();
  syncUI();
}
function syncFilterOptions(){
  document.querySelectorAll('.dd-item[data-key],.fopt[data-key]').forEach(function(el){
    var k=el.dataset.key,v=el.dataset.val;
    var on=(v==='ALL')?((STATE[k]||'ALL')==='ALL'):(STATE[k]===v);
    el.classList.toggle('on',on);
  });
}
function syncUI(){
  if(!DATA)return;
  TOP_FILTERS.forEach(function(f){
    var wrap=document.querySelector('.dd[data-key="'+f.key+'"]');
    if(!wrap)return;
    var lbl=wrap.querySelector('.lbl');
    if(lbl)lbl.textContent=labelOf(STATE[f.key]);
    var btn=wrap.querySelector('.dd-btn');
    if(btn)btn.setAttribute('aria-expanded',String(!wrap.querySelector('.dd-menu').hidden));
  });
  var moreCount=MORE_GROUPS.filter(function(g){return STATE[g.key]&&STATE[g.key]!=='ALL';}).length;
  var badge=document.getElementById('moreBadge');
  if(badge){badge.hidden=moreCount===0;badge.textContent=String(moreCount);}
  var reset=document.getElementById('reset');
  if(reset)reset.hidden=!filtersActive();
  // state count
  var b=rowsBase();
  var brand=b.filter(function(r){return r.scope==='品牌市场';}).length;
  var cut=b.filter(function(r){return r.scope==='切果NOW';}).length;
  var st=document.getElementById('state');
  if(st)st.textContent=(filtersActive()?'筛选后 ':'')+b.length+' 条 · 品牌 '+brand+' / 切果 '+cut;
  // table count + tabs
  var tc=document.getElementById('tableCount');
  if(tc)tc.textContent=rowsVisible().length+' 条';
  document.querySelectorAll('#tableTabs .lc-tab').forEach(function(t){
    t.classList.toggle('on',t.dataset.tab===TAB);
  });
  document.querySelectorAll('#dimTabs .lc-tab').forEach(function(t){
    t.classList.toggle('on',t.dataset.dim===DIM_TAB);
  });
}

/* ---------------- renderers ---------------- */
function renderKpis(){
  var host=document.getElementById('kpis');if(!host)return;
  var rows=rowsBase();
  if(!rows.length){host.innerHTML=emptyState('当前筛选下没有素材','是确实没有，不代表数据缺失',clearAction());return;}
  var items=[
    ['素材总数',rows.length,'条'],
    ['品牌市场',rows.filter(function(r){return r.scope==='品牌市场';}).length,'条'],
    ['切果NOW',rows.filter(function(r){return r.scope==='切果NOW';}).length,'条'],
    ['爆文候选',rows.filter(function(r){return r.hot==='是';}).length,'条'],
    ['覆盖月份',uniqCount(rows,'month'),'月'],
    ['平台',uniqCount(rows,'platform'),'个'],
    ['达人数',uniqCount(rows,'creator'),'人'],
    ['内容方向',rows.filter(function(r){return r.direction;}).length,'条']
  ];
  host.innerHTML=items.map(function(it){
    return '<div class="kpi"><span class="lab">'+esc(it[0])+'</span><span class="val">'+fmtW(it[1],0)+'<small>'+esc(it[2])+'</small></span></div>';
  }).join('');
}
function renderSkuDist(){
  var host=document.getElementById('skudist');if(!host)return;
  var rows=rowsForExcluding(['sku']);
  if(!rows.length){host.innerHTML=emptyState('当前筛选下没有素材','是确实没有，不代表数据缺失',clearAction());return;}
  var cnt=countBy(rows,'sku');
  var order=(DATA.meta.skus||[]).filter(function(s){return cnt[s];});
  var max=Math.max.apply(null,order.map(function(s){return cnt[s];}).concat([1]));
  var html='<div class="dlist">';
  order.forEach(function(s){
    html+='<div class="drow'+(STATE.sku===s?' sel':'')+'" data-set="sku" data-val="'+attr(s)+'" data-tip="按 SKU线 筛选：'+esc(s)+'"><span class="dlabel">'+esc(s)+'</span><span class="dbar"><i style="width:'+Math.round(cnt[s]/max*100)+'%"></i></span><span class="dnum">'+cnt[s]+'</span></div>';
  });
  html+='</div>';
  host.innerHTML=html;
}
function renderPlatform(){
  var host=document.getElementById('platformBody');if(!host)return;
  var dim=DIM_TAB;
  var rows=rowsForExcluding([dim]);
  if(!rows.length){host.innerHTML=emptyState('当前筛选下没有素材','是确实没有，不代表数据缺失',clearAction());return;}
  var cnt=countBy(rows,dim);
  var vals=Object.keys(cnt).sort(function(a,b){return (cnt[b]-cnt[a])||a.localeCompare(b,'zh-Hans-CN');});
  var max=Math.max.apply(null,vals.map(function(v){return cnt[v];}).concat([1]));
  var html='<div class="dlist">';
  vals.forEach(function(v){
    html+='<div class="drow'+(STATE[dim]===v?' sel':'')+'" data-set="'+attr(dim)+'" data-val="'+attr(v)+'" data-tip="按'+esc(DIM_LABEL[dim])+'筛选：'+esc(v)+'"><span class="dlabel">'+esc(v)+'</span><span class="dbar"><i style="width:'+Math.round(cnt[v]/max*100)+'%"></i></span><span class="dnum">'+cnt[v]+'</span></div>';
  });
  html+='</div>';
  host.innerHTML=html;
}
function renderDirection(){
  var host=document.getElementById('directionBody');if(!host)return;
  var rows=rowsForExcluding(['direction']);
  if(!rows.length){host.innerHTML=emptyState('当前筛选下没有素材','是确实没有，不代表数据缺失',clearAction());return;}
  var cnt=countBy(rows,'direction');
  var vals=Object.keys(cnt).sort(function(a,b){return (cnt[b]-cnt[a])||a.localeCompare(b,'zh-Hans-CN');});
  var max=Math.max.apply(null,vals.map(function(v){return cnt[v];}).concat([1]));
  var html='<div class="dlist">';
  vals.forEach(function(v){
    html+='<div class="drow'+(STATE.direction===v?' sel':'')+'" data-set="direction" data-val="'+attr(v)+'" data-tip="按内容方向筛选：'+esc(v)+'"><span class="dlabel">'+esc(v)+'</span><span class="dbar"><i style="width:'+Math.round(cnt[v]/max*100)+'%"></i></span><span class="dnum">'+cnt[v]+'</span></div>';
  });
  html+='</div>';
  host.innerHTML=html;
}
function renderSkuMonth(){
  var host=document.getElementById('skumonthBody');if(!host)return;
  var rows=rowsForExcluding(['sku','month']);
  if(!rows.length){host.innerHTML=emptyState('当前筛选下没有素材','是确实没有，不代表数据缺失',clearAction());return;}
  var months=DATA.meta.months||[];
  var skus=(DATA.meta.skus||[]).filter(function(s){return s!=='希腊 light';});
  var map={};
  rows.forEach(function(r){
    var s=norm(r.sku),m=r.month;
    if(!map[s])map[s]={};
    map[s][m]=(map[s][m]||0)+1;
  });
  var html='<div class="matrix"><div class="mrow h"><span class="mlab">SKU线</span>';
  months.forEach(function(m){
    html+='<span class="mcol'+(STATE.month===m?' sel':'')+'" data-set="month" data-val="'+attr(m)+'" data-tip="按月筛选：'+esc(m)+'">'+esc(m.slice(5))+'</span>';
  });
  html+='<span class="mtot" style="text-align:right">合计</span></div>';
  skus.forEach(function(s){
    var vals=map[s]||{};
    var tot=0;months.forEach(function(m){tot+=(vals[m]||0);});
    if(!tot && STATE.sku!=='ALL')return;
    html+='<div class="mrow"><span class="mlab'+(STATE.sku===s?' sel':'')+'" data-set="sku" data-val="'+attr(s)+'" data-tip="按SKU线筛选：'+esc(s)+'">'+esc(s)+'</span>';
    months.forEach(function(m){
      var n=vals[m]||0;
      html+='<span class="mnum'+(n?'':' z')+'" data-tip="'+esc(s+' · '+m)+'：'+n+' 条">'+n+'</span>';
    });
    html+='<span class="mtot">'+tot+'</span></div>';
  });
  html+='</div>';
  host.innerHTML=html;
}
function renderTop(){
  var host=document.getElementById('topBody');if(!host)return;
  var rows=rowsForExcluding(['hot']).filter(function(r){return r.hot==='是';});
  rows.sort(function(a,b){return ((b.likes||0)-(a.likes||0))||((b.pv||0)-(a.pv||0));});
  rows=rows.slice(0,22);
  var cntEl=document.getElementById('topCount');if(cntEl)cntEl.textContent=rows.length+' 条';
  if(!rows.length){host.innerHTML=emptyState('当前筛选下没有爆文候选','爆文候选口径：点赞≥2000 或 阅读量≥50000；可清除筛选查看全部',clearAction());return;}
  var html='<div class="dlist">';
  rows.forEach(function(r,i){
    html+='<div class="toprow" data-open-asset="'+attr(r.id)+'" data-tip="'+esc((r.creator||'')+' · '+(r.product||'')+' · 点赞 '+fmtRaw(r.likes,0)+' · 曝光 '+fmtRaw(r.pv,0))+'"><span class="rk">'+(i+1)+'</span><span class="who">'+esc(r.creator||'')+' · '+esc(r.product||'')+'</span><span class="num">'+fmtW(r.likes,1)+'</span><span class="num">'+fmtW(r.pv,1)+'</span></div>';
  });
  html+='</div>';
  host.innerHTML=html;
}
function renderTable(){
  var host=document.getElementById('tableHost');if(!host)return;
  var rows=rowsVisible();
  var sc=host.scrollTop;
  if(!rows.length){
    var title,desc,act;
    if(TAB==='fav' && !filtersActive()){title='还没有收藏素材';desc='点击主表行首的书签绶带即可收藏，收藏保存在本机浏览器';act='<span class="x" data-goto-tab="all">查看全部</span>';}
    else if(TAB==='fav'){title='当前筛选下没有收藏素材';desc='是确实没有，不代表数据缺失';act=clearAction();}
    else {title='当前筛选下 0 条素材';desc='是确实没有，不代表数据缺失';act=clearAction();}
    host.innerHTML=emptyState(title,desc,act);
    host.scrollTop=0;
    return;
  }
  var cols=[
    {key:'flag',label:'',cls:'flagcol'},
    {key:'date',label:'日期',sort:1},
    {key:'sku',label:'SKU线',sort:1},
    {key:'product',label:'产品',sort:1},
    {key:'platform',label:'平台',sort:1},
    {key:'ctype',label:'形式',sort:1},
    {key:'creator',label:'达人',sort:1},
    {key:'tier',label:'层级',sort:1},
    {key:'channel',label:'渠道',sort:1},
    {key:'cost',label:'费用',sort:1,num:1},
    {key:'pv',label:'曝光',sort:1,num:1},
    {key:'likes',label:'点赞',sort:1,num:1},
    {key:'cpm',label:'CPM',sort:1,num:1},
    {key:'direction',label:'内容方向',sort:1},
    {key:'hot',label:'爆文',sort:1},
    {key:'link',label:'',cls:'linkcol'}
  ];
  var head='<div class="trow head">';
  cols.forEach(function(c){
    if(c.sort){
      var on=SORT.key===c.key;
      var ar=on?(SORT.dir>0?'↑':'↓'):'↕';
      head+='<span class="th'+(on?' on':'')+'" data-sort="'+attr(c.key)+'" data-tip="点击排序：按'+esc(c.label)+'">'+esc(c.label)+'<span class="ar">'+ar+'</span></span>';
    } else {
      head+='<span></span>';
    }
  });
  head+='</div>';
  var body='';
  rows.forEach(function(r){
    var fav=FAVS[r.id]?' on':'';
    body+='<div class="trow" data-id="'+attr(r.id)+'">'+
      '<span class="flag'+fav+'" data-flag="'+attr(r.id)+'" data-tip="'+(fav?'取消收藏':'收藏')+'"><svg viewBox="0 0 10 12" aria-hidden="true"><path d="M1 1h8v10L5 8.5 1 11z"/></svg></span>'+
      '<span class="ell">'+esc(r.date||'')+'</span>'+
      '<span class="ell">'+esc(r.sku||'')+'</span>'+
      '<span class="ell" data-tip="'+esc(r.product||'')+'">'+esc(r.product||'')+'</span>'+
      '<span class="ell">'+esc(r.platform||'')+'</span>'+
      '<span class="ell">'+esc(r.ctype||'')+'</span>'+
      '<span class="ell" data-tip="'+esc(r.creator||'')+'">'+esc(r.creator||'')+'</span>'+
      '<span class="ell">'+esc(r.tier||'')+'</span>'+
      '<span class="ell">'+esc(r.channel||'')+'</span>'+
      '<span class="num">'+fmtW(r.cost,1)+'</span>'+
      '<span class="num">'+fmtW(r.pv,1)+'</span>'+
      '<span class="num">'+fmtW(r.likes,1)+'</span>'+
      '<span class="num">'+fmtCpm(r.cpm)+'</span>'+
      '<span class="ell" data-tip="'+esc(r.direction||'')+'">'+esc(r.direction||'')+'</span>'+
      '<span class="hot'+(r.hot==='是'?' on':'')+'"><i></i>'+(r.hot==='是'?'候选':'否')+'</span>'+
      '<a class="lnk" href="#asset/'+attr(encodeURIComponent(r.id))+'" data-tip="内置永久链接" aria-label="内置永久链接"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.6 7.4a2.2 2.2 0 0 0 3.1 0l1.7-1.7a2.2 2.2 0 0 0-3.1-3.1l-.8.8"/><path d="M7.4 4.6a2.2 2.2 0 0 0-3.1 0L2.6 6.3a2.2 2.2 0 0 0 3.1 3.1l.8-.8"/></svg></a>'+
    '</div>';
  });
  host.innerHTML=head+body;
  host.scrollTop=sc||0;
}
function renderGaps(){
  var host=document.getElementById('gapsBody');if(!host)return;
  var gaps=(DATA.gaps||[]);
  var hc=document.getElementById('gapsCount');if(hc)hc.textContent=gaps.length+' 项';
  if(!gaps.length){host.innerHTML=emptyState('暂无缺口记录','数据缺口清单随版本更新','');return;}
  var html='<div class="vlist glist">';
  gaps.forEach(function(g){
    html+='<div class="vrow" data-open-gap="'+attr(g.id)+'" data-tip="'+esc(g.id+' · '+(g.title||'')+' · Owner '+(g.owner||''))+'"><span class="id">'+esc(g.id)+'</span><span class="txt">'+esc(g.title||'')+'</span></div>';
  });
  html+='</div>';
  host.innerHTML=html;
}
function renderSources(){
  var host=document.getElementById('sourcesBody');if(!host)return;
  var html='<div class="vlist">';
  if(DATA.xlsx)html+='<a class="vrow" href="'+attr(DATA.xlsx)+'" download data-tip="下载主表 xlsx v0.2"><span class="smon">xlsx</span><span class="sname">下载主表 v0.2</span><span class="so up">下载</span></a>';
  (DATA.sources||[]).forEach(function(s){
    html+='<a class="vrow" href="'+attr(sourcePerma(s))+'" target="_blank" rel="noopener" data-tip="'+esc(s.name+' · '+s.asOf+' · 站内镜像')+'"><span class="smon">'+esc(s.label)+'</span><span class="sname">'+esc(s.name)+'</span><span class="so">站内看板</span></a>';
  });
  html+='</div>';
  host.innerHTML=html;
}
function renderGovernance(){
  var host=document.getElementById('governanceBody');if(!host)return;
  var m=DATA.meta;
  var lines=[
    ['数据范围','2026-06-01 ~ '+(m.asOf||'2026-12-22')],
    ['主表',m.total+' 条 · 按笔记ID去重'],
    ['来源',(m.brand||0)+' 品牌 · '+(m.cut||0)+' 切果NOW'],
    ['切果NOW','独立口径，不混入SKU合计'],
    ['爆文候选','点赞≥2000 或 阅读≥50000'],
    ['内容方向','有源 '+(m.directionCovered||0)+' / '+m.total],
    ['数据缺口',(m.gaps||0)+' 项 · 见主表 09'],
    ['链接','全部内置永久链接，站内直达'],
    ['维护','蒋兴月 · 生成 '+(m.generated||'')]
  ];
  var html='<div class="gov">';
  lines.forEach(function(l){
    html+='<div class="gline" data-tip="'+esc(l[0]+'：'+l[1])+'"><span class="gk">'+esc(l[0])+'</span><span class="gv">'+esc(l[1])+'</span></div>';
  });
  html+='</div>';
  host.innerHTML=html;
}
function renderStaticModules(){
  renderSources();renderGovernance();
}
function renderDataModules(){
  if(!DATA)return;
  renderKpis();renderSkuDist();renderPlatform();renderSkuMonth();renderTop();renderTable();
  updateSb();
}

/* ---------------- search ---------------- */
function initSearch(){
  var q=document.getElementById('q');var pop=document.getElementById('qpop');
  if(!q||!pop||q.dataset.bound)return;
  q.dataset.bound='1';
  q.addEventListener('focus',function(){renderSearch(q.value);pop.hidden=false;});
  q.addEventListener('input',function(){renderSearch(q.value);pop.hidden=false;});
  q.addEventListener('keydown',function(e){if(e.key==='Escape'){pop.hidden=true;q.blur();}});
  pop.addEventListener('click',function(e){
    var el=e.target.closest('.r');if(!el)return;
    e.stopPropagation();
    if(el.dataset.asset){pop.hidden=true;openAsset(el.dataset.asset);}
    else if(el.dataset.set){pop.hidden=true;setFilter(el.dataset.set,el.dataset.val);}
  });
}
function closeSearch(){var pop=document.getElementById('qpop');if(pop)pop.hidden=true;}
function renderSearch(kw){
  var pop=document.getElementById('qpop');if(!pop||!DATA)return;
  var k=(kw||'').trim().toLowerCase();
  if(!k){pop.innerHTML='<div class="g">素材</div>'+(DATA.rows.slice(0,8).map(function(r){
    return '<div class="r" data-asset="'+attr(r.id)+'">'+esc((r.creator||'')+' · '+(r.product||''))+'<em>'+esc(r.month||'')+'</em></div>';
  }).join(''));return;}
  var hit=DATA.rows.filter(function(r){
    return ((r.creator||'')+' '+(r.product||'')+' '+(r.direction||'')+' '+(r.title||'')+' '+(r.sku||'')+' '+(r.platform||'')).toLowerCase().indexOf(k)>=0;
  }).slice(0,12);
  var dirCount={};DATA.rows.forEach(function(r){if(r.direction)dirCount[r.direction]=(dirCount[r.direction]||0)+1;});
  var dirs=Object.keys(dirCount).filter(function(d){return d.toLowerCase().indexOf(k)>=0;}).sort(function(a,b){return dirCount[b]-dirCount[a];}).slice(0,6);
  var html='';
  if(hit.length){
    html+='<div class="g">素材</div>';
    html+=hit.map(function(r){
      return '<div class="r" data-asset="'+attr(r.id)+'">'+esc((r.creator||'')+(r.product?' · '+r.product:'')+(r.direction?' · '+r.direction:''))+'<em>'+esc(r.month||'')+'</em></div>';
    }).join('');
  }
  if(dirs.length){
    html+='<div class="g">内容方向</div>';
    html+=dirs.map(function(d){
      return '<div class="r" data-set="direction" data-val="'+attr(d)+'">'+esc(d)+'<em>'+dirCount[d]+' 条</em></div>';
    }).join('');
  }
  if(!html)html='<div class="g">无匹配</div>';
  pop.innerHTML=html;
}

/* ---------------- dropdown / panel ---------------- */
function closeTime(){
  var pop=document.getElementById('timePop');if(pop)pop.hidden=true;
  document.querySelectorAll('[data-time-open]').forEach(function(el){el.setAttribute('aria-expanded','false');});
  TIME_ANCHOR=null;
}
function toggleTimePop(el){
  var pop=document.getElementById('timePop');
  if(!pop){pop=document.createElement('div');pop.id='timePop';pop.className='trp';pop.hidden=true;document.body.appendChild(pop);}
  if(!pop.hidden && TIME_ANCHOR===el){closeTime();return;}
  document.querySelectorAll('.dd-menu').forEach(function(m){m.hidden=true;});
  document.querySelectorAll('.dd-btn').forEach(function(b){b.setAttribute('aria-expanded','false');});
  closeMore();
  var counts=countBy(DATA.rows,'month');
  var months=DATA.meta.months||[];
  var html='<div class="o'+(STATE.month==='ALL'?' on':'')+'" data-time-val="ALL">全部月份<svg class="ck3" viewBox="0 0 10 8"><path d="M1 4l2.5 2.5L9 1"/></svg></div>';
  months.forEach(function(m){
    html+='<div class="o'+(STATE.month===m?' on':'')+'" data-time-val="'+attr(m)+'">'+esc(m)+'<span class="n">'+esc(String(counts[m]||0))+'</span><svg class="ck3" viewBox="0 0 10 8"><path d="M1 4l2.5 2.5L9 1"/></svg></div>';
  });
  pop.innerHTML=html;pop.hidden=false;TIME_ANCHOR=el;el.setAttribute('aria-expanded','true');
  var r=el.getBoundingClientRect();var pw=pop.offsetWidth||150;
  pop.style.left=Math.max(8,Math.min(r.left, window.innerWidth-pw-8))+'px';
  pop.style.top=(r.bottom+5)+'px';
}
function closeMenus(){
  document.querySelectorAll('.dd-menu').forEach(function(m){m.hidden=true;});
  document.querySelectorAll('.dd-btn').forEach(function(b){b.setAttribute('aria-expanded','false');});
  closeMore();
}
function closeMore(){
  var mp=document.getElementById('morePanel');
  if(mp)mp.hidden=true;
  var mb=document.querySelector('[data-more]');
  if(mb)mb.setAttribute('aria-expanded','false');
  MORE_OPEN=false;
}
function toggleMore(){
  var mp=document.getElementById('morePanel');var btn=document.querySelector('[data-more]');
  if(!mp||!btn)return;
  if(!mp.hidden){closeMore();return;}
  document.querySelectorAll('.dd-menu').forEach(function(m){m.hidden=true;});
  document.querySelectorAll('.dd-btn').forEach(function(b){b.setAttribute('aria-expanded','false');});
  mp.hidden=false;MORE_OPEN=true;btn.setAttribute('aria-expanded','true');
  var r=btn.getBoundingClientRect();
  var w=mp.offsetWidth||540;
  var left=Math.min(r.left, Math.max(8, window.innerWidth-w-8));
  mp.style.left=Math.max(8,left)+'px';
  mp.style.top=(r.bottom+5)+'px';
}

/* ---------------- tooltip ---------------- */
function initTip(){
  var tip=document.createElement('div');tip.className='lc-tip';tip.id='tip';document.body.appendChild(tip);
  document.addEventListener('mouseover',function(e){
    var t=e.target.closest('[data-tip]');if(!t)return;
    clearTimeout(TIP_TIMER);
    TIP_TIMER=setTimeout(function(){
      var s=t.getAttribute('data-tip')||'';if(!s)return;
      tip.textContent=s;tip.classList.add('on');
      var r=t.getBoundingClientRect();
      tip.style.left=Math.round(Math.max(4,Math.min(r.left, window.innerWidth-tip.offsetWidth-8)))+'px';
      tip.style.top=Math.round(Math.min(r.bottom+6, window.innerHeight-24))+'px';
    },120);
  });
  document.addEventListener('mouseout',function(e){
    if(e.target.closest('[data-tip]')){clearTimeout(TIP_TIMER);tip.classList.remove('on');}
  });
  document.addEventListener('scroll',function(){tip.classList.remove('on');},true);
}

/* ---------------- scrollbar (self-painted) ---------------- */
function sbAttach(cardId,elId){
  var card=document.getElementById(cardId),el=document.getElementById(elId);
  if(!card||!el||el.dataset.sb)return;
  el.dataset.sb='1';
  var bar=document.createElement('div');bar.className='sb';
  var th=document.createElement('div');th.className='sb-t';bar.appendChild(th);card.appendChild(bar);
  var timer=null;
  function show(){bar.classList.add('on');clearTimeout(timer);timer=setTimeout(function(){bar.classList.remove('on');},700);}
  function sync(){
    if(el.classList.contains('is-empty')){bar.style.display='none';return;}
    var ratio=el.clientHeight/Math.max(1,el.scrollHeight);
    if(ratio>=0.999){bar.style.display='none';return;}
    bar.style.display='block';
    var r=el.getBoundingClientRect(),c=card.getBoundingClientRect();
    bar.style.top=(r.top-c.top)+'px';
    bar.style.height=(r.height-2)+'px';
    bar.style.right='4px';
    var h=Math.max(20,(r.height-2)*ratio);
    th.style.height=h+'px';
    var max=r.height-2-h;
    var y=(el.scrollTop/Math.max(1,el.scrollHeight-el.clientHeight))*max;
    th.style.transform='translateY('+y+'px)';
  }
  el.addEventListener('scroll',function(){sync();show();},{passive:true});
  card.addEventListener('mouseenter',function(){sync();bar.classList.add('on');});
  card.addEventListener('mouseleave',function(){bar.classList.remove('on');});
  window.addEventListener('resize',sync);
  sync();
}
function updateSb(){
  var map=[['m-governance','governanceBody'],['m-skudist','skudist'],['m-platform','platformBody'],['m-table','tableHost'],['m-skumonth','skumonthBody'],['m-top','topBody'],['m-sources','sourcesBody']];
  map.forEach(function(p){sbAttach(p[0],p[1]);});
  // force sync of existing bars by scroll event/refresh: call sync on bars? use scrollHeight change triggers; simply re-fire resize-less: set class removed.
  setTimeout(function(){
    document.querySelectorAll('.card').forEach(function(card){
      var el=card.querySelector('.lc-scroll');if(!el)return;
      var bar=card.querySelector('.sb');if(!bar)return;
      var ev=new Event('mouseenter'); // not bubbling; use direct sync via scroll false
    });
  },0);
}

/* ---------------- detail / gap ---------------- */
function fieldRow(k,v,isLink){
  if(v==null||v==='')return '';
  return '<tr><th>'+esc(k)+'</th><td'+(isLink?' class="linkcell"':'')+'>'+esc(v)+'</td></tr>';
}
function permaRow(k,href,text,tip){
  if(!href)return '';
  return '<tr><th>'+esc(k)+'</th><td class="linkcell"><span class="perma"><a class="plink" href="'+attr(href)+'" data-tip="'+esc(tip||'')+'">'+esc(text||href)+'</a><button class="cp" type="button" data-copy="'+attr(href)+'" data-copy-label="已复制内置链接">复制</button></span></td></tr>';
}
function plainRow(k,v,tip,copyLabel){
  if(v==null||v==='')return '';
  return '<tr><th>'+esc(k)+'</th><td class="linkcell"><span class="plainurl" data-tip="'+esc(tip||'')+'">'+esc(v)+'</span><button class="cp" type="button" data-copy="'+attr(v)+'" data-copy-label="'+esc(copyLabel||'已复制')+'">复制</button></td></tr>';
}
function internalLinkRow(k,href,text,tip){
  if(!href)return '';
  return '<tr><th>'+esc(k)+'</th><td class="linkcell"><a href="'+attr(href)+'" target="_blank" rel="noopener" data-tip="'+esc(tip||'')+'">'+esc(text||href)+'</a></td></tr>';
}
function openAsset(id){
  if(!DATA)return;
  var r=DATA.rows.filter(function(x){return x.id===id;})[0];
  if(!r)return;
  var body='';
  body+='<h3>基础信息</h3><table>';
  body+=fieldRow('素材ID',r.id);
  body+=fieldRow('发布日期',r.date)+fieldRow('发布月份',r.month)+fieldRow('来源范围',r.scope);
  body+=fieldRow('SKU线',r.sku)+fieldRow('产品名 / SPU',r.product)+fieldRow('规格',r.spec);
  body+=fieldRow('平台',r.platform)+fieldRow('内容形式',r.ctype)+fieldRow('内容方向',r.direction);
  body+=fieldRow('内容标题',r.title);
  body+=fieldRow('达人',r.creator)+fieldRow('达人ID',r.creatorId)+fieldRow('达人层级',r.tier)+fieldRow('粉丝数',r.fans==null?'':fmtRaw(r.fans,0));
  body+=fieldRow('报备 / 水下',r.reported)+fieldRow('渠道（标准化）',r.channel)+fieldRow('渠道1',r.channel1)+fieldRow('渠道2',r.channel2);
  body+=permaRow('内置永久链接',assetPerma(r.id),assetPerma(r.id),'站内永久链接，复制可分享给同事');
  body+=plainRow('内容链接（原平台）',r.url,'原平台链接仅作记录，站内不跳转，避免外链失效','已复制原链接');
  body+='</table>';
  body+='<h3>投放与效果</h3><table>';
  body+=fieldRow('K费用',r.costK==null?'':fmtRaw(r.costK)) + fieldRow('FS费用',r.fs==null?'':fmtRaw(r.fs)) + fieldRow('总费用',r.cost==null?'':fmtRaw(r.cost));
  body+=fieldRow('曝光量',r.pv==null?'':fmtRaw(r.pv,0)) + fieldRow('阅读量',r.reads==null?'':fmtRaw(r.reads,0));
  body+=fieldRow('点赞',r.likes==null?'':fmtRaw(r.likes,0)) + fieldRow('收藏',r.saves==null?'':fmtRaw(r.saves,0)) + fieldRow('评论',r.comments==null?'':fmtRaw(r.comments,0)) + fieldRow('互动量',r.interactions==null?'':fmtRaw(r.interactions,0));
  body+=fieldRow('CPM',r.cpm==null?'':fmtCpm(r.cpm)) + fieldRow('CPE',r.cpe==null?'':fmtRaw(r.cpe));
  body+=fieldRow('新增种草人群',r.newAud==null?'':fmtRaw(r.newAud,0)) + fieldRow('新增深种人群',r.deepAud==null?'':fmtRaw(r.deepAud,0)) + fieldRow('TI占比',fmtPct(r.tiShare));
  body+=fieldRow('爆文候选',r.hot);
  body+='</table>';
  body+='<h3>溯源</h3><table>';
  body+=fieldRow('指标最新快照月',r.sourceMonth)+fieldRow('源文件/看板',r.sourceFile)+fieldRow('源sheet/模块',r.sourceSheet)+fieldRow('源行号',r.sourceRow==null?'':String(r.sourceRow));
  var src=sourceOf(r);
  if(src)body+=internalLinkRow('看板链接（站内）',sourcePerma(src),src.name+' · '+src.asOf,'站内镜像看板，不跳转外部平台');
  body+=fieldRow('补数字段来源',r.enrich);
  body+=fieldRow('日期冲突快照',r.dateConflict);
  body+=fieldRow('备注',r.note);
  body+='</table>';
  var acts='<button class="dact" type="button" data-copy="'+attr(assetPerma(r.id))+'" data-copy-label="已复制内置链接">复制内置链接</button>';
  if(src)acts+='<a class="dact" href="'+attr(sourcePerma(src))+'" target="_blank" rel="noopener">查看当月看板（站内）↗</a>';
  body+='<div class="dfoot">'+acts+'</div>';
  showDetail('素材详情 · '+id, r.date?'发布 '+r.date:'', body);
  try{history.replaceState(null,'','#asset/'+encodeURIComponent(id));}catch(e){location.hash='asset/'+encodeURIComponent(id);}
}
function openGap(id){
  if(!DATA)return;
  var g=(DATA.gaps||[]).filter(function(x){return x.id===id;})[0];
  if(!g)return;
  var body='<h3>'+esc(g.id)+' · '+esc(g.title||'')+'</h3><table>';
  body+=fieldRow('缺口/问题',g.title)+fieldRow('影响范围',g.impact)+fieldRow('当前处理',g.current)+fieldRow('原因',g.cause)+fieldRow('Owner',g.owner)+fieldRow('补法/下一步',g.method)+fieldRow('截止',g.due);
  body+='</table>';
  showDetail('数据缺口 · '+g.id,'',body);
  try{history.replaceState(null,'','#gap/'+encodeURIComponent(id));}catch(e){location.hash='gap/'+encodeURIComponent(id);}
}
function showDetail(title,sub,bodyHtml){
  var dt=document.getElementById('dtitle');var ds=document.getElementById('dsub');var db=document.getElementById('dbody');var host=document.getElementById('detail');
  if(!host)return;
  if(dt)dt.textContent=title||'';
  if(ds)ds.textContent=sub||'';
  if(db){db.innerHTML=bodyHtml||'';db.scrollTop=0;}
  host.classList.add('on');
}
function closeDetail(){
  var host=document.getElementById('detail');if(!host)return;
  host.classList.remove('on');
  try{history.replaceState(null,'',location.pathname+location.search);}catch(e){location.hash='';}
}
function applyHash(){
  var h=location.hash||'';
  if(!h)return;
  if(h.indexOf('#asset/')===0){openAsset(decodeURIComponent(h.slice(7)));}
  else if(h.indexOf('#gap/')===0){openGap(decodeURIComponent(h.slice(5)));}
}

/* ---------------- copy / toast ---------------- */
function fallbackCopy(t){
  return new Promise(function(resolve,reject){
    try{
      var ta=document.createElement('textarea');ta.value=t;ta.setAttribute('readonly','');
      ta.style.position='fixed';ta.style.top='-1000px';document.body.appendChild(ta);
      ta.select();var ok=document.execCommand('copy');document.body.removeChild(ta);
      ok?resolve():reject(new Error('copy failed'));
    }catch(err){reject(err);}
  });
}
function copyText(t){
  if(navigator.clipboard&&navigator.clipboard.writeText){
    return navigator.clipboard.writeText(t).catch(function(){return fallbackCopy(t);});
  }
  return fallbackCopy(t);
}
var TOAST_TIMER=null;
function toast(msg){
  var el=document.getElementById('toast');
  if(!el){el=document.createElement('div');el.id='toast';el.className='toast';document.body.appendChild(el);}
  el.textContent=msg;el.classList.add('on');
  clearTimeout(TOAST_TIMER);TOAST_TIMER=setTimeout(function(){el.classList.remove('on');},1800);
}

/* ---------------- global events ---------------- */
document.addEventListener('click',function(e){
  var cpEl=e.target.closest('[data-copy]');
  if(cpEl){
    e.preventDefault();e.stopPropagation();
    copyText(cpEl.getAttribute('data-copy')).then(function(){toast(cpEl.getAttribute('data-copy-label')||'已复制');},function(){toast('复制失败，请手动选择复制');});
    return;
  }
  // links in detail/source should behave natively
  var a=e.target.closest('a[href]');
  if(a && !a.closest('#tableHost') && !a.closest('.dd') && !a.closest('.srch-pop')) return;
  var ddbtn=e.target.closest('.dd-btn[data-dd]');
  if(ddbtn){
    closeTime();
    var wrap=ddbtn.closest('.dd');var menu=wrap?wrap.querySelector('.dd-menu'):null;
    var wasOpen=menu&&!menu.hidden;
    closeMenus();
    if(menu&&!wasOpen){menu.hidden=false;ddbtn.setAttribute('aria-expanded','true');}
    return;
  }
  var morebtn=e.target.closest('[data-more]');
  if(morebtn){closeTime();toggleMore();return;}
  var ddi=e.target.closest('.dd-item[data-key]');
  if(ddi){applyChoice(ddi.dataset.key,ddi.dataset.val);return;}
  var fopt=e.target.closest('.fopt[data-key]');
  if(fopt){if(fopt.classList.contains('off'))return;applyChoice(fopt.dataset.key,fopt.dataset.val);return;}
  if(!e.target.closest('.dd')&&!e.target.closest('#morePanel'))closeMenus();
  if(!e.target.closest('.srch'))closeSearch();
  if(e.target.closest('[data-time-open]')){e.stopPropagation();toggleTimePop(e.target.closest('[data-time-open]'));return;}
  var timeOpt=e.target.closest('#timePop .o');
  if(timeOpt){var tv=timeOpt.dataset.timeVal;STATE.month=tv==='ALL'?'ALL':tv;saveState();closeTime();renderDataModules();syncUI();return;}
  if(!e.target.closest('#timePop'))closeTime();
  if(e.target.closest('[data-clear]')){resetAll();return;}
  if(e.target.closest('#reset')){resetAll();return;}
  if(e.target.closest('[data-retry]')){loadData();return;}
  if(e.target.closest('[data-goto-tab]')){TAB=e.target.closest('[data-goto-tab]').dataset.gotoTab;saveState();renderTable();syncUI();return;}
  if(e.target.closest('[data-close-detail]')){closeDetail();return;}
  var setEl=e.target.closest('[data-set]');
  if(setEl){setFilter(setEl.dataset.set,setEl.dataset.val);return;}
  // table controls / row
  var sortEl=e.target.closest('#tableHost [data-sort]');
  if(sortEl){
    var k=sortEl.dataset.sort;
    if(SORT.key===k)SORT.dir=-SORT.dir;
    else {SORT.key=k;SORT.dir=NUM_KEYS[k]?-1:1;}
    saveState();renderTable();return;
  }
  var flagEl=e.target.closest('[data-flag]');
  if(flagEl){
    var fid=flagEl.dataset.flag;
    if(FAVS[fid])delete FAVS[fid]; else FAVS[fid]=1;
    saveState();renderTable();
    return;
  }
  if(e.target.closest('#tableHost a[href]'))return;
  var row=e.target.closest('#tableHost .trow[data-id]');
  if(row){openAsset(row.dataset.id);return;}
  var assetEl=e.target.closest('[data-open-asset]');
  if(assetEl){openAsset(assetEl.dataset.openAsset);return;}
  var gapEl=e.target.closest('[data-open-gap]');
  if(gapEl){openGap(gapEl.dataset.openGap);return;}
  var tabEl=e.target.closest('#tableTabs .lc-tab[data-tab]');
  if(tabEl){TAB=tabEl.dataset.tab;saveState();renderTable();syncUI();return;}
  var dimEl=e.target.closest('#dimTabs .lc-tab[data-dim]');
  if(dimEl){DIM_TAB=dimEl.dataset.dim;renderPlatform();syncUI();return;}
  // close detail if clicked outside? detail covers, so no
  // asset/gap rows outside table already handled above
},false);
function applyChoice(key,val){
  if(val==='ALL'){STATE[key]='ALL';}
  else {STATE[key]=(STATE[key]===val)?'ALL':val;}
  saveState();closeMenus();renderDataModules();syncUI();
}
document.addEventListener('keydown',function(e){
  if(e.key==='Escape'){closeMenus();closeTime();closeSearch();closeDetail();}
});
window.addEventListener('hashchange',function(){if(DATA)applyHash();});

/* ---------------- boot ---------------- */
initTip();
loadData();

})();
