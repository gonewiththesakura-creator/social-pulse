const accounts=[];
importScripts('metrics.js','sync.js');
chrome.runtime.onInstalled.addListener(async()=>{const d=await chrome.storage.local.get('accounts');if(!d.accounts)await chrome.storage.local.set({accounts});});
chrome.action.onClicked.addListener(()=>chrome.tabs.create({url:chrome.runtime.getURL('dashboard.html')}));
let running=false,cancelled=false,clearing=false;
let activeTabId;
const ready=chrome.storage.local.get('running').then(({running:stale})=>{
  if(stale)return chrome.storage.local.set({running:false,current:null,lastError:'上一次采集意外中断，可以重新采集。'});
});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function loaded(id){const until=Date.now()+45000;while(Date.now()<until){if(cancelled)throw Error('已停止');if((await chrome.tabs.get(id)).status==='complete')return;await sleep(1000);}throw Error('页面加载超时');}
async function script(id,file){
  let timer;
  try{
    const timeout=new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('读取页面超时')),25000);
    });
    const results=await Promise.race([
      chrome.scripting.executeScript({target:{tabId:id},files:[file]}),
      timeout
    ]);
    return results[0]?.result;
  }finally{clearTimeout(timer);}
}
async function save(record){const d=await chrome.storage.local.get('history');await chrome.storage.local.set({history:[...(d.history||[]),record]});}
async function collect(a){
  const [platform,account,url]=a;
  const record={platform,account,url,version:3,at:new Date().toISOString(),items:[]};
  const target=new URL(url);
  if(platform==='Facebook')target.searchParams.set('sk','reels_tab');
  const targets=platform==='YouTube'?['videos','shorts'].map(section=>{
    const page=new URL(url);
    page.pathname=page.pathname.replace(/[/]+$/,'').replace(/[/](videos|shorts|featured)$/,'')+'/'+section;
    return page;
  }):[target];
  const errors=[];
  for(const page of targets){
    if(cancelled)break;
    let tab;
    try{
      tab=await chrome.tabs.create({url:page.href,active:true});
      activeTabId=tab.id;
      if(cancelled)throw Error('已停止');
      await loaded(tab.id);
      await sleep(5000);
      let stable=0;
      let discovered=[];
      for(let round=0;round<8&&!cancelled;round++){
        const result=await script(tab.id,'collector.js');
        const count=discovered.length;
        discovered=MonitorMetrics.merge([...discovered,...(result?.items||[])]);
        const fields=Object.fromEntries(Object.entries(result||{}).filter(([key,value])=>key!=='items'&&value!=null));
        Object.assign(record,fields);
        record.items=MonitorMetrics.merge([...record.items,...discovered]);
        if(result?.status==='需要人工验证'){errors.push(result.status);break;}
        stable=discovered.length===count?stable+1:0;
        if(stable>=3&&discovered.length>0)break;
        await chrome.scripting.executeScript({target:{tabId:tab.id},func:()=>window.scrollBy(0,Math.max(innerHeight*0.8,600))});
        await sleep(1800);
      }
    }catch(e){errors.push(e.message);}
    finally{if(tab){activeTabId=undefined;await chrome.tabs.remove(tab.id).catch(()=>{});}}
  }
  record.coverage='每个分页最多8次滚动，可能未覆盖全部历史';
  const readable=record.items.filter(i=>i.viewsValue!=null).length;
  if(cancelled)record.status='已停止，保留已读结果';
  else if(errors.length){
    record.error=errors.join('；');
    record.status=record.items.length?'部分采集成功 · '+record.error:record.error;
  }else if(readable)record.status='已读 '+readable+'/'+record.items.length+' 条播放量';
  await save(record);
}
async function refreshItem(accountUrl,itemUrl){const d=await chrome.storage.local.get(['accounts','history']);const a=(d.accounts||accounts).find(a=>a[2]===accountUrl);const history=(d.history||[]).filter(r=>r.url===accountUrl);const id=MonitorMetrics.id(itemUrl);const old=history.toReversed().flatMap(r=>r.items||[]).find(i=>MonitorMetrics.id(i.url)===id);if(!a||!old)throw Error('内容不在已发现列表中');let tab;try{tab=await chrome.tabs.create({url:old.url,active:true});activeTabId=tab.id;
      if(cancelled)throw Error('已停止');
      await loaded(tab.id);await sleep(5000);const detail=await script(tab.id,'detail.js');const frame=await script(tab.id,'frame.js');const item={...old,...Object.fromEntries(Object.entries({...detail,...frame}).filter(([,v])=>v!==null&&v!==undefined))};const n=s=>{const m=String(s??'').match(/\d[\d,.]*(?:\s*[KMBkmb万萬亿億])?/);if(!m)return null;return Number(m[0].replace(/[,\sKMBkmb万萬亿億]/g,''))*({k:1e3,m:1e6,b:1e9,'万':1e4,'萬':1e4,'亿':1e8,'億':1e8}[m[0].match(/[KMBkmb万萬亿億]/)?.[0]?.toLowerCase()]||1);};if(detail.views!==null){item.viewsValue=n(detail.views);item.viewsApproximate=/[KMBkmb万萬亿億]/.test(detail.views);}else item.viewsCheckedAt=old.viewsCheckedAt||history.findLast(r=>r.items?.some(i=>MonitorMetrics.id(i.url)===id))?.at;item.detailCheckedAt=new Date().toISOString();const prev=history.at(-1);await save({...prev,version:3,at:new Date().toISOString(),kind:'single',status:detail.detailStatus,items:MonitorMetrics.merge((prev?.items||[]).map(i=>MonitorMetrics.id(i.url)===id?item:i))});}finally{if(tab){activeTabId=undefined;await chrome.tabs.remove(tab.id).catch(()=>{});}}}
async function run(accountUrl,itemUrl){await ready;if(running||clearing)return;running=true;cancelled=false;try{await chrome.storage.local.set({running:true,lastError:null});const d=await chrome.storage.local.get('accounts');if(itemUrl){await chrome.storage.local.set({current:'单条视频详情'});await refreshItem(accountUrl,itemUrl);}else for(const a of d.accounts||accounts){if(cancelled)break;if(accountUrl&&a[2]!==accountUrl)continue;await chrome.storage.local.set({current:a[1]});await collect(a);}}catch(e){await chrome.storage.local.set({lastError:e.message});}finally{running=false;await chrome.storage.local.set({running:false,current:null});await cloudSync();}}
chrome.runtime.onMessage.addListener((m,s,reply)=>{if(m.type==='run'){run(m.accountUrl,m.itemUrl);reply({ok:true});}if(m.type==='stop'){cancelled=true;if(activeTabId!==undefined)chrome.tabs.remove(activeTabId).catch(()=>{});ready.then(()=>reply({ok:true}),()=>reply({ok:false}));return true;}if(m.type==='schedule'){if(m.minutes>=60)chrome.alarms.create('collect',{periodInMinutes:m.minutes,delayInMinutes:m.minutes});else chrome.alarms.clear('collect');reply({ok:true});}});
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='collect')run();});

chrome.runtime.onMessage.addListener((m,s,reply)=>{if(m.type!=='clearData')return;if(running||clearing){reply({ok:false,error:'请先停止采集，等待当前采集结束后再清除。'});return;}clearing=true;(async()=>{try{await chrome.storage.local.set({history:[],running:false,current:null,lastError:null,dataClearedAt:new Date().toISOString()});await cloudSync();const d=await chrome.storage.local.get(['cloudError','cloudEnabled']);reply({ok:true,syncError:!d.cloudEnabled?'服务器同步未启用':d.cloudError});}catch(e){reply({ok:false,error:e.message});}finally{clearing=false;}})();return true;});
