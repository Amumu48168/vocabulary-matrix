import { computed, ref } from 'vue'
import { defineStore } from 'pinia'

export interface V1ChromeConfig {
  title?: string
  subtitle?: string
  searchVisible?: boolean
  searchPlaceholder?: string
  primaryLabel?: string
  primaryVisible?: boolean
  primaryHandler?: (() => void) | null
  backVisible?: boolean
  backHandler?: (() => void) | null
}

export const useV1ChromeStore = defineStore('v1-chrome', () => {
  const title = ref('')
  const subtitle = ref('')
  const search = ref('')
  const searchVisible = ref(false)
  const searchPlaceholder = ref('搜索词汇或释义')
  const primaryLabel = ref('')
  const primaryVisible = ref(false)
  const primaryHandler = ref<(() => void) | null>(null)
  const backVisible = ref(false)
  const backHandler = ref<(() => void) | null>(null)
  const version = ref(0)

  function configure(options: V1ChromeConfig): void {
    title.value = options.title ?? ''
    subtitle.value = options.subtitle ?? ''
    searchVisible.value = Boolean(options.searchVisible)
    searchPlaceholder.value = options.searchPlaceholder ?? '搜索词汇或释义'
    primaryLabel.value = options.primaryLabel ?? ''
    primaryVisible.value = Boolean(options.primaryVisible)
    primaryHandler.value = options.primaryHandler ?? null
    backVisible.value = Boolean(options.backVisible)
    backHandler.value = options.backHandler ?? null
    version.value += 1
  }

  function setSearch(value: string): void {
    search.value = value
  }

  function setSubtitle(value: string): void {
    subtitle.value = value
  }

  function clearSearch(): void {
    search.value = ''
  }

  const hasCustomChrome = computed(() => Boolean(title.value))

  return {
    title,
    subtitle,
    search,
    searchVisible,
    searchPlaceholder,
    primaryLabel,
    primaryVisible,
    primaryHandler,
    backVisible,
    backHandler,
    version,
    hasCustomChrome,
    configure,
    setSearch,
    setSubtitle,
    clearSearch,
  }
})
