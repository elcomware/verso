import { studioFetch } from '../../adapters/platform'
import { QueueError } from './queueMessages'

export async function queueRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  try {
    const response = await studioFetch(path, { cache: 'no-store', ...init })
    const data = await response.json()
    if (!response.ok) throw new QueueError(data?.code)
    return data
  } catch (error) {
    if (error instanceof QueueError) throw error
    throw new QueueError('storage')
  }
}
