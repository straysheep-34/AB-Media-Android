import { Crypto115, Drive115 } from '@115master/drive115'
import { FetchRequest } from '@115master/shared'
import { showCaptcha } from '@/app/captcha'
import { showLogin } from '@/app/login'
import { appLogger } from '@/utils/logger'
import { GMRequest } from '@/utils/request/gmRequest'
import { desktop } from '@/desktop/bridge'

const fetchRequest = new FetchRequest()
let captchaApi: Parameters<typeof showCaptcha>[0] | undefined

const instance = new Drive115({
  fetchRequest,
  proApiRequest: new GMRequest(),
  logger: appLogger,
  crypto115: new Crypto115(),
  onError(result) {
    if (result.action === 'relogin') {
      showLogin(result.message)
      return
    }
    if (result.action === 'verify' && captchaApi) {
      try {
        void showCaptcha(captchaApi)
          .catch(e => appLogger.error('[drive115] 人机验证弹窗失败:', e))
      }
      catch (e) {
        appLogger.error('[drive115] 人机验证弹窗失败:', e)
      }
    }
  },
})

captchaApi = instance.auth

// Desktop OAuth mount: web-cookie endpoints are not called. The original UI
// consumes the same normalized file shape, with all account access in the host.
const unsupported = async () => { throw new Error('此操作目前不在 115 开放平台挂载权限内。本地媒体库内容不会影响网盘文件。') }
function mounted<T extends object>(client:T, methods:Record<string,Function>):T {
  return new Proxy(client,{get(target,prop){if(typeof prop==='string'&&prop in methods)return methods[prop];const value=Reflect.get(target,prop);return typeof value==='function'?unsupported:value}})
}
const starKey='ab.media.favorites',descKey='ab.media.notes'
const tagsKey='ab.media.tags',fileTagsKey='ab.media.filetags'
type LocalTag={id:string,name:string,color:string,create_time:number,update_time:number,sort:string}
function tags():LocalTag[]{return Object.values(readLocal(tagsKey)) as LocalTag[]}
function readLocal(key:string):Record<string,unknown>{try{return JSON.parse(localStorage.getItem(key)||'{}')}catch{return {}}}
function saveLocal(key:string,value:Record<string,unknown>){localStorage.setItem(key,JSON.stringify(value))}
async function files(params:Record<string,unknown>){const res=await desktop('files',params);const stars=readLocal(starKey),links=readLocal(fileTagsKey),all=tags();res.data=res.data.map((f:Record<string,unknown>)=>{const key=String(f.fid||'');const ids=Array.isArray(links[key])?links[key] as string[]:[];return {...f,m:stars[key]?1:0,fl:all.filter(t=>ids.includes(t.id))}});return res}
instance.file= mounted(instance.file,{
  getFiles:files,getFilesWithFallback:files,apsGetNatsortFiles:files,
  getPlaylist:(cid:string,offset=0)=>files({cid,offset,limit:100,show_dir:0,type:4,cur:1}),
  searchFiles:(params:Record<string,unknown>)=>files({...params,cur:0,show_dir:0}),
  starFiles:async (p:{file_id:string|string[],star:string})=>{const stars=readLocal(starKey);for(const id of ([] as string[]).concat(p.file_id))stars[id]=p.star==='1';saveLocal(starKey,stars);return {state:true}},
  getFileDesc:async (p:{file_id:string})=>({state:true,desc:readLocal(descKey)[p.file_id]||''}),
  setFileDesc:async(p:{file_id:string,file_desc:string})=>{const notes=readLocal(descKey);notes[p.file_id]=p.file_desc;saveLocal(descKey,notes);return {state:true}},
  getFilesIndexInfo:async()=>({state:false,message:'开放平台未提供容量信息'}),
})
instance.auth=mounted(instance.auth,{logout:()=>desktop('logout')})
instance.user=mounted(instance.user,{getUserAq:async()=>{const s=await desktop('status');return s.connected?{state:true,data:{uid:s.uid||'',uname:'115 开放平台已授权',face:{},vip:{}}}:{state:false,message:'请扫码连接'}}})
instance.tag=mounted(instance.tag,{
  getLabels:async()=>({state:true,data:{list:tags(),total:tags().length}}),
  addLabels:async(items:{name:string,color?:string}[])=>{const data=readLocal(tagsKey),now=Math.floor(Date.now()/1000);const next=items.map(i=>({id:crypto.randomUUID(),name:i.name,color:i.color||'#2670FC',create_time:now,update_time:now,sort:'0'}));next.forEach(t=>data[t.id]=t);saveLocal(tagsKey,data);return {state:true,data:next}},
  editLabel:async(p:{id:string,name:string,color:string})=>{const data=readLocal(tagsKey);if(!data[p.id])throw new Error('标签不存在');data[p.id]={...(data[p.id] as LocalTag),name:p.name,color:p.color};saveLocal(tagsKey,data);return {state:true}},
  deleteLabel:async(p:{id:string})=>{const data=readLocal(tagsKey);delete data[p.id];saveLocal(tagsKey,data);return {state:true}},
  setFileLabels:async(fid:string,ids:string[])=>{const links=readLocal(fileTagsKey);links[fid]=ids;saveLocal(fileTagsKey,links);return {state:true}},
})
instance.video=mounted(instance.video,{})
instance.offline=mounted(instance.offline,{})
instance.image=mounted(instance.image,{})
instance.upload=mounted(instance.upload,{})
instance.extract=mounted(instance.extract,{})

export const drive115 = instance
