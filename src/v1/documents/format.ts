import type {
  V1CandidateStatus,
  V1Document,
  V1DocumentReviewStatus,
  V1ExtractStatus,
  V1ParseStatus,
} from './types'

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function parseLabel(status: V1ParseStatus): string {
  return { unparsed: '未解析', parsing: '解析中', success: '解析成功', partial: '部分成功', failed: '解析失败' }[status]
}

export function extractLabel(status: V1ExtractStatus): string {
  return {
    'not-extracted': '未提取',
    extracting: '提取中',
    success: '提取成功',
    failed: '提取失败',
    cancelled: '已取消',
  }[status]
}

export function reviewLabel(status: V1DocumentReviewStatus): string {
  return { 'not-started': '未开始', reviewing: '审核中', completed: '完成' }[status]
}

export function candidateLabel(status: V1CandidateStatus): string {
  return {
    pending: '待审核',
    included: '已入库',
    linked: '已关联',
    ignored: '已忽略',
    'link-pending': '关联待处理',
  }[status]
}

export function documentKindLabel(doc: V1Document): string {
  return { pdf: 'PDF', txt: 'TXT', paste: '粘贴文本' }[doc.kind]
}

export function formatDateTime(value: string | null): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Shanghai',
  }).format(new Date(value))
}

export function formatShortDate(value: string | null): string {
  if (!value) return '未读'
  return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeZone: 'Asia/Shanghai' }).format(new Date(value))
}
