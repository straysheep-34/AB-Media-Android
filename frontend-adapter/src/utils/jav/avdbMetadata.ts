import type { JavInfoSource } from './loadInfo'
import type { JavInfo } from './jav'
import { normalizeAvNumber, JAV_SOURCE } from './jav'
import { getAvNumber } from '@/utils/getNumber'
import { GMRequestInstance } from '@/utils/request/gmRequest'

/** Metadata-only adapter for the previous AVDB Mini public catalogue. */
export class AvdbMetadata implements JavInfoSource {
  source=JAV_SOURCE.AVDB
  async getInfoByCache():Promise<JavInfo|undefined>{return undefined}
  async getInfo(number:string):Promise<JavInfo|undefined>{
    const baseUrl='https://avdbapi.com'
    const searchUrl=baseUrl+'/zh/api.php/provide/vod?'+new URLSearchParams({ac:'detail',wd:number,pg:'1'})
    const response=await GMRequestInstance.get(searchUrl,{timeout:6000})
    if(response.status!==200)return
    const data=await response.json() as {list?:Record<string,unknown>[]}
    const norm=normalizeAvNumber(number)
    const row=data.list?.find(r=>[r.vod_name,r.vod_sub,r.vod_en,r.vod_number,r.vod_code].some(x=>typeof x==='string'&&normalizeAvNumber(getAvNumber(x)||x)===norm))
    if(!row)return
    const field=(k:string)=>typeof row[k]==='string'?String(row[k]).trim():''
    const names=(k:string)=>field(k).split(/[,，、/]+/).map(name=>name.trim()).filter(Boolean).map(name=>({name}))
    const title=field('vod_name'),cover=field('vod_pic')
    if(!title)return
    return {source:this.source,baseUrl,searchUrl,detailUrl:searchUrl,avNumber:number,title,actors:names('vod_actor'),director:names('vod_director'),category:names('vod_tag'),...(cover.startsWith('https://')?{cover:{url:cover}}:{})}
  }
}
