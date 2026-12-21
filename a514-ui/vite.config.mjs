import {fileURLToPath} from 'node:url'
import base from '../vite.config.ts'

const src=fileURLToPath(new URL('../src',import.meta.url)).replaceAll('\\','/')
export default {
  ...base,
  resolve:{alias:[{find:'@',replacement:src},{find:/^element-plus$/,replacement:src+'/element.ts'}]},
  build:{...base.build,outDir:'../backend/a514-dist'}
}
