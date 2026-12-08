import { computed, ref } from 'vue'

export type ColorTheme = 'light' | 'dark'

const STORAGE_KEY = 'vm-color-theme'

function readStoredTheme(): ColorTheme {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored === 'dark' || stored === 'light') return stored
  } catch {
    // localStorage 不可用时回退浅色
  }
  return 'light'
}

const theme = ref<ColorTheme>(readStoredTheme())

function applyTheme(value: ColorTheme) {
  const root = document.documentElement
  root.dataset.theme = value
  root.classList.toggle('dark', value === 'dark')
  root.style.colorScheme = value
}

/** 在应用挂载前同步一次，避免主题闪烁 */
export function initTheme(): void {
  applyTheme(theme.value)
}

export function useTheme() {
  const isDark = computed(() => theme.value === 'dark')

  function setTheme(value: ColorTheme) {
    theme.value = value
    applyTheme(value)
    try {
      window.localStorage.setItem(STORAGE_KEY, value)
    } catch {
      // 忽略存储失败
    }
  }

  function toggleTheme() {
    setTheme(isDark.value ? 'light' : 'dark')
  }

  return { theme, isDark, setTheme, toggleTheme }
}
