// Hand-written SVG charts (no chart library): bar chart with one or two series, line chart,
// and horizontal breakdown bars. All take real records; they render nothing for no data.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { fmtNum } from '../lib/num'

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(320)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, Math.floor(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function niceMax(v: number): number {
  if (v <= 0) return 1
  const mag = 10 ** Math.floor(Math.log10(v))
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * mag >= v) return m * mag
  return 10 * mag
}

function fmtAxis(v: number, money?: (n: number) => string) {
  if (money) return money(v)
  if (Math.abs(v) >= 1e6) return `${fmtNum(v / 1e6, 1)}M`
  if (Math.abs(v) >= 1e4) return `${fmtNum(v / 1e3, 0)}k`
  return fmtNum(v, 1)
}

export interface BarDatum {
  key: string
  label: string
  /** Long label for the tooltip. */
  title?: string
  a: number
  b?: number
}

export function BarChart({
  data, height = 180, aLabel, bLabel, format, axisFormat, ariaLabel, signed,
}: {
  data: BarDatum[]
  height?: number
  aLabel: string
  bLabel?: string
  format?: (n: number) => string
  axisFormat?: (n: number) => string
  ariaLabel: string
  /** Allow negative values (e.g. net cash flow). */
  signed?: boolean
}) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)
  const two = data.some((d) => d.b !== undefined)
  const pad = { l: 46, r: 8, t: 10, b: 24 }
  const H = height
  const vals = data.flatMap((d) => [d.a, d.b ?? 0])
  const max = niceMax(Math.max(0, ...vals))
  const min = signed ? -niceMax(Math.max(0, ...vals.map((v) => -v))) : 0
  const lo = signed && min < 0 ? min : 0
  const y = (v: number) => pad.t + (1 - (v - lo) / (max - lo || 1)) * (H - pad.t - pad.b)
  const slot = (W - pad.l - pad.r) / Math.max(1, data.length)
  const bw = Math.max(2, Math.min(28, (slot * 0.7) / (two ? 2 : 1)))
  const ticks = [lo, lo + (max - lo) / 2, max]
  if (lo < 0) ticks.splice(1, 1, 0)
  const labelEvery = Math.ceil(data.length / Math.max(1, Math.floor((W - pad.l) / 44)))
  const f = format ?? ((n: number) => fmtNum(n, 2))
  const a = active !== null && active < data.length ? active : null
  const total = data.reduce((s, d) => s + Math.abs(d.a) + Math.abs(d.b ?? 0), 0)
  if (!data.length) return null
  return (
    <div ref={ref} className="relative w-full select-none" style={{ height: H }}>
      <svg width={W} height={H} role="img" aria-label={ariaLabel} style={{ touchAction: 'pan-y' }} onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--chart-grid)" />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize={10.5} fill="var(--c-muted)">
              {fmtAxis(t, axisFormat)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const x0 = pad.l + i * slot + (slot - bw * (two ? 2 : 1)) / 2
          const bar = (v: number, x: number, fill: string) => {
            const top = y(Math.max(0, v))
            const h = Math.max(v !== 0 ? 1.5 : 0, Math.abs(y(v) - y(0)))
            return <rect x={x} y={v >= 0 ? top : y(0)} width={bw} height={h} rx={Math.min(4, bw / 3)} fill={fill} opacity={a === null || a === i ? 1 : 0.45} />
          }
          return (
            <g key={d.key} onPointerDown={() => setActive(i)} onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)}>
              <rect x={pad.l + i * slot} y={pad.t} width={slot} height={H - pad.t - pad.b} fill="transparent" />
              {bar(d.a, x0, d.a < 0 ? 'var(--c-danger)' : 'var(--chart-line)')}
              {two && bar(d.b ?? 0, x0 + bw, 'var(--chart-2)')}
              {i % labelEvery === 0 && (
                <text x={pad.l + i * slot + slot / 2} y={H - 7} textAnchor="middle" fontSize={10.5} fill="var(--c-muted)">
                  {d.label}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      {a !== null && (
        <div className="pointer-events-none absolute top-0 min-w-[130px] rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-lg" style={{ left: Math.min(Math.max(pad.l + a * slot + slot / 2 - 70, 0), W - 150) }}>
          <div className="font-semibold">{data[a].title ?? data[a].label}</div>
          <div>
            {aLabel}: {f(data[a].a)}
          </div>
          {two && (
            <div>
              {bLabel}: {f(data[a].b ?? 0)}
            </div>
          )}
        </div>
      )}
      {total === 0 && <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted">No records in this period</div>}
    </div>
  )
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  )
}

export interface LinePoint {
  key: string
  label: string
  v: number
}

export function LineChart({ points, height = 160, format, ariaLabel }: { points: LinePoint[]; height?: number; format?: (n: number) => string; ariaLabel: string }) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)
  if (!points.length) return null
  const pad = { l: 46, r: 12, t: 12, b: 24 }
  const H = height
  const vs = points.map((p) => p.v)
  let lo = Math.min(...vs)
  let hi = Math.max(...vs)
  if (lo === hi) {
    lo -= Math.abs(lo) * 0.1 || 1
    hi += Math.abs(hi) * 0.1 || 1
  }
  const x = (i: number) => (points.length === 1 ? (pad.l + W - pad.r) / 2 : pad.l + (i / (points.length - 1)) * (W - pad.l - pad.r))
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b)
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('')
  const f = format ?? ((n: number) => fmtNum(n, 2))
  const a = active !== null && active < points.length ? active : null
  const pick = (cx: number) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    let best = 0
    let bd = Infinity
    points.forEach((_, i) => {
      const dd = Math.abs(x(i) - (cx - r.left))
      if (dd < bd) {
        bd = dd
        best = i
      }
    })
    setActive(best)
  }
  return (
    <div ref={ref} className="relative w-full select-none" style={{ height: H }}>
      <svg width={W} height={H} role="img" aria-label={ariaLabel} style={{ touchAction: 'pan-y' }} onPointerDown={(e) => pick(e.clientX)} onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && pick(e.clientX)}>
        {[lo, (lo + hi) / 2, hi].map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--chart-grid)" />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize={10.5} fill="var(--c-muted)">
              {fmtAxis(t)}
            </text>
          </g>
        ))}
        <text x={pad.l} y={H - 6} fontSize={10.5} fill="var(--c-muted)">
          {points[0].label}
        </text>
        {points.length > 1 && (
          <text x={W - pad.r} y={H - 6} fontSize={10.5} textAnchor="end" fill="var(--c-muted)">
            {points[points.length - 1].label}
          </text>
        )}
        <path d={d} fill="none" stroke="var(--chart-line)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (points.length <= 60 || i === a ? <circle key={p.key} cx={x(i)} cy={y(p.v)} r={i === a ? 5 : 3.5} fill="var(--chart-line)" stroke="var(--c-surface)" strokeWidth={2} /> : null))}
      </svg>
      {a !== null && (
        <div className="pointer-events-none absolute top-0 w-[130px] rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-lg" style={{ left: Math.min(Math.max(x(a) - 65, 0), W - 130) }}>
          <div className="font-semibold">{f(points[a].v)}</div>
          <div className="text-muted">{points[a].label}</div>
        </div>
      )}
    </div>
  )
}

/** Horizontal share bars for a breakdown (species, categories…). */
export function Breakdown({ rows, format, empty }: { rows: { key: string; label: ReactNode; value: number }[]; format?: (n: number) => string; empty?: string }) {
  const total = rows.reduce((s, r) => s + r.value, 0)
  if (!rows.length || total <= 0) return <p className="py-2 text-sm text-muted">{empty ?? 'No records yet.'}</p>
  const max = Math.max(...rows.map((r) => r.value))
  const f = format ?? ((n: number) => fmtNum(n, 0))
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{r.label}</span>
            <span className="shrink-0 font-medium tabular-nums">
              {f(r.value)} <span className="text-xs font-normal text-muted">{fmtNum((r.value / total) * 100, 0)}%</span>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-2">
            <div className="bar-fill h-full rounded-full bg-accent" style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
