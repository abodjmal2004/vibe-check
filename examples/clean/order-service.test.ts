import { describe, expect, it } from 'vitest'
import { describeOrder, parseOrder } from './order-service'

describe('parseOrder', () => {
  it('accepts a valid order', () => {
    expect(parseOrder({ id: 'A-1', total: 12.5 })).toEqual({ id: 'A-1', total: 12.5, notify: false })
  })

  it('rejects a negative total', () => {
    expect(() => parseOrder({ id: 'A-1', total: -1 })).toThrow('positive number')
  })
})

describe('describeOrder', () => {
  it('formats the total with two decimals', () => {
    expect(describeOrder({ id: 'A-1', total: 12.5, notify: false })).toBe('Order A-1: 12.50')
  })
})
