import base from './vite.desktop.config'
import { defineConfig, mergeConfig } from 'vite'
import { resolve } from 'node:path'
export default mergeConfig(base,defineConfig({build:{outDir:'android-dist',rollupOptions:{input:resolve(__dirname,'android.html')}},define:{__115MASTER_VERSION__:JSON.stringify('AB Media Android 0.5 · 2.8.17')}}))

