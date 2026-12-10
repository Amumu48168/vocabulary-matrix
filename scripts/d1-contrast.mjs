/**
 * D1 颜色对比度证据（WCAG 2.x 相对亮度公式）。
 *
 * 用法：node scripts/d1-contrast.mjs
 * 仅计算，不修改项目，不连接浏览器。
 */

function rgb(hex) {
  const value = hex.replace('#', '')
  return [0, 2, 4].map((start) => parseInt(value.slice(start, start + 2), 16))
}

function luminance(hex) {
  const channels = rgb(hex).map((channel) => {
    const c = channel / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}

function ratio(fg, bg) {
  const l1 = luminance(fg)
  const l2 = luminance(bg)
  const hi = Math.max(l1, l2)
  const lo = Math.min(l1, l2)
  return (hi + 0.05) / (lo + 0.05)
}

const pairs = [
  ['light / primary text', '#0F172A', '#FFFFFF', 'text', 4.5],
  ['light / muted text', '#475569', '#FFFFFF', 'text', 4.5],
  ['light / auxiliary text', '#64748B', '#FFFFFF', 'text', 4.5],
  ['light / accent text on soft', '#2563EB', '#EFF6FF', 'text', 4.5],
  ['light / danger text', '#B91C1C', '#FFFFFF', 'text', 4.5],
  ['dark / primary text', '#F1F5F9', '#111C2F', 'text', 4.5],
  ['dark / muted text', '#A8B4C5', '#111C2F', 'text', 4.5],
  ['dark / auxiliary text', '#94A3B8', '#111C2F', 'text', 4.5],
  ['dark / accent text', '#93B4FF', '#172554', 'text', 4.5],
  ['light / proficiency 0 mark', '#64748B', '#FFFFFF', 'graphic', 3],
  ['light / proficiency 1 mark', '#B45309', '#FFFFFF', 'graphic', 3],
  ['light / proficiency 2 mark', '#1D4ED8', '#FFFFFF', 'graphic', 3],
  ['light / proficiency 3 mark', '#0F766E', '#FFFFFF', 'graphic', 3],
  ['light / proficiency 4 mark', '#15803D', '#FFFFFF', 'graphic', 3],
  ['dark / proficiency 0 mark', '#CBD5E1', '#111C2F', 'graphic', 3],
  ['dark / proficiency 1 mark', '#FBBF24', '#111C2F', 'graphic', 3],
  ['dark / proficiency 2 mark', '#93C5FD', '#111C2F', 'graphic', 3],
  ['dark / proficiency 3 mark', '#5EEAD4', '#111C2F', 'graphic', 3],
  ['dark / proficiency 4 mark', '#86EFAC', '#111C2F', 'graphic', 3],
]

console.log('D1 contrast evidence (WCAG 2.x)\n')
console.log('pair'.padEnd(36), 'fg'.padEnd(9), 'bg'.padEnd(9), 'ratio'.padEnd(7), 'min', 'result')
console.log('-'.repeat(84))

let failed = 0
for (const [name, fg, bg, type, minimum] of pairs) {
  const value = ratio(fg, bg)
  const pass = value >= minimum
  if (!pass) failed += 1
  console.log(
    name.padEnd(36),
    fg.padEnd(9),
    bg.padEnd(9),
    value.toFixed(2).padEnd(7),
    String(minimum).padEnd(3),
    pass ? 'PASS' : 'FAIL',
  )
}

console.log(`\n${pairs.length} checks; ${pairs.length - failed} passed; ${failed} failed`)
console.log('Note: this is static token evidence, not a full rendered-page accessibility audit.')
process.exit(failed ? 1 : 0)
