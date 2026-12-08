/**
 * Vocabulary Matrix 原型数据模型
 * 说明：全部为前端演示数据，不连接任何后端 / 数据库。
 */

/** 掌握程度：新词 / 学习中 / 已掌握（保留给旧页面与旧数据迁移） */
export type MasteryLevel = 'new' | 'learning' | 'mastered'

/** 六档熟练度：L0 新词 → L5 固化 */
export type ProficiencyLevel = 0 | 1 | 2 | 3 | 4 | 5

/**
 * 每个词的学习进度。
 * score 是唯一真相，等级 / 颜色 / 复习间隔都从 score 派生。
 */
export interface WordProgress {
  score: number
  lastReviewAt: string | null
  nextReviewAt: string | null
  streak: number
  failCount: number
}

/** 词汇来源 */
export type WordSource = 'document' | 'manual' | 'import'

export interface Phrase {
  id: string
  phrase: string
  meaning: string
}

export interface Example {
  id: string
  sentence: string
  translation: string
  source?: string
}

/** 总词汇库中的词汇（唯一真相来源） */
export interface VocabWord {
  id: string
  word: string
  /** 美式音标（沿用原 phonetic 字段，兼容旧数据） */
  phonetic: string
  /** 英式音标（可选；缺省时回退到 phonetic） */
  phoneticUk?: string
  partOfSpeech: string
  /** 用户可自定义的中文释义 */
  definition: string
  /** 英文释义（可编辑） */
  definitionEn: string
  /** 用户可自定义的词组 */
  phrases: Phrase[]
  examples: Example[]
  /** 用户备注 */
  note: string
  tags: string[]
  mastery: MasteryLevel
  /** 学习进度；旧 localStorage 数据可能没有，加载时会自动补齐 */
  progress?: WordProgress
  starred: boolean
  source: WordSource
  sourceDocumentId?: string
  createdAt: string
  updatedAt: string
}

export interface Notebook {
  id: string
  name: string
  description: string
  /** 视觉主题色标识（前端 token） */
  color: 'indigo' | 'violet' | 'emerald' | 'amber' | 'rose' | 'sky'
  icon: string
  /** 仅记录关系，不承载词汇本身；一个词汇可属于多个单词本 */
  wordIds: string[]
  createdAt: string
  updatedAt: string
  lastStudiedAt: string | null
}

export type DocFileType = 'pdf' | 'docx' | 'xlsx' | 'csv' | 'txt'

/** pending = 待校对，processing = 提取中，reviewed = 已校对，failed = 处理失败 */
export type DocStatus = 'pending' | 'processing' | 'reviewed' | 'failed'

export interface DocFile {
  id: string
  name: string
  type: DocFileType
  sizeKB: number
  uploadedAt: string
  status: DocStatus
  /** 提取到的候选词数量 */
  candidateCount: number
  /** 已确认收录数量 */
  acceptedCount: number
  /** 因重复而跳过的数量 */
  duplicateSkipped: number
  pages?: number
  errorMessage?: string
}

/** 提取候选词 */
export interface ExtractionCandidate {
  id: string
  documentId: string
  word: string
  phonetic: string
  partOfSpeech: string
  definition: string
  definitionEn: string
  /** 原文上下文 */
  context: string
  page: number
  /** 置信度 0-1 */
  confidence: number
  /** 与总词汇库已有词汇重复 */
  isDuplicate: boolean
  /** 重复时对应词汇 id */
  duplicateOf?: string
  selected: boolean
  status: 'pending' | 'accepted' | 'rejected'
}

export type FeedbackResult = 'known' | 'unknown'

/** 学习反馈记录（每次点击「认识 / 不认识」都会记录） */
export interface LearningRecord {
  id: string
  wordId: string
  notebookId?: string
  result: FeedbackResult
  studiedAt: string
  /** 本次卡片停留秒数 */
  durationSec: number
}

export type TrashEntryType = 'word' | 'notebook' | 'document'

export interface TrashWordEntry {
  id: string
  type: 'word'
  deletedAt: string
  word: VocabWord
  /** 删除前所属单词本，用于恢复关系 */
  notebookIds: string[]
}

export interface TrashNotebookEntry {
  id: string
  type: 'notebook'
  deletedAt: string
  notebook: Notebook
}

export interface TrashDocumentEntry {
  id: string
  type: 'document'
  deletedAt: string
  document: DocFile
}

export type TrashEntry = TrashWordEntry | TrashNotebookEntry | TrashDocumentEntry

export interface AppSettings {
  displayName: string
  email: string
  role: string
  dailyGoal: number
  autoPlayPronunciation: boolean
  defaultStudyMode: 'en-to-zh' | 'zh-to-en'
  showPhonetic: boolean
  reduceMotion: boolean
  /** 原型演示模式开关（关闭仅隐藏提示，不改变数据） */
  showDemoHints: boolean
}

/** 上传/解析模拟阶段 */
export type UploadStage = 'idle' | 'uploading' | 'parsing' | 'extracting' | 'deduping' | 'done' | 'error'

export interface UploadTask {
  id: string
  fileName: string
  fileType: DocFileType
  sizeKB: number
  stage: UploadStage
  progress: number
  message: string
  /** 演示：模拟解析出的候选词数 */
  candidateCount: number
  /** 演示：模拟跳过的重复项数 */
  duplicateCount: number
}
