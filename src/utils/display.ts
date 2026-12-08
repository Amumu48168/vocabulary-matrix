import type { DocFileType, DocStatus, Notebook, WordSource } from '@/types'
import { formatDate } from '@/utils'

/** 单词本主题色 */
export const NOTEBOOK_TONES: Record<Notebook['color'], { bg: string; color: string; gradient: string }> = {
  indigo: { bg: '#eef2ff', color: '#4338ca', gradient: 'linear-gradient(135deg,#6366f1,#818cf8)' },
  violet: { bg: '#f3efff', color: '#6d28d9', gradient: 'linear-gradient(135deg,#8b5cf6,#c4b5fd)' },
  emerald: { bg: '#e7f8f1', color: '#047857', gradient: 'linear-gradient(135deg,#10b981,#6ee7b7)' },
  amber: { bg: '#fff6e6', color: '#b45309', gradient: 'linear-gradient(135deg,#f59e0b,#fcd34d)' },
  rose: { bg: '#ffeff3', color: '#be123c', gradient: 'linear-gradient(135deg,#f43f5e,#fda4af)' },
  sky: { bg: '#e6f6ff', color: '#0369a1', gradient: 'linear-gradient(135deg,#0ea5e9,#7dd3fc)' },
}

/** 文档类型视觉映射 */
export const DOC_TYPE_META: Record<DocFileType, { label: string; color: string; bg: string }> = {
  pdf: { label: 'PDF', color: '#b42318', bg: '#fef3f2' },
  docx: { label: 'DOCX', color: '#1d4ed8', bg: '#eff4ff' },
  xlsx: { label: 'XLSX', color: '#047857', bg: '#ecfdf5' },
  csv: { label: 'CSV', color: '#0f766e', bg: '#f0fdfa' },
  txt: { label: 'TXT', color: '#52525b', bg: '#f4f4f5' },
}

/** 文档处理状态 */
export const DOC_STATUS_META: Record<DocStatus, { label: string; className: string }> = {
  pending: { label: '待校对', className: 'pill-warning' },
  processing: { label: '提取中', className: 'pill-info' },
  reviewed: { label: '已校对', className: 'pill-success' },
  failed: { label: '处理失败', className: 'pill-danger' },
}

export const SOURCE_LABELS: Record<WordSource, string> = {
  document: '文档提取',
  manual: '手动新增',
  import: '批量导入',
}

export const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

export function formatFullDate(date = new Date()): string {
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAYS[date.getDay()]}`
}

export function getGreeting(date = new Date()): string {
  const hour = date.getHours()
  if (hour < 6) return '夜深了'
  if (hour < 12) return '早上好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

export function shortDate(iso: string | null | undefined): string {
  return formatDate(iso).slice(5)
}

/** 兼容性：判断浏览器语音合成是否可用（原型中的本地朗读） */
export function canUseSpeech(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

export function speakWord(text: string, accent: 'us' | 'uk' = 'us'): boolean {
  if (!canUseSpeech()) return false
  try {
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = accent === 'uk' ? 'en-GB' : 'en-US'
    utterance.rate = 0.92
    window.speechSynthesis.speak(utterance)
    return true
  } catch {
    return false
  }
}
