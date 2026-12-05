import { desktop } from '@/desktop/bridge'

export const SCRAPE_SOURCES = [
  { id: 'AVMOO', url: 'https://avmoo.shop', note: '旧版 AVMOO 两阶段 JSON 资料接口' },
  { id: 'JavLibrary', url: 'https://www.javlibrary.com', note: '番号资料' },
  { id: 'JavBus', url: 'https://www.javbus.com', note: '番号资料' },
  { id: 'JavDB', url: 'https://javdb.com', note: '番号资料' },
  { id: 'MissAV', url: 'https://missav.ws', note: '番号资料' },
  { id: 'Jav321', url: 'https://jp.jav321.com', note: '番号资料' },
  { id: 'AVBASE', url: 'https://www.avbase.net', note: '番号资料' },
  { id: 'MGStage', url: 'https://www.mgstage.com', note: '特定系列' },
  { id: 'FD2PPV', url: 'https://fd2ppv.cc', note: 'FC2 资料' },
  { id: 'FC2Official', url: 'https://adult.contents.fc2.com', note: 'FC2 官方资料' },
  { id: 'FANZA', url: 'https://api.video.dmm.co.jp', note: '官方资料接口；原版 FANZA 开关同时生效' },
  { id: 'AVDB', url: 'https://avdbapi.com', note: '旧版 AVDB 的公共资料接口' },
] as const

type Config = Record<string,{enabled:boolean;url:string}>
const key = 'ab.scrape.sources.v1'
export function readSourceSettings(): Config {
  try { return JSON.parse(localStorage.getItem(key) || '{}') } catch { return {} }
}
export function sourceEnabled(id:string) { return readSourceSettings()[id]?.enabled !== false }
export async function saveSourceSettings(config:Config) {
  await desktop('metadata/config', { sources:config })
  localStorage.setItem(key,JSON.stringify(config))
}
