import { onBeforeUnmount, onMounted } from 'vue'
import { useV1Preferences } from '@/v1/stores/preferences'

/**
 * 公开介绍/登录页不在 V1AppShell 内，需要临时激活 V1 设计令牌；
 * 离开公开页时移除，避免污染 V0.9。
 */
export function useV1PublicTheme(): void {
  const prefs = useV1Preferences()
  const root = document.documentElement
  onMounted(() => {
    root.setAttribute('data-v1-active', '')
    root.setAttribute('data-v1-theme', prefs.resolvedTheme)
    root.setAttribute('data-v1-density', prefs.density)
    root.classList.toggle('dark', prefs.resolvedTheme === 'dark')
  })
  onBeforeUnmount(() => {
    root.removeAttribute('data-v1-active')
    root.removeAttribute('data-v1-theme')
    root.removeAttribute('data-v1-density')
    root.classList.remove('dark')
  })
}
