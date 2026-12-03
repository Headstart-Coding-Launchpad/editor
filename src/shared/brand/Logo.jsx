// The Head Start Coding - LaunchPad logo (option F, Ryan 3 Dec 2026), from the design files
// unaltered: the company mark (its lettering is a picture), a divider, the rocket, the LaunchPad
// word. `tone` is the background: "purple" or "light". `compact` keeps only the company disc, the
// divider and the rocket (purple only); "auto" is compact below 1180px wide; "rocket" is the
// rocket alone, square (the student bar on a tablet or phone).
import companyOnPurple from '../../assets/brand/hsc-company-on-purple.png'
import lettering from '../../assets/brand/hsc-lettering.png'
import art from '../../assets/brand/logo-paths.json'
import { useIsMobile } from '../useIsMobile'

export const LOGO_NAME = 'Head Start Coding - LaunchPad'
export const COMPACT_LOGO_BELOW = 1181
export const logoWidth = (height, compact) => Math.round((height * (compact ? 867 : 3377)) / 453)

const AMBER = '#fba504'
// Per tone: the LaunchPad word, "Pad", rocket body, rocket window, divider, its opacity.
const TONES = {
  purple: ['#ffffff', '#ffd166', '#ffffff', '#6222cc', '#ffffff', 0.5],
  light: ['#2a1758', '#6222cc', '#6222cc', '#ffffff', '#c9bce8', 1],
}

export default function Logo({ tone = 'purple', height = 30, compact = false, className = '' }) {
  const narrow = useIsMobile(COMPACT_LOGO_BELOW)
  const rocket = tone === 'purple' && compact === 'rocket'
  const small = rocket || (tone === 'purple' && (compact === 'auto' ? narrow : compact))
  const [word, pad, body, pane, line, lineOpacity] = TONES[tone]
  return (
    <svg
      className={`hsc-logo ${className}`}
      role="img"
      aria-label={LOGO_NAME}
      data-logo={rocket ? 'rocket' : small ? 'compact' : 'full'}
      viewBox={rocket ? '2095 111 230 230' : `0 0 ${small ? 867 : 3377} 453`}
      width={rocket ? height : logoWidth(height, small)}
      height={height}
    >
      {tone === 'light' ? (
        <>
          <svg width="453" height="453" viewBox="73.63 73.63 932.74 932.74">
            <path fill="#6222cc" d={art.disc} />
          </svg>
          <image href={lettering} x="513" y="148" width="1382" height="160" />
        </>
      ) : (
        <svg width={small ? 453 : 1896} height="453">
          <image href={companyOnPurple} width="1896" height="453" />
        </svg>
      )}
      <g transform={small && !rocket ? 'translate(-1458 0)' : undefined}>
        <rect x="1998" y="86" width="9" height="281" rx="4.5" fill={line} opacity={lineOpacity} />
        <svg x="2095" y="111" width="230" height="230" viewBox="7 11 46 46">
          <g transform="translate(32 32) rotate(45) translate(-32 -33)">
            <path fill={AMBER} stroke={AMBER} strokeWidth="3" strokeLinejoin="round" d={art.fins} />
            <path fill={body} d={art.body} />
            <circle cx="32" cy="25" r="6.5" fill={pane} />
            <path fill={AMBER} d={art.flame} />
          </g>
        </svg>
      </g>
      {!small && <path fill={word} d={art.launch} />}
      {!small && <path fill={pad} d={art.pad} />}
    </svg>
  )
}

// The logo, a divider, then the area's name ("Admin", "Lesson Builder"), on a purple bar.
export function LogoWithArea({ area, ...logo }) {
  return (
    <span className="hsc-logo-row">
      <Logo {...logo} />
      <span className="hsc-logo-row__area">{area}</span>
    </span>
  )
}
