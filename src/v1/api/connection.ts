import { inject, type InjectionKey } from 'vue'

export interface Connection {
  alias: string
  command(action: string, fields?: Record<string, unknown>): Promise<boolean>
  study(action: string, sessionId: string): Promise<boolean>
  logout(): Promise<void>
}

export const connectionKey: InjectionKey<Connection> = Symbol('v1-server')
export const useConnection = () => inject(connectionKey, null)
