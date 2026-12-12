const desktopFeatures = (() => {
  const defaults = {AVMOO:'avmoo.shop',JavLibrary:'www.javlibrary.com',JavBus:'www.javbus.com',JavDB:'javdb.com',MissAV:'missav.ws',Jav321:'jp.jav321.com',AVBASE:'www.avbase.net',MGStage:'www.mgstage.com',FD2PPV:'fd2ppv.cc',FC2Official:'adult.contents.fc2.com',FANZA:'api.video.dmm.co.jp',AVDB:'avdbapi.com'};
  const prefs = path.join(dataRoot,'desktop-playback.json');
  let settings = {};
  try {settings=JSON.parse(fs.readFileSync(prefs,'utf8'));} catch {}
  const save = () => fs.writeFileSync(prefs,JSON.stringify(settings));
  const jobs = new Map(), subtitles = new Map();
  const player = path.join(root,'ABPlayer.exe');
  const httpTransport=require('node:http'),https=require('node:https'),dns=require('node:dns'),net=require('node:net'), {Readable}=require('node:stream');
  function publicIPv4(address) {
    if(net.isIP(address)!==4)return false;
    const [a,b,c]=address.split('.').map(Number);
    return a>0&&a<224&&a!==10&&a!==127&&!(a===100&&b>=64&&b<=127)&&!(a===169&&b===254)&&!(a===172&&b>=16&&b<=31)&&!(a===192&&(b===168||b===0))&&!(a===198&&(b===18||b===19||b===51&&c===100))&&!(a===203&&b===0&&c===113);
  }
  function lookupPublic(host, options, callback) {
    dns.lookup(host,{family:4,all:true},(error,addresses)=>{
      if(error)return callback(error);
      const records=addresses.filter(({address})=>publicIPv4(address));
      if(!records.length||records.length!==addresses.length)return callback(Error('来源必须指向公开网络'));
      if(options.all)return callback(null,records);
      callback(null,records[0].address,4);
    });
  }
  const request=(url,opts={})=>new Promise((resolve,reject)=>{
    const target=new URL(url);
    if(!['http:','https:'].includes(target.protocol)||target.username||target.password||net.isIP(target.hostname.replace(/^\[|\]$/g,''))&&!publicIPv4(target.hostname))return reject(Error('来源必须指向公开 HTTP(S) 网络'));
    // The media address is issued by 115. Metadata callers still enforce HTTPS.
    const transport=target.protocol==='https:'?https:httpTransport;
    const req=transport.request(target,{method:opts.method||'GET',headers:opts.headers,signal:opts.signal,lookup:lookupPublic},res=>{
      const noBody=opts.method==='HEAD'||[204,205,304].includes(res.statusCode);
      if(noBody)res.resume();
      resolve(new Response(noBody?null:Readable.toWeb(res),{status:res.statusCode,statusText:res.statusMessage,headers:res.headers}));
    });
    req.once('error',reject);req.end(opts.body);
  });
  const cache = path.join(dataRoot,'timeline-desktop-v2');
  let capture;
  function getPick(p) {
    const pick=String(p.pickCode||p.pick||'');
    if(!/^[\w-]{1,128}$/.test(pick)) throw Error('影片标识无效');
    return pick;
  }
  const countFor=p=>[4,6,8,12].includes(p.count)?p.count:6;
  function config(sources) {
    const next={};
    for(const [id,host] of Object.entries(defaults)) {
      const url=new URL(sources?.[id]?.url || 'https://'+host);
      if(url.protocol!=='https:'||!/^([a-z0-9-]+\.)+[a-z0-9-]+$/i.test(url.hostname)||/^[0-9.]+$/.test(url.hostname)||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash)
        throw Error(id+'：请填写公开 HTTPS 网站域名');
      next[id]=url.origin;
    }
    settings.sources=next;save();
  }
  async function test(id) {
    if(!Object.hasOwn(defaults,id))throw Error('未知刮削源');
    const start=performance.now();
    try {
      const response=await request(new URL(settings.sources?.[id]||'https://'+defaults[id]),{signal:AbortSignal.timeout(12000),headers:{'User-Agent':'ABMediaDesktop/0.12'}});
      void response.body?.cancel().catch(()=>{});
      return {status:response.status,ms:Math.round(performance.now()-start)};
    } catch(e) {throw Error(id+' 连接失败（'+Math.round(performance.now()-start)+'ms）：'+(e.cause?.code||e.name));}
  }
  function run(exe,args,options={}) {
    return new Promise((resolve,reject)=>{
      const child=cp.spawn(exe,args,{cwd:root,stdio:'ignore',...options});
      child.once('error',reject); child.once('spawn',()=>resolve(child));
    });
  }
  async function select() {
    const file=await new Promise((resolve,reject)=>{
      const child=cp.spawn(player,['--pick-player'],{cwd:root,stdio:['ignore','pipe','ignore']});
      const chunks=[]; child.stdout.on('data',b=>chunks.push(b));child.once('error',reject);
      child.once('close',code=>code===0?resolve(Buffer.concat(chunks).toString('utf8').trim()):reject(Error('无法打开播放器选择窗口')));
    });
    if(!file)return getSettings();
    if(!/^(mpv|mpv\.com|vlc|potplayer(mini)?(64)?|mpc-hc(64)?|mpc-be(64)?)\.exe$/i.test(path.basename(file)))throw Error('请选择 mpv、VLC、PotPlayer、MPC-HC 或 MPC-BE 的程序文件');
    settings.player=file;save();return getSettings();
  }
  const getSettings=()=>({player:settings.player||'',mode:settings.mode||'ask'});
  function subs(pick) {
    if(!subtitles.has(pick))subtitles.set(pick,{file:path.join(root,'sub-'+crypto.randomBytes(10).toString('hex')+'.json'),items:[],done:false});
    return subtitles.get(pick);
  }
  async function play(p) {
    const pick=getPick(p), start=Math.max(0,Number(p.startTime)||0);
    const {sources=[]}=await mountCall('resolve',{pick,originalOnly:true});
    if(!sources.length)throw Error('115 未返回原画播放地址，请重试');
    const sub=subs(pick);
    if((p.playerMode||settings.mode)==='external') {
      const executable=settings.player;
      if(!executable||!fs.existsSync(executable))throw Error('请先选择本地播放器');
      if(p.searching)for(let i=0;i<40&&!sub.done;i++)await new Promise(resolve=>setTimeout(resolve,200));
      const file=sub.items[0]?.Path;
      const name=path.basename(executable).toLowerCase();
      // MPV already supports the 115 User-Agent. Other players use our range-capable proxy.
      const url=name.startsWith('mpv')?sources[0].Url:playbackStreams.register(sources,{...p,fileName:p.fileName||names.get(pick)}).sources[0].url;
      let args;
      if(name.startsWith('mpv'))args=['--user-agent=ABMediaDemo/1.0','--start='+start,...(file?['--sub-file='+file]:[]),'--',url];
      else if(name==='vlc.exe')args=['--http-user-agent=ABMediaDemo/1.0','--start-time='+start,...(file?['--sub-file='+file]:[]),url];
      else if(name.startsWith('potplayer'))args=[url,'/seek='+formatClock(start),...(file?['/sub='+file]:[])];
      else args=[url,'/startpos',formatClock(start),...(file?['/sub',file]:[])];
      await run(executable,args);
      return {started:true,subtitleAttached:!!file};
    }
    const request=path.join(root,'play-'+crypto.randomBytes(10).toString('hex')+'.json');
    fs.writeFileSync(request,JSON.stringify({Title:names.get(pick)||p.fileName||'115 原画',Sources:sources,Start:start,Subtitles:sub.file}));
    try {await run(player,[request]);}catch(e){fs.rmSync(request,{force:true});throw e;}
    return {started:true};
  }
  const formatClock=s=>new Date(Math.floor(s)*1000).toISOString().slice(11,19);
  const getDir=(pick,count)=>path.join(cache,pick,String(count));
  function snapshot(pick,count) {
    const dir=getDir(pick,count), frames=[];
    let duration=0;
    try {duration=Number(fs.readFileSync(path.join(dir,'duration'),'utf8'));}catch{}
    for(let i=0;duration>0&&i<count;i++)if(fs.existsSync(path.join(dir,i+'.jpg')))
      frames.push({index:i,seconds:duration*(.2+.6*i/count),url:'/timeline/'+[pick,count,i+'.jpg'].join('/')});
    const job=jobs.get(pick+':'+count);
    return {state:frames.length===count?'ready':job?.state||'idle',frames,error:job?.error||''};
  }
  function start(pick,count) {
    const key=pick+':'+count;
    const state=snapshot(pick,count);
    if(['ready','loading'].includes(state.state))return state;
    if(capture)capture.kill();
    jobs.clear();
    const job={state:'loading'};jobs.set(key,job);
    void (async()=>{
      let request;
      try {
        const {sources=[]}=await mountCall('resolve',{pick,originalOnly:true});
        if(jobs.get(key)!==job)return;
        if(!sources.length)throw Error('115 没有可用于截图的原画地址');
        const dir=getDir(pick,count);fs.mkdirSync(dir,{recursive:true});
        request=path.join(root,'capture-'+crypto.randomBytes(10).toString('hex')+'.json');
        fs.writeFileSync(request,JSON.stringify({Urls:sources.map(s=>s.Url),Directory:dir,Count:count}));
        await new Promise((resolve,reject)=>{
          const child=cp.spawn(player,['--capture',request],{cwd:root,stdio:'ignore',windowsHide:true});capture=child;
          const timer=setTimeout(()=>child.kill(),150000);
          child.once('error',e=>{clearTimeout(timer);reject(e);});
          child.once('close',code=>{clearTimeout(timer);if(capture===child)capture=null;code===0?resolve():reject(Error('取帧失败，可重试'));});
        });
        job.state='partial';job.error='有时间点无法取帧，可重试缺失截图';
      }catch(e){job.state='error';job.error=e.message;}
      finally{if(request)fs.rmSync(request,{force:true});}
    })();
    return snapshot(pick,count);
  }
  return {
    request,
    permits:origin=>Object.values(settings.sources||{}).includes(origin),
    rewrite(url){
      const canonical=h=>h.replace(/^www\./,'');
      const source=Object.keys(defaults).find(id=>canonical(defaults[id])===canonical(url.hostname));
      if(!source||!settings.sources?.[source])return url;
      const destination=new URL(settings.sources[source]);
      destination.pathname=url.pathname;destination.search=url.search;
      return destination;
    },
    image(url,res) {
      const m=/^\/timeline\/([\w-]{1,128})\/(4|6|8|12)\/(\d{1,2})\.jpg$/.exec(url);
      if(!m||Number(m[3])>=Number(m[2]))return false;
      const file=path.join(getDir(m[1],m[2]),Number(m[3])+'.jpg');
      if(!fs.existsSync(file))return false;
      res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store'});
      fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);return true;
    },
    async dispatch(action,p) {
      switch(action) {
        case 'metadata/config':config(p.sources);return {ok:true};
        case 'metadata/test':return test(p.id);
        case 'player/settings':return getSettings();
        case 'player/select':return select();
        case 'player/mode':if(!['internal','external','ask'].includes(p.mode))throw Error('播放方式无效');settings.mode=p.mode;save();return getSettings();
        case 'play':return play(p);
        case 'timeline/start':return start(getPick(p),countFor(p));
        case 'timeline/status':return snapshot(getPick(p),countFor(p));
        case 'subtitle/results': {
          const job=subs(getPick(p));
          for(const item of (Array.isArray(p.items)?p.items:[]).slice(0,12)) {
            if(typeof item.body!=='string'||item.body.length>1100000)continue;
            const ext=String(item.format||'').toLowerCase().replace(/^\./,'');
            const digest=crypto.createHash('sha256').update(item.body).digest('hex');
            if(job.items.some(saved=>saved.Digest===digest)||job.items.length>=12)continue;
            const file=job.file.slice(0,-5)+'-'+job.items.length+'.'+(['ass','srt','ssa','vtt','sub'].includes(ext)?ext:'srt');
            fs.writeFileSync(file,Buffer.from(item.body,'base64'));
            job.items.push({Path:file,Label:String(item.label||'在线字幕'),Source:String(item.source||''),Digest:digest});
          }
          fs.writeFileSync(job.file+'.tmp',JSON.stringify(job.items));fs.renameSync(job.file+'.tmp',job.file);
          job.done=true;return {ok:true};
        }
      }
    }
  };
})();
