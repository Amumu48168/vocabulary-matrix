import { createApp } from 'vue'
import { createPinia } from 'pinia'
import {
  makeInstaller, ElButton, ElCheckbox, ElDialog, ElDrawer, ElDropdown,
  ElIcon, ElInput, ElInputNumber, ElPagination, ElPopover, ElRadio, ElSelect, ElSwitch, ElTooltip, ElMessage, ElMessageBox,
} from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'

import App from './App.vue'
import router from './router'
import { initTheme } from './composables/useTheme'
import { installV1TestBridge } from './v1/testBridge'
import { canWriteAccountScope, ensureDevFixtureSession, peekSession } from './v1/account/service'
import { useV1AccountStore } from './v1/account/store'
import { useV1LearningStore } from './v1/stores/learning'
import { useV1DocumentStore } from './v1/stores/documents'
import { useV1TaskCenterStore } from './v1/tasks/store'
import './styles/index.css'
import './v1/styles/index.css'
import './v1/styles/ux-a5.css'
import './v1/styles/a514-visual-parity.css'

initTheme()

const app = createApp(App)
const pinia = createPinia()

// 仅开发环境：D1–D5 既有回归通过显式合成测试账户获得会话。
// 生产构建没有测试桥，业务路由仍要求真实登录态。
if (import.meta.env.DEV) ensureDevFixtureSession()

app.use(pinia)
const accountStore = useV1AccountStore(pinia)
accountStore.initialize()
const pageAccountId = accountStore.currentAccount?.id ?? ''
const learningStore = useV1LearningStore(pinia)
learningStore.initialize()
const documentStore = useV1DocumentStore(pinia)
const taskCenterStore = useV1TaskCenterStore(pinia)
router.afterEach(() => {
  if (!canWriteAccountScope(pageAccountId)) return
  learningStore.reconcileDecay()
  learningStore.refreshDate()
})
window.setInterval(() => learningStore.reconcileDecay(), 60_000)
window.setInterval(() => learningStore.refreshDate(), 30_000)
window.setInterval(() => {
  if (!canWriteAccountScope(pageAccountId)) return
  if (documentStore.autoAdvance) documentStore.advanceTasks()
  taskCenterStore.advance()
}, 500)
function validateSession(): void {
  const session = peekSession()
  if (session.status !== 'valid') {
    accountStore.refresh()
    const path = window.location.pathname
    if (path.startsWith('/v1') && path !== '/v1/login' && path !== '/v1/welcome') {
      const reason = session.status === 'expired' ? 'expired' : 'revoked'
      window.location.assign(`/v1/login?reason=${reason}`)
    }
  }
}
window.setInterval(validateSession, 15_000)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return
  validateSession()
  if (!canWriteAccountScope(pageAccountId)) return
  learningStore.reconcileDecay()
  learningStore.refreshDate()
  accountStore.touchCurrentSession()
})
window.addEventListener('focus', () => {
  learningStore.refreshDate()
})
window.addEventListener('storage', (event) => {
  if (event.key !== 'vm-v1-active-account-v1' && event.key !== 'vm-v1-current-session-v1') return
  const session = peekSession()
  if (session.status !== 'valid' || session.account.id !== accountStore.currentAccount?.id) {
    window.location.assign('/v1/login?reason=switched')
  }
})
if (import.meta.env.DEV) installV1TestBridge(pinia)
app.use(router)
// Dropdown, Select and Radio install their child components.
const controls = makeInstaller([
  ElButton, ElCheckbox, ElDialog, ElDrawer, ElDropdown, ElIcon, ElInput,
  ElInputNumber, ElPagination, ElPopover, ElRadio,
  ElSelect, ElSwitch, ElTooltip, ElMessage, ElMessageBox,
])
app.use(controls, { locale: zhCn })

app.mount('#app')
