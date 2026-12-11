import type { Pinia } from 'pinia'
import { useV1LibraryStore } from '@/v1/stores/library'
import { useV1LearningStore } from '@/v1/stores/learning'
import { useV1DocumentStore } from '@/v1/stores/documents'
import { useV1AccountStore } from '@/v1/account/store'
import { useV1TaskCenterStore } from '@/v1/tasks/store'
import { useV1SettingsStore } from '@/v1/stores/settings'
import { useV1Preferences } from '@/v1/stores/preferences'
import {
  homeVocabularyMetrics,
  proficiencyBuckets,
  recentDocuments,
  recentNotebooks,
} from '@/v1/home/selectors'
import * as learningRules from '@/v1/learning/rules'
import { dayKey, splitIntervalByDay } from '@/v1/learning/time'

export interface V1TestBridge {
  pinia: Pinia
  library: ReturnType<typeof useV1LibraryStore>
  learning: ReturnType<typeof useV1LearningStore>
  documents: ReturnType<typeof useV1DocumentStore>
  account: ReturnType<typeof useV1AccountStore>
  useFixtureAccount: () => string
  loadStressVocabularyForTests: (count: number) => number
  taskCenter: ReturnType<typeof useV1TaskCenterStore>
  settings: ReturnType<typeof useV1SettingsStore>
  preferences: ReturnType<typeof useV1Preferences>
  home: {
    metrics: () => ReturnType<typeof homeVocabularyMetrics>
    buckets: () => ReturnType<typeof proficiencyBuckets>
    recentNotebooks: () => ReturnType<typeof recentNotebooks>
    recentDocuments: () => ReturnType<typeof recentDocuments>
    pendingCandidates: () => { pending: number; linkPending: number }
  }
  rules: typeof learningRules
  time: { dayKey: typeof dayKey; splitIntervalByDay: typeof splitIntervalByDay }
}

declare global {
  interface Window {
    __VM_V1_TEST__?: V1TestBridge
  }
}

/**
 * 仅开发环境暴露的测试桥，用于直接调用共享 store 的防御分支和确定性学习规则。
 * 生产构建不安装。
 */
export function installV1TestBridge(pinia: Pinia): void {
  if (!import.meta.env.DEV) return
  window.__VM_V1_TEST__ = {
    pinia,
    library: useV1LibraryStore(pinia),
    learning: useV1LearningStore(pinia),
    documents: useV1DocumentStore(pinia),
    account: useV1AccountStore(pinia),
    useFixtureAccount: () => useV1AccountStore(pinia).useFixtureForTests!(),
    loadStressVocabularyForTests: (count: number) => {
      const lib = useV1LibraryStore(pinia)
      lib.setPersistencePausedForTests(true)
      const base = lib.activeWords[0]
      if (!base) return 0
      for (let offset = 0; offset < count; offset += 1000) {
        const batch: Array<(typeof lib.words)[number]> = []
        for (let index = offset; index < Math.min(count, offset + 1000); index += 1) {
          const suffix = String(index).padStart(6, '0')
          batch.push({
            ...base,
            id: `ux-stress-${suffix}`,
            term: `uxstress${suffix}`,
            partOfSpeech: 'n.',
            proficiency: 0,
            score: index % 101,
            mastered: false,
            addedAt: base.addedAt,
            deletedAt: null,
            definitions: [{ ...base.definitions[0], id: `ux-stress-def-${suffix}`, text: `压力测试释义 ${suffix}`, partOfSpeech: 'n.', deletedAt: null }],
            notebookLinks: [],
            sources: [],
            phrases: [],
            examples: [],
            notes: [],
            pronunciations: [],
            learning: {},
          } as (typeof lib.words)[number])
        }
        lib.words.push(...batch)
      }
      return lib.activeWords.length
    },
    taskCenter: useV1TaskCenterStore(pinia),
    settings: useV1SettingsStore(pinia),
    preferences: useV1Preferences(pinia),
    home: {
      metrics: () => homeVocabularyMetrics(useV1LibraryStore(pinia).words, useV1LibraryStore(pinia).notebooks),
      buckets: () => proficiencyBuckets(useV1LibraryStore(pinia).words),
      recentNotebooks: () => recentNotebooks(useV1LibraryStore(pinia).notebooks),
      recentDocuments: () => recentDocuments(useV1DocumentStore(pinia).documents),
      pendingCandidates: () => {
        const store = useV1DocumentStore(pinia)
        return {
          pending: store.pendingReviewAcrossDocuments().reduce((sum, item) => sum + item.pending, 0),
          linkPending: store.linkPendingAcrossDocuments().reduce((sum, item) => sum + item.pending, 0),
        }
      },
    },
    rules: learningRules,
    time: { dayKey, splitIntervalByDay },
  }
}
