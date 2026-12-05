/* Public rendered counters only. No private APIs or page-state extraction. */
(async()=>{
 const norm=s=>s?.trim()||null;
 const visible=e=>!!e&&e.getClientRects().length>0;
 const txt=e=>norm(e?.textContent);
 const count=/\d[\d,.]*(?:\s*[KMBkmb万萬亿億])?/;
 const number=s=>{const m=String(s??'').match(count);if(!m)return null;const n=Number(m[0].replace(/[,\sKMBkmb万萬亿億]/g,''));const unit=m[0].match(/[KMBkmb万萬亿億]/)?.[0];return Number.isFinite(n)?n*({k:1e3,m:1e6,b:1e9,'万':1e4,'萬':1e4,'亿':1e8,'億':1e8}[unit?.toLowerCase()]||1):null;};
 const host=location.hostname;let root=document;
 if(host.includes('youtube'))root=[...document.querySelectorAll('ytd-browse')].find(visible)||document;
 const all=s=>[...root.querySelectorAll(s)];
 const text=()=>root.innerText||root.body?.innerText||'';
 // Background tabs may never render the grid. Wait for content rather than assuming onload is sufficient.
 for(let i=0;i<12;i++){if(all('a[href*="/video/"],a[href*="/photo/"],a[href*="/reel/"],a[href*="/shorts/"],article').some(visible))break;await new Promise(r=>setTimeout(r,1000));}
 const links=all('a[href]').filter(visible);let followers=null,items=[];
 const profileText=text();
 if(host.includes('tiktok')){
  followers=txt(root.querySelector('[data-e2e="followers-count"]'));
  const account=decodeURIComponent(location.pathname.split('/')[1]||'');
  items=links.filter(a=>(a.pathname.startsWith('/'+account+'/video/')||a.pathname.startsWith('/'+account+'/photo/'))).map(a=>({url:a.origin+a.pathname,title:a.querySelector('img')?.alt||'',views:txt(a.querySelector('[data-e2e="video-views"]')),likes:null}));
 }
 if(host.includes('instagram')){
  const f=links.find(a=>/\bfollowers?\b|粉丝|粉絲|位追蹤者/i.test(a.innerText));
  followers=norm(f?.innerText);
  const account=location.pathname.split('/')[1];
  items=links.filter(a=>/^\/(?:[^/]+\/)?reel\/[^/]+\/?$/.test(a.pathname)).filter(a=>!/^\/[^/]+\/reel\//.test(a.pathname)||a.pathname.startsWith('/'+account+'/')).map(a=>{
   const icon=a.querySelector('svg[aria-label="View Count Icon"]');
   const metric=icon?.parentElement?.parentElement;
   return {url:a.origin+a.pathname,title:a.querySelector('img')?.alt||'',views:icon?norm(txt(metric)?.replace(/View Count Icon/g,"")):null,likes:null};
  });
 }
 if(host==='x.com'){
  followers=norm(links.find(a=>/\/(verified_followers|followers)$/.test(a.pathname))?.innerText);
  const account=location.pathname.split('/')[1].toLowerCase();
  items=all('article').filter(visible).map(el=>{const a=el.querySelector('a[href*="/status/"]:has(time)');return {url:a?.href,title:txt(el.querySelector('[data-testid="tweetText"]'))||'',views:el.querySelector('a[href$="/analytics"]')?.getAttribute('aria-label')||null,likes:el.querySelector('[data-testid="like"],[data-testid="unlike"]')?.getAttribute('aria-label')||null,metric:'帖子浏览量'};}).filter(i=>i.url&&new URL(i.url).pathname.toLowerCase().startsWith('/'+account+'/status/'));
 }
 if(host.includes('youtube')){
  const header=root.querySelector('yt-page-header-renderer,ytd-c4-tabbed-header-renderer,#channel-header');
  followers=((header?.innerText||'').match(/[^\n]*(?:subscribers|位訂閱者|位订阅者)[^\n]*/i)||[])[0]||null;
  items=all('ytm-shorts-lockup-view-model,ytd-grid-video-renderer,ytd-rich-grid-media,yt-lockup-view-model').filter(visible).map(el=>{
   const a=el.querySelector('a[href*="/watch?"],a[href*="/shorts/"]');
   const metric=el.querySelector('[class*="MetadataSubhead"],#metadata-line,.yt-content-metadata-view-model');
   const raw=metric?.textContent||el.innerText||'';
   const views=(raw.match(/(?:觀看次數|观看次数|播放次数)[：:\s]*\d[\d,.]*(?:\s*[KMBkmb万萬亿億])?\s*次?/)||raw.match(/\d[\d,.]*(?:\s*[KMBkmb万萬亿億])?\s*(?:views|次觀看|次观看)/i)||[])[0]||null;
   return {url:a?.href,title:el.querySelector('h3')?.innerText||a?.title||'',views,likes:null};
  });
 }
 if(host.includes('facebook')){
  followers=(profileText.match(/\d[\d,.]*(?:\s*[KMBkmb万萬])?\s*(?:位粉丝|位粉絲|位追蹤者|followers)/i)||[])[0]||null;
  items=links.filter(a=>/\/reel\/\d+/.test(a.pathname)).map(a=>({url:a.origin+a.pathname,views:/Reels 方块预览|Reels tile preview/i.test(a.getAttribute('aria-label')||'')&&a.querySelector('svg')?norm(a.innerText):null,likes:null,title:'Facebook Reel '+a.pathname.match(/\d+/)?.[0]}));
 }
 items=items.filter(i=>i.url);const unique=new Map();for(const item of items){const old=unique.get(item.url);if(!old||(!old.views&&item.views))unique.set(item.url,item);}items=[...unique.values()].map(i=>({...i,viewsCheckedAt:new Date().toISOString(),viewsValue:number(i.views),likesValue:number(i.likes),viewsApproximate:!!i.views&&/[KMBkmb万萬亿億]/.test(i.views)}));
  items=items.map(item=>{const a=links.find(a=>a.href.split('?')[0]===item.url.split('?')[0]);const card=a?.closest('article,ytm-shorts-lockup-view-model,ytd-grid-video-renderer,ytd-rich-grid-media,yt-lockup-view-model')||a;const img=card?.querySelector('img');const video=card?.querySelector('video');const bg=card?.querySelector('[style*="background-image"]');const css=bg?getComputedStyle(bg).backgroundImage:'';const cssUrl=css.match(/^url\(["']?(.*?)["']?\)$/)?.[1]||null;const thumbnail=video?.poster||img?.currentSrc||img?.src||cssUrl||null;return {...item,thumbnail:thumbnail&&/^https:\/\//.test(thumbnail)?thumbnail:null,thumbnailKind:thumbnail?'平台封面（非首帧）':null};});
 const readable=items.filter(i=>i.viewsValue!==null).length;
 const blocked=/captcha|verify you are human|验证你是真人|验证码/i.test(profileText);
 return {version:3,followers,followersValue:number(followers),followersApproximate:!!followers&&/[KMBkmb万萬亿億]/.test(followers),items,status:blocked?'需要人工验证':readable?'已读取 '+readable+' 条播放数据':items.length?'已发现内容，播放量未公开或未加载':followers!==null?'只读到粉丝，内容未加载':'未读取到数据，需检查登录或加载',coverage:'当前已加载内容，非全部历史',pageUrl:location.href,at:new Date().toISOString()};
})();
