export type V1AuthChannelType = 'wechat' | 'phone' | 'email'

export interface V1AccountChannel {
  type: V1AuthChannelType
  identifier: string
  verifiedAt: string
}

export interface V1SecurityNotification {
  id: string
  kind: 'password' | 'bind' | 'unbind' | 'reset' | 'delete'
  channel: string
  message: string
  createdAt: string
  simulated: true
}

export interface V1Account {
  id: string
  nickname: string
  avatarDataUrl: string | null
  createdAt: string
  channels: V1AccountChannel[]
  passwordHash: string | null
  notifications: V1SecurityNotification[]
}

export interface V1AccountSession {
  id: string
  accountId: string
  createdAt: string
  expiresAt: string
  remember: boolean
  device: {
    label: string
    browser: string
    type: 'desktop' | 'mobile'
  }
  lastActiveAt: string
}

export interface V1VerificationRequest {
  id: string
  type: V1AuthChannelType
  identifier: string
  purpose: 'login' | 'bind' | 'reset' | 'reauth'
  createdAt: string
  expiresAt: string
  attempts: number
  consumed: boolean
}

export interface V1AuthProof {
  password?: string
  requestId?: string
  code?: string
}

export type V1AccountOperationResult =
  | { status: 'success'; reason?: string; accountId?: string }
  | { status: 'failed'; reason: string }
  | { status: 'unbound'; ticketId: string; accountExists: false }
