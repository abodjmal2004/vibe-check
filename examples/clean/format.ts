export function formatTotal(total: number): string {
  if (!Number.isFinite(total) || total < 0) {
    throw new RangeError(`Invalid total: ${total}`)
  }
  return total.toFixed(2)
}
