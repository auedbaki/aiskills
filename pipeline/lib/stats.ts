// Wilson score interval for a pass rate, and Newcombe's method for the difference of two rates.
const Z = 1.96

export function wilson(pass: number, n: number): [number, number] {
  if (n === 0) return [0, 1]
  const p = pass / n
  const d = 1 + (Z * Z) / n
  const c = p + (Z * Z) / (2 * n)
  const m = Z * Math.sqrt((p * (1 - p)) / n + (Z * Z) / (4 * n * n))
  return [(c - m) / d, (c + m) / d]
}

/** Lift of A over B with a 95% interval. Significant when the interval excludes zero. */
export function lift(passA: number, nA: number, passB: number, nB: number) {
  const pA = nA ? passA / nA : 0
  const pB = nB ? passB / nB : 0
  const [lA, uA] = wilson(passA, nA)
  const [lB, uB] = wilson(passB, nB)
  const d = pA - pB
  const low = d - Math.sqrt((pA - lA) ** 2 + (uB - pB) ** 2)
  const high = d + Math.sqrt((uA - pA) ** 2 + (pB - lB) ** 2)
  return { lift: d, low, high, significant: low > 0 || high < 0 }
}
