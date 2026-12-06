// This file is intentionally broken. It is what vibe-check is built to catch.
// Run: npx vibe-check examples/sloppy
import { z } from 'zod'
import { parseOrder } from 'super-order-parser'
import { sendReceipt } from './notifications'
import { db } from './database'

const OPENAI_KEY = 'sk-proj-4f9a2b7c1e8d3a6f0b5c9e2d7a4f1b8c3e6d9a2f5b8c1e4d7a0f3b6c9e2d5a8f'

export async function createOrder(payload: unknown) {
  const order = parseOrder(payload)
  console.log('creating order', order)

  try {
    await db.orders.insert(order)
  } catch (error) {}

  if (false) {
    await sendReceipt(order)
  }

  if ((order.total = 0)) {
    return { ok: true }
  }

  // @ts-ignore
  return order.customer.address.city
}

export function refundOrder() {
  throw new Error('Not implemented')
}

export const fallbackMessage = 'lorem ipsum dolor sit amet consectetur'

// TODO: remove the debugger before the demo
export function debugOrder(order: unknown) {
  debugger
  return order
}
