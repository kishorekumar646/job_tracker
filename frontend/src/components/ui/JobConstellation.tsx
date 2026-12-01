// Author: Kishore Kumar
// Animated background for the sign-in pages: gold orbits cross the page, job platforms and your profile signals
// travel along them and meet in the JobPilot engine at the centre.
import { useEffect, useRef } from 'react'

const W = 1600
const H = 900
const CX = W / 2
const CY = H / 2

// rx, ry, rotation (deg), seconds per pulse lap
const ORBITS = [
  { rx: 760, ry: 250, rot: -18, lap: 16 },
  { rx: 700, ry: 330, rot: 24, lap: 20 },
  { rx: 520, ry: 190, rot: 62, lap: 14 },
  { rx: 640, ry: 120, rot: -52, lap: 18 },
  { rx: 380, ry: 150, rot: 8, lap: 11 },
]

// orbit index, angle on that orbit (deg), label
const NODES: [number, number, string][] = [
  [0, 120, 'LinkedIn'], [0, 300, 'Naukri'], [2, 80, 'Indeed'], [3, 250, 'Glassdoor'], [1, 270, 'Foundit'],
  [1, 90, 'Instahyre'], [4, 70, 'Resume'], [4, 260, 'Skills'], [2, 260, 'Tracker'], [3, 110, 'Match'],
]

// a few drifting sparks, as fractions of the canvas
const SPARKS = [[.12, .22], [.2, .7], [.31, .12], [.44, .86], [.58, .1], [.66, .78], [.74, .3], [.86, .12], [.9, .62], [.05, .5], [.5, .3], [.95, .88]]

const rad = (d: number) => (d * Math.PI) / 180

function point(orbit: number, angle: number) {
  const { rx, ry, rot } = ORBITS[orbit]
  const t = rad(angle), p = rad(rot)
  return {
    x: CX + rx * Math.cos(t) * Math.cos(p) - ry * Math.sin(t) * Math.sin(p),
    y: CY + rx * Math.cos(t) * Math.sin(p) + ry * Math.sin(t) * Math.cos(p),
  }
}

const ellipse = (rx: number, ry: number) => `M${CX - rx},${CY} a${rx},${ry} 0 1,0 ${2 * rx},0 a${rx},${ry} 0 1,0 ${-2 * rx},0`

export function JobConstellation({ className = '' }: { className?: string }) {
  const svg = useRef<SVGSVGElement>(null)
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => {
      if (preference.matches) svg.current?.pauseAnimations()
      else svg.current?.unpauseAnimations()
    }
    sync()
    preference.addEventListener('change', sync)
    return () => preference.removeEventListener('change', sync)
  }, [])

  return (
    <svg ref={svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className={`pointer-events-none ${className}`} aria-hidden="true">
      <defs>
        <radialGradient id="jc-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgb(var(--brand-300))" stopOpacity="0.35" />
          <stop offset="70%" stopColor="rgb(var(--brand-500))" stopOpacity="0.12" />
          <stop offset="100%" stopColor="rgb(var(--brand-700))" stopOpacity="0" />
        </radialGradient>
        <filter id="jc-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5" /></filter>
      </defs>

      {SPARKS.map(([fx, fy], i) => (
        <circle key={i} cx={fx * W} cy={fy * H} r={i % 3 === 0 ? 2.6 : 1.8} fill="rgb(var(--brand-300))">
          <animate attributeName="opacity" values="0.1;0.75;0.1" dur={`${4 + (i % 4)}s`} begin={`${i * 0.6}s`} repeatCount="indefinite" />
          <animate attributeName="cy" values={`${fy * H};${fy * H - 14};${fy * H}`} dur={`${7 + (i % 5)}s`} begin={`${i * 0.4}s`} repeatCount="indefinite" />
        </circle>
      ))}

      {ORBITS.map((o, i) => (
        <g key={i} transform={`rotate(${o.rot} ${CX} ${CY})`}>
          <path d={ellipse(o.rx, o.ry)} fill="none" stroke="rgb(var(--brand-300) / 0.3)" strokeWidth="2.2" />
          {/* a short bright pulse that laps the orbit */}
          <path d={ellipse(o.rx, o.ry)} fill="none" stroke="rgb(var(--brand-200))" strokeWidth="3" strokeLinecap="round" pathLength="1000" strokeDasharray="34 966" filter="url(#jc-glow)" opacity="0.9">
            <animate attributeName="stroke-dashoffset" from="0" to="-1000" dur={`${o.lap}s`} begin={`${-i * 3}s`} repeatCount="indefinite" />
          </path>
          <path d={ellipse(o.rx, o.ry)} fill="none" stroke="rgb(var(--brand-100))" strokeWidth="2" strokeLinecap="round" pathLength="1000" strokeDasharray="14 986">
            <animate attributeName="stroke-dashoffset" from="0" to="-1000" dur={`${o.lap}s`} begin={`${-i * 3}s`} repeatCount="indefinite" />
          </path>
        </g>
      ))}

      {NODES.map(([orbit, angle, label], i) => {
        const { x, y } = point(orbit, angle)
        const w = label.length * 10.5 + 26
        return (
          <g key={label}>
            <circle cx={x} cy={y} r="13" fill="rgb(var(--brand-300) / 0.18)">
              <animate attributeName="r" values="11;17;11" dur="3.4s" begin={`${i * 0.5}s`} repeatCount="indefinite" />
              <animate attributeName="opacity" values="0.9;0.3;0.9" dur="3.4s" begin={`${i * 0.5}s`} repeatCount="indefinite" />
            </circle>
            <circle cx={x} cy={y} r="7" fill="none" stroke="rgb(var(--brand-300))" strokeWidth="1.6" />
            <circle cx={x} cy={y} r="3.4" fill="rgb(var(--brand-300))" />
            <rect x={x - w / 2} y={y - 46} width={w} height="28" rx="6" fill="rgb(8 12 16 / 0.72)" stroke="rgb(var(--brand-300) / 0.4)" />
            <text x={x} y={y - 27} textAnchor="middle" fontSize="15" fontWeight="700" letterSpacing="0.5" fill="rgb(var(--brand-200))" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">{label}</text>
          </g>
        )
      })}

      <g>
        <circle cx={CX} cy={CY} r="118" fill="url(#jc-core)" />
        <g style={{ transformOrigin: `${CX}px ${CY}px` }}>
          <circle cx={CX} cy={CY} r="74" fill="none" stroke="rgb(var(--brand-300) / 0.55)" strokeWidth="1.6" strokeDasharray="4 9">
            <animateTransform attributeName="transform" type="rotate" from={`0 ${CX} ${CY}`} to={`360 ${CX} ${CY}`} dur="30s" repeatCount="indefinite" />
          </circle>
        </g>
        <circle cx={CX} cy={CY} r="58" fill="rgb(8 12 16 / 0.8)" stroke="rgb(var(--brand-300))" strokeWidth="2.4">
          <animate attributeName="stroke-opacity" values="1;0.55;1" dur="3.6s" repeatCount="indefinite" />
        </circle>
        <text x={CX} y={CY - 2} textAnchor="middle" fontSize="19" fontWeight="800" letterSpacing="3" fill="rgb(var(--brand-200))" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">JOBPILOT</text>
        <text x={CX} y={CY + 22} textAnchor="middle" fontSize="11" fontWeight="600" letterSpacing="4" fill="rgb(var(--brand-300) / 0.85)" fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace">ENGINE</text>
      </g>
    </svg>
  )
}
