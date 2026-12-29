// Calls across these boundaries expose web types, never a Wails runtime object.
export type RequestPort = (path: string, init?: RequestInit) => Promise<Response>
export type HostCall = <T>(method: string, ...args: unknown[]) => Promise<T>
export type Handoff = 'saved' | 'shared' | 'cancelled'

export interface WindowPort {
  minimise(): Promise<void>
  toggle(): Promise<void>
  maximised(): Promise<boolean>
  listen(close: () => void): Promise<() => void>
  close(): Promise<void>
}
