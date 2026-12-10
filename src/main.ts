import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'

import App from './App.vue'
import router from './router'
import { initTheme } from './composables/useTheme'
import { installV1TestBridge } from './v1/testBridge'
import { useV1LearningStore } from './v1/stores/learning'
import { useV1DocumentStore } from './v1/stores/documents'
import './styles/index.css'
import './v1/styles/index.css'

initTheme()

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
const learningStore = useV1LearningStore(pinia)
learningStore.initialize()
const documentStore = useV1DocumentStore(pinia)
router.afterEach(() => learningStore.reconcileDecay())
window.setInterval(() => learningStore.reconcileDecay(), 60_000)
window.setInterval(() => {
  if (documentStore.autoAdvance) documentStore.advanceTasks()
}, 500)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') learningStore.reconcileDecay()
})
installV1TestBridge(pinia)
app.use(router)
app.use(ElementPlus, { locale: zhCn })

app.mount('#app')
