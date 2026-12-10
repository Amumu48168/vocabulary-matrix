import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import type { V1Density, V1ResolvedTheme, V1ThemePreference } from '@/v1/types'

const STORAGE_KEY = 'vm-v1-preferences-v1'

interface StoredPreferences {
  theme?: V1ThemePreference
  density?: V1Density
  sidebarCollapsed?: boolean
}

function readPreferences(): StoredPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as StoredPreferences
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function isTheme(value: unknown): value is V1ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark'
}

function isDensity(value: unknown): value is V1Density {
  return value === 'compact' || value === 'standard' || value === 'comfortable'
}

export const useV1Preferences = defineStore('v1-preferences', () => {
  const stored = readPreferences()
  const theme = ref<V1ThemePreference>(isTheme(stored.theme) ? stored.theme : 'system')
  const density = ref<V1Density>(isDensity(stored.density) ? stored.density : 'compact')
  const sidebarCollapsed = ref(Boolean(stored.sidebarCollapsed))
  const systemPrefersDark = ref(false)

  const resolvedTheme = computed<V1ResolvedTheme>(() => {
    if (theme.value === 'light') return 'light'
    if (theme.value === 'dark') return 'dark'
    return systemPrefersDark.value ? 'dark' : 'light'
  })

  function persist(): void {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          theme: theme.value,
          density: density.value,
          sidebarCollapsed: sidebarCollapsed.value,
        }),
      )
    } catch {
      // 原型允许 localStorage 不可用；设置仅在本次会话生效
    }
  }

  function setTheme(value: V1ThemePreference): void {
    theme.value = value
  }

  function setDensity(value: V1Density): void {
    density.value = value
  }

  function setSidebarCollapsed(value: boolean): void {
    sidebarCollapsed.value = value
  }

  function toggleSidebar(): void {
    sidebarCollapsed.value = !sidebarCollapsed.value
  }

  watch([theme, density, sidebarCollapsed], persist)

  return {
    theme,
    density,
    sidebarCollapsed,
    systemPrefersDark,
    resolvedTheme,
    setTheme,
    setDensity,
    setSidebarCollapsed,
    toggleSidebar,
  }
})
