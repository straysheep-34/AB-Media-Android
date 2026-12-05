<template>
  <section class="px-3 pb-12 pt-5 sm:px-6">
    <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div><p class="text-xs font-bold tracking-widest text-[#B6F508]">115 · 已授权连接</p><h1 class="mt-1 text-2xl font-bold">网盘文件</h1><p class="mt-1 text-sm text-[#A1A1AA]">浏览挂载目录，并把指定目录导入影视库。</p></div>
      <button class="rounded-lg bg-[#B6F508] px-4 py-2 text-sm font-bold text-[#121215]" @click="store.configureIndexRootFolders()">设置扫描目录</button>
    </div>
    <div class="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-[#18181B] p-3 text-sm">
      <button class="rounded-md bg-white/5 px-3 py-1.5" @click="navigate('0')">根目录</button>
      <template v-for="part in breadcrumb" :key="part.cid"><span class="text-[#71717A]">/</span><button class="rounded-md px-2 py-1 hover:bg-white/10" @click="navigate(part.cid)">{{ part.name }}</button></template>
      <button class="ml-auto rounded-md bg-white/5 px-3 py-1.5" @click="load()">刷新</button>
    </div>
    <div v-if="error" class="my-4 rounded-lg border border-red-400/30 bg-red-400/10 p-4 text-sm text-red-300">{{ error }}</div>
    <div class="mt-4 overflow-hidden rounded-xl border border-white/10 bg-[#18181B]">
      <div class="grid grid-cols-[1fr_100px_130px] gap-4 border-b border-white/10 px-4 py-3 text-xs text-[#A1A1AA]"><span>名称</span><span>类型</span><span class="text-right">大小</span></div>
      <button v-for="item in items" :key="item.fid||item.cid" class="grid w-full grid-cols-[1fr_100px_130px] items-center gap-4 border-b border-white/5 px-4 py-3 text-left text-sm hover:bg-white/5" @click="activate(item)">
        <span class="flex min-w-0 items-center gap-3"><span class="text-lg text-[#B6F508]">{{ item.fc===0?'▣':item.iv===1?'▶':'·' }}</span><span class="truncate">{{ item.n }}</span></span><span class="text-[#A1A1AA]">{{ item.fc===0?'文件夹':item.iv===1?'视频':'文件' }}</span><span class="text-right text-[#A1A1AA]">{{ item.fc===0?'—':format(item.s) }}</span>
      </button>
      <p v-if="loading" class="p-5 text-center text-sm text-[#A1A1AA]">正在读取…</p><p v-else-if="!items.length" class="p-5 text-center text-sm text-[#A1A1AA]">目录为空</p>
      <button v-if="items.length<total&&!loading" class="w-full p-4 text-sm font-semibold text-[#B6F508]" @click="load(true)">加载更多（{{ items.length }} / {{ total }}）</button>
    </div>
  </section>
</template>
<script setup lang="ts">
import { ref,watch } from 'vue'
import { useRoute,useRouter } from 'vue-router'
import { desktop } from './bridge'
import { useMediaLibraryStore } from '@/store/mediaLibrary'
type FileItem={fid?:string,cid:string,n:string,fc:number,iv:number,pc:string,s:number}
const route=useRoute(),router=useRouter(),store=useMediaLibraryStore(),items=ref<FileItem[]>([]),breadcrumb=ref<{cid:string,name:string}[]>([]),loading=ref(false),error=ref(''),total=ref(0)
let generation=0
async function load(append=false){const id=++generation;loading.value=true;error.value='';if(!append)items.value=[];try{const result=await desktop('files',{cid:String(route.query.cid||'0'),offset:append?items.value.length:0,limit:100,show_dir:1,cur:1});if(id!==generation)return;items.value=append?[...items.value,...result.data]:result.data;total.value=result.count;breadcrumb.value=result.path?.filter((i:{cid:string})=>i.cid!=='0')||[]}catch(e){if(id===generation)error.value=e instanceof Error?e.message:String(e)}finally{if(id===generation)loading.value=false}}
function navigate(cid:string){void router.push({name:'library-mount',query:{cid}})}
async function activate(item:FileItem){if(item.fc===0){navigate(item.cid);return}if(item.iv!==1)return;try{await desktop('play',{pickCode:item.pc,fileName:item.n})}catch(e){error.value=e instanceof Error?e.message:String(e)}}
function format(n:number){return n>1073741824?(n/1073741824).toFixed(1)+' GB':(n/1048576).toFixed(1)+' MB'}
watch(()=>route.query.cid,()=>void load(),{immediate:true})
</script>
