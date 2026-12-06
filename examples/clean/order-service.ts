// The same feature as examples/sloppy, written so that vibe-check stays quiet.
// Run: npx vibe-check examples/clean
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { formatTotal } from './format'

export interface Order {
  id: string
  total: number
  notify: boolean
}

export function parseOrder(payload: unknown): Order {
  if (typeof payload !== 'object' || payload === null) {
    throw new TypeError('An order must be an object')
  }

  const { id, total, notify } = payload as Partial<Order>
  if (typeof id !== 'string' || id.length === 0) {
    throw new TypeError('An order needs a non-empty id')
  }
  if (typeof total !== 'number' || !Number.isFinite(total) || total < 0) {
    throw new TypeError('An order total must be a positive number')
  }

  return { id, total, notify: notify === true }
}

export async function saveOrder(order: Order, directory: string): Promise<string> {
  const path = join(directory, `${order.id}.json`)

  try {
    const previous = await readFile(path, 'utf8')
    const digest = createHash('sha256').update(previous).digest('hex')
    return `${path}#${digest.slice(0, 12)}`
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw new Error(`Cannot read ${path}: ${(error as Error).message}`, { cause: error })
    }
    return path
  }
}

export function describeOrder(order: Order): string {
  return `Order ${order.id}: ${formatTotal(order.total)}`
}
