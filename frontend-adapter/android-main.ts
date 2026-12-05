import './main'
import { userSettings } from '@/utils/userSettings'
userSettings.value.syncMarkersToFileDesc = false
import { useDataSubtitles } from '@/pages/video/data/useSubtitlesData'
import { getAvNumber } from '@/utils/getNumber'
import { desktop } from './bridge'

async function blob64(blob: Blob): Promise<string> {
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]||'');reader.onerror=reject;reader.readAsDataURL(blob)})
}
const search=useDataSubtitles()
Object.assign(window,{ABSearchSubtitles:async(pick:string,title:string,duration:number)=>{
  try {
    const keyword=getAvNumber(title)||title.replace(/\.[^.]+$/,'')
    const results=await search.execute(0,pick,title,keyword,duration)
    const items=[]
    for(const sub of results.slice(0,20)) {
      if(!sub.raw || sub.raw.size>800000)continue
      items.push({source:sub.source,label:sub.label,format:sub.format,body:await blob64(sub.raw)})
    }
    await desktop('subtitle/results',{pick,items})
  } catch(e) { await desktop('subtitle/results',{pick,items:[],error:String(e)}) }
}})

