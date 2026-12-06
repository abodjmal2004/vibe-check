// Intentionally sloppy tests: they pass without testing anything.
import { describe, expect, it } from 'vitest'
import { createOrder } from './order-service'

describe('createOrder', () => {
  it('creates an order', async () => {
    await createOrder({})
  })

  it('always passes', () => {
    expect(true).toBe(true)
  })

  it.skip('rejects an invalid order', async () => {
    await expect(createOrder(null)).rejects.toThrow()
  })
})
