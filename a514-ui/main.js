import {createApp,h} from 'vue'
import {createPinia} from 'pinia'
import {createRouter,createWebHistory,RouterView} from 'vue-router'
import {makeInstaller,ElButton,ElCheckbox,ElDialog,ElDrawer,ElDropdown,ElIcon,ElInput,
  ElInputNumber,ElPagination,ElPopover,ElRadio,ElSelect,ElSwitch,ElTooltip,ElMessage,ElMessageBox} from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import '@/styles/index.css'
import '@/v1/styles/index.css'
import '@/v1/styles/ux-a5.css'
import '@/v1/styles/a514-visual-parity.css'
import {useV1DocumentStore} from '@/v1/stores/documents'
import {connectionKey} from '@/v1/api/connection'
import {useV1LibraryStore} from '@/v1/stores/library'
import {useV1LearningStore} from '@/v1/stores/learning'
import Shell from '@/v1/layouts/V1AppShell.vue'
import Access from './Access.vue'
import {api,connect} from './client'

const views=[
  ['vocabulary','个人词库',()=>import('@/v1/views/V1VocabularyView.vue')],
  ['notebooks','单词本',()=>import('@/v1/views/V1NotebookListView.vue')],
  ['notebooks/:notebookId','单词本详情',()=>import('@/v1/views/V1NotebookDetailView.vue')],
  ['documents','文档库',()=>import('@/v1/views/V1DocumentsView.vue')],
  ['documents/:documentId/reader','阅读器',()=>import('@/v1/views/V1DocumentReaderView.vue')],
  ['learning','学习中心',()=>import('@/v1/views/V1LearningView.vue')],
  ['learning/session/:sessionId','学习会话',()=>import('@/v1/views/V1LearningSessionView.vue')],
  ['learning/stats','学习统计',()=>import('@/v1/views/V1LearningStatsView.vue')],
  ['learning/history','学习历史',()=>import('@/v1/views/V1LearningHistoryView.vue')]
]
const unavailable='本机联调尚未接入该功能，未保存任何更改'
async function boot(){
  let data
  if(!location.hash){
    try{data=await api('state')}catch(e){if(e.status!==401)throw e}
  }
  if(!data){createApp(Access).mount('#app');return}
  const router=createRouter({history:createWebHistory(),routes:[
    {path:'/v1',component:Shell,children:views.map(([path,title,component])=>({path,meta:{title},component}))},
    {path:'/:pathMatch(.*)*',component:Access,meta:{blocked:true}}
  ]})
  router.beforeEach((to,from)=>{
    if(to.meta.blocked||to.params.notebookId==='trash'){
      if(!from.matched.length)return '/v1/vocabulary'
      ElMessage.info(unavailable)
      return false
    }
  })
  const app=createApp({render:()=>h(RouterView)})
  app.config.errorHandler=e=>ElMessage.error(e.message===unavailable?unavailable:'操作未完成，请刷新核对')
  app.use(makeInstaller([ElButton,ElCheckbox,ElDialog,ElDrawer,ElDropdown,ElIcon,ElInput,
    ElInputNumber,ElPagination,ElPopover,ElRadio,ElSelect,ElSwitch,ElTooltip,ElMessage,ElMessageBox]),{locale:zhCn})
  const pinia=createPinia()
  app.use(pinia)
  const library=useV1LibraryStore(pinia),learning=useV1LearningStore(pinia)
  // Reject prototype mutations before the action runs. Only read selectors are shared.
  library.$onAction(({name})=>{
    if(!/^(get|active|effective|display|toRow|find|notebookWord|childTrash)/.test(name))throw Error(unavailable)
  },true)
  learning.$onAction(({name})=>{
    if(/^(startSession|set|endSession|claim|reset|update|reveal|skipCurrent|submitFeedback)/.test(name))throw Error(unavailable)
  },true)
  const docs=useV1DocumentStore(pinia)
  docs.$onAction(({name})=>{
    if(!/^(get|active|query|candidate|document|folderName|latestUndoFor|planImport|currentTimeMs|setDevicePrefs|updateReadingPrefs|resetReadingPrefs|reviewSummary|pendingReview)/.test(name))throw Error(unavailable)
  },true)
  const connection=connect(data,library,learning,docs)
  router.beforeResolve(async to=>{
    if(!to.params.documentId)return true
    try{await connection.openText(to.params.documentId);return true}
    catch{ElMessage.error('无法打开该文档');return '/v1/documents'}
  })
  app.provide(connectionKey,connection)
  app.use(router)
  await router.isReady()
  app.mount('#app')
  const verify=async()=>{
    try{
      const res=await api('session')
      if(res.context!==data.context)location.reload()
      learning.refreshDate()
    }catch(e){if(e.status===401)location.replace('/v1/login')}
  }
  setInterval(verify,15000)
  window.addEventListener('focus',verify)
}
boot().catch(()=>{document.querySelector('#app').textContent='无法连接本机服务，请刷新重试。'})
