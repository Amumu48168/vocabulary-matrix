import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { accountStorageKey, getActiveAccountId } from '@/v1/account/context'
import { canWriteAccountScope } from '@/v1/account/service'
import { useV1Preferences } from '@/v1/stores/preferences'
import { useV1LearningStore } from '@/v1/stores/learning'
import { useV1DocumentStore } from '@/v1/stores/documents'
import { V1_DEFAULT_EXTRACTION_CONFIG } from '@/v1/documents/fixtures'
import type { V1ExtractionConfig } from '@/v1/documents/types'

const STORAGE_KEY = 'vm-v1-settings-v1'
const VERSION = 1

export type V1SettingsCategory = 'account' | 'appearance' | 'vocabulary' | 'learning' | 'documents' | 'data'
export type V1SettingsSaveState = 'idle' | 'saving' | 'saved' | 'failed'

export interface V1SettingsStored {
  version: number
  vocabulary: {
    dictionaryService: 'system-simulated'
    bilingualMode: 'english-expandable' | 'bilingual'
    accent: 'en-US'
    playbackRate: 1
  }
  documents: {
    defaultExtractionConfig: V1ExtractionConfig
  }
}

function defaults(): V1SettingsStored {
  return {
    version: VERSION,
    vocabulary: {
      dictionaryService: 'system-simulated',
      bilingualMode: 'english-expandable',
      accent: 'en-US',
      playbackRate: 1,
    },
    documents: {
      defaultExtractionConfig: { ...V1_DEFAULT_EXTRACTION_CONFIG },
    },
  }
}

function readDisk(): V1SettingsStored {
  try {
    const raw = localStorage.getItem(accountStorageKey(STORAGE_KEY))
    if (!raw) return defaults()
    const parsed = JSON.parse(raw) as Partial<V1SettingsStored>
    if (!parsed || parsed.version !== VERSION) return defaults()
    const base = defaults()
    return {
      ...base,
      ...parsed,
      vocabulary: { ...base.vocabulary, ...(parsed.vocabulary ?? {}) },
      documents: {
        ...base.documents,
        ...(parsed.documents ?? {}),
        defaultExtractionConfig: {
          ...base.documents.defaultExtractionConfig,
          ...(parsed.documents?.defaultExtractionConfig ?? {}),
        },
      },
    }
  } catch {
    return defaults()
  }
}

export const useV1SettingsStore = defineStore('v1-settings', () => {
  const preferences = useV1Preferences()
  const learning = useV1LearningStore()
  const documents = useV1DocumentStore()
  const accountId = getActiveAccountId()
  const settings = ref<V1SettingsStored>(readDisk())
  documents.updateExtractionConfig(settings.value.documents.defaultExtractionConfig)
  const saveState = ref<V1SettingsSaveState>('idle')
  const saveError = ref('')
  const lastFailedSave = ref<null | { category: V1SettingsCategory; patch: Partial<V1SettingsStored> }>(null)
  let failNextSave = false
  let saveTimer: number | null = null

  const savedAt = ref<string | null>(null)
  const isSaving = computed(() => saveState.value === 'saving')

  function persist(): boolean {
    if (!canWriteAccountScope(accountId)) return false
    try {
      localStorage.setItem(accountStorageKey(STORAGE_KEY, accountId), JSON.stringify(settings.value))
      return true
    } catch {
      saveError.value = '设置存储写入失败（原型模拟）'
      saveState.value = 'failed'
      return false
    }
  }

  function update(category: V1SettingsCategory, patch: Partial<V1SettingsStored>): Promise<boolean> {
    if (category === 'appearance' || category === 'learning' || category === 'account' || category === 'data') {
      return Promise.resolve(true)
    }
    saveState.value = 'saving'
    saveError.value = ''
    return new Promise((resolve) => {
      if (saveTimer) window.clearTimeout(saveTimer)
      saveTimer = window.setTimeout(() => {
        saveTimer = null
        if (!canWriteAccountScope(accountId)) {
          saveState.value = 'failed'
          saveError.value = '账户或会话已失效，请重新打开设置'
          resolve(false)
          return
        }
        const shouldFail = failNextSave
        failNextSave = false
        if (shouldFail) {
          saveState.value = 'failed'
          saveError.value = '模拟设置保存失败，输入已保留'
          lastFailedSave.value = { category, patch }
          resolve(false)
          return
        }
        settings.value = {
          ...settings.value,
          ...patch,
          vocabulary: { ...settings.value.vocabulary, ...(patch.vocabulary ?? {}) },
          documents: {
            ...settings.value.documents,
            ...(patch.documents ?? {}),
            defaultExtractionConfig: {
              ...settings.value.documents.defaultExtractionConfig,
              ...(patch.documents?.defaultExtractionConfig ?? {}),
            },
          },
        }
        const stored = persist()
        saveState.value = stored ? 'saved' : 'failed'
        savedAt.value = new Date().toISOString()
        if (!stored) lastFailedSave.value = { category, patch }
        resolve(stored)
      }, 120)
    })
  }

  function simulateNextSaveFailure(): void {
    failNextSave = true
  }

  function retryLastSave(): Promise<boolean> {
    const pending = lastFailedSave.value
    if (!pending) return Promise.resolve(false)
    return update(pending.category, pending.patch)
  }

  function resetVocabulary(): Promise<boolean> {
    return update('vocabulary', { vocabulary: defaults().vocabulary })
  }

  function resetDocuments(): Promise<boolean> {
    documents.resetReadingPrefs('pdf')
    documents.resetReadingPrefs('text')
    documents.setDevicePrefs({ candidatePanelOpen: true, candidatePanelWidth: 380, highlightEnabled: true })
    documents.updateExtractionConfig(defaults().documents.defaultExtractionConfig)
    return update('documents', { documents: defaults().documents })
  }

  function resetLearning(): void {
    learning.updatePreferences({
      dailyGoalEnabled: true,
      dailyGoal: 20,
      defaultQuantity: 20,
      autoPlay: true,
      playbackRate: 1,
      accent: 'en-US',
    })
  }

  function resetAppearance(): void {
    preferences.setTheme('system')
    preferences.setDensity('compact')
    preferences.setSidebarCollapsed(false)
  }

  async function resetCategory(category: V1SettingsCategory): Promise<void> {
    if (category === 'appearance') resetAppearance()
    else if (category === 'learning') resetLearning()
    else if (category === 'documents') await resetDocuments()
    else if (category === 'vocabulary') await resetVocabulary()
  }

  async function resetAllOrdinary(): Promise<void> {
    resetAppearance()
    resetLearning()
    await resetDocuments()
    await resetVocabulary()
  }

  function setBilingualMode(value: 'english-expandable' | 'bilingual'): Promise<boolean> {
    return update('vocabulary', { vocabulary: { ...settings.value.vocabulary, bilingualMode: value } })
  }

  async function setDefaultExtractionConfig(patch: Partial<V1ExtractionConfig>): Promise<boolean> {
    const ok = await update('documents', {
      documents: {
        defaultExtractionConfig: { ...settings.value.documents.defaultExtractionConfig, ...patch },
      },
    })
    if (ok) documents.updateExtractionConfig(patch)
    return ok
  }

  function clearSaveFeedback(): void {
    saveState.value = 'idle'
    saveError.value = ''
  }

  return {
    settings,
    saveState,
    saveError,
    savedAt,
    isSaving,
    accountId,
    update,
    simulateNextSaveFailure,
    retryLastSave,
    resetCategory,
    resetAllOrdinary,
    resetVocabulary,
    resetDocuments,
    resetLearning,
    resetAppearance,
    setBilingualMode,
    setDefaultExtractionConfig,
    clearSaveFeedback,
  }
})
