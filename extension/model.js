/* Pure aggregation: null is missing; snapshots update a registry rather than deleting unseen items. */
const DashboardModel={
 number(raw){if(typeof raw==='number')return Number.isFinite(raw)?raw:null;const m=String(raw??'').match(/\d[\d,.]*(?:\s*[KMBkmb万萬亿億])?/);if(!m)return null;return Number(m[0].replace(/[,\sKMBkmb万萬亿億]/g,''))*({k:1e3,m:1e6,b:1e9,'万':1e4,'萬':1e4,'亿':1e8,'億':1e8}[m[0].match(/[KMBkmb万萬亿億]/)?.[0]?.toLowerCase()]||1);},
 build(data,filter={}){
 const configured=data.accounts||[];const accounts=configured.filter(a=>(!filter.platform||a[0]===filter.platform)&&(!filter.account||a[2]===filter.account)&&(!filter.excludeX||a[0]!=='X'));
 const urls=new Set(accounts.map(a=>a[2]));const records=(data.history||[]).filter(r=>urls.has(r.url)&&r.version>=2&&Number.isFinite(Date.parse(r.at))).toSorted((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 const state=new Map(accounts.map(a=>[a[2],{platform:a[0],name:a[1],url:a[2],items:new Map(),followers:null,followersAt:null,last:null,approx:false}]));
 const totals=()=>{const as=[...state.values()],items=as.flatMap(a=>[...a.items.values()]);const good=items.filter(i=>i.value!==null);return {views:good.length?good.reduce((s,i)=>s+i.value,0):null,followers:as.some(a=>a.followers!==null)?as.reduce((s,a)=>s+(a.followers||0),0):null,contents:items.length,readable:good.length,followersAccounts:as.filter(a=>a.followers!==null).length};};
 const timeline=[];
 for(const r of records){const a=state.get(r.url);a.last=r;const f=this.number(r.followersValue??r.followers);if(f!==null&&r.kind!=='single'){a.followers=f;a.followersAt=r.at;a.approx=!!r.followersApproximate;}
 for(const item of MonitorMetrics.merge(r.items||[])){const key=item.id;const prior=a.items.get(key);const value=this.number(item.viewsValue??item.views);const time=item.viewsCheckedAt||r.at;const incoming=Date.parse(time);if(prior&&Number.isFinite(incoming)&&incoming<Date.parse(prior.checkedAt))continue;const has=value!==null;const previous=has&&prior?.value!==null&&prior?.value!==undefined&&time!==prior.checkedAt?{value:prior.value,at:prior.checkedAt}:prior?.previous;const next={...prior,...item,value:has?value:(prior?.value??null),checkedAt:has?time:(prior?.checkedAt||null),previous,accountUrl:a.url,account:a.name,platform:a.platform,retained:!has};if(!item.thumbnail&&prior?.thumbnail){next.thumbnail=prior.thumbnail;next.thumbnailKind=prior.thumbnailKind;}a.items.set(key,next);}
 timeline.push({at:r.at,...totals()});}
 const rows=[...state.values()].map(a=>{const items=[...a.items.values()];const valid=items.filter(i=>i.value!==null);return {...a,items,views:valid.length?valid.reduce((s,i)=>s+i.value,0):null,readable:valid.length,approx:a.approx||items.some(i=>i.viewsApproximate),stale:items.filter(i=>i.value!==null&&(!a.last||Date.parse(i.checkedAt)<Date.parse(a.last.at)-1000)).length};});
 const platforms=[...new Set(accounts.map(a=>a[0]))].map(name=>{const as=rows.filter(a=>a.platform===name),good=as.filter(a=>a.views!==null);return {name,views:good.length?good.reduce((s,a)=>s+a.views,0):null,followers:as.some(a=>a.followers!==null)?as.reduce((s,a)=>s+(a.followers||0),0):null,accounts:as.length};});
 const days=new Map();for(const p of timeline){const d=new Date(p.at);const day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');days.set(day,{...p,day});}
 const daily=[...days.values()];return {accounts:rows,platforms,items:rows.flatMap(a=>a.items),timeline,daily,totals:totals(),lastAt:records.at(-1)?.at,hasApprox:rows.some(a=>a.approx)};
 }
};
