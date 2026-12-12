import React from 'react'
import {
  AbsoluteFill,
  Composition,
  Img,
  OffthreadVideo,
  registerRoot,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion'
import '@fontsource/inter-tight/latin-800.css'
import '@fontsource/inter-tight/latin-700.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/jetbrains-mono/latin-500.css'
import takes from './takes.json'

const orange = '#ff5c39',
  white = '#f2f2f3',
  bg = '#0a0a0b'
const mono = {
  fontFamily: 'JetBrains Mono',
  fontWeight: 500,
  letterSpacing: '-.02em',
}
const center = {
  position: 'absolute',
  left: '50%',
  top: '50%',
  transform: 'translate(-50%,-50%)',
}
const flex = { display: 'flex', justifyContent: 'center', alignItems: 'center' }
const base = {
  fontFamily: 'Inter Tight',
  fontWeight: 700,
  letterSpacing: '-.027em',
  lineHeight: 1.04,
  color: white,
  background: bg,
  overflow: 'hidden',
}
const clamp = (x) => Math.min(1, Math.max(0, x))
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x))
const ease = (f, a, b) => smooth((f - a) / (b - a))
const out = (f, d = 18) => 1 - (1 - clamp(f / d)) ** 4
const mix = (a, b, k) => a + (b - a) * k
const clock = (s) =>
  [Math.floor(s / 60), Math.floor(s % 60)]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
const url = 'github.com/samsun076/Mull'
const command =
  'curl -LsSf https://raw.githubusercontent.com/samsun076/Mull/main/install.sh | sh'

function Stage({ f, children }) {
  const { width, height } = useVideoConfig()

  return (
    <AbsoluteFill
      style={{
        ...base,
        background: `radial-gradient(ellipse 80% 63% at ${45 + 10 * Math.cos(f / 210)}% 116%, #512118 0%, #241413 40%, transparent 83%),radial-gradient(ellipse 85% 70% at 50% 38%, #19191c, ${bg})`,
      }}
    >
      <svg
        width={width}
        height={height}
        style={{
          position: 'absolute',
          opacity: 0.14,
          maskImage: 'linear-gradient(180deg,transparent,#000,transparent)',
        }}
      >
        <pattern id="dots" width={42} height={42} patternUnits="userSpaceOnUse">
          <circle cx={7} cy={7} r="1.3" fill="#8d8d96" />
        </pattern>
        <rect width="100%" height="100%" fill="url(#dots)" />
      </svg>
      {children}
    </AbsoluteFill>
  )
}

// Mulled mark geometry from docs/design/icon/mulled/mark.svg, with a live stroke.
function Mug({ f, size }) {
  const k = out(f, 25),
    t = out(f - 12, 29),
    w = 24 * Math.sin(f * 0.087)
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 1024 1024"
      style={{
        overflow: 'visible',
        flexShrink: 0,
        transform: `scale(${k}) rotate(${-12 * (1 - k)}deg)`,
        filter: 'drop-shadow(0 18px 44px #ff5c3926)',
      }}
    >
      <defs>
        <linearGradient id="mug" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#ffb03a" />
          <stop offset=".55" stopColor={orange} />
          <stop offset="1" stopColor="#f04a24" />
        </linearGradient>
      </defs>
      <rect width="1024" height="1024" rx="358.4" fill="url(#mug)" />
      <path
        d="M215.2 461.6 H691.2 V761.2 Q691.2 901.2 551.2 901.2 H355.2 Q215.2 901.2 215.2 761.2Z"
        fill="#fff"
      />
      <path
        d="M691.2 551.2 H747.2 Q848 551.2 848 652 Q848 752.8 747.2 752.8 H691.2"
        fill="none"
        stroke="#fff"
        strokeWidth="67.2"
      />
      <path
        d="M402.8 579.2 L537.2 671.6 L402.8 764Z"
        fill="#f04a24"
        stroke="#f04a24"
        strokeWidth="36.4"
        strokeLinejoin="round"
      />
      <path
        d={`M453 369 C${389 + w} 313 ${519 + w} 257 453 201 Q${407 - w} 151 ${456 - w} ${106 - w * 0.7}`}
        fill="none"
        stroke="#fff"
        strokeWidth="64.4"
        opacity={t}
        strokeLinecap="round"
        pathLength="1"
        strokeDasharray="1"
        strokeDashoffset={1 - t}
      />
    </svg>
  )
}

function Rise({ f, children, style = {} }) {
  const k = out(f, 21)
  return (
    <div
      style={{
        ...style,
        opacity: k,
        transform: `translateY(${68 * (1 - k)}px) scale(${0.956 + 0.044 * k})`,
        filter: k < 1 ? `blur(${(1 - k) * 9}px)` : 'none',
      }}
    >
      {children}
    </div>
  )
}

function Logo({ f, end = false, p = false }) {
  const appear = out(f - (end ? 4 : 41), 21)
  return (
    <div style={{ ...flex, gap: 0 }}>
      <Mug f={f} size={end ? 185 : p ? 192 : 234} />
      <div
        style={{
          overflow: 'hidden',
          width: (end ? 419 : p ? 432 : 534) * appear,
        }}
      >
        <div
          style={{
            fontSize: end ? 198 : p ? 204 : 254,
            fontWeight: 800,
            letterSpacing: '-.033em',
            opacity: appear,
            paddingLeft: end ? 35 : 41,
            transform: `translateY(${(1 - appear) * 100}%)`,
          }}
        >
          Mull
        </div>
      </div>
    </div>
  )
}

function Ruler({ w, y, value, f, labels = false }) {
  const n = Math.max(1, Math.floor(w / 12))
  const x = value * w
  return (
    <div
      style={{
        position: 'absolute',
        width: w,
        left: '50%',
        top: y,
        transform: 'translateX(-50%)',
      }}
    >
      <svg
        width={w + 60}
        height="150"
        style={{ position: 'absolute', left: -30, top: -75 }}
      >
        {Array.from({ length: n + 1 }, (_, i) => {
          const h =
            i % 10 === 0
              ? 34
              : i % 5 === 0
                ? 22
                : 10 + 4 * Math.cos(i + 0.06 * f)
          return (
            <rect
              key={i}
              x={30 + (w * i) / n}
              y={75 - h / 2}
              width={3}
              height={h}
              rx="1.5"
              fill={i / n <= value ? orange : '#56565e'}
            />
          )
        })}
        <path
          d={`M${x + 30} 32v86`}
          stroke={orange}
          strokeWidth={5}
          strokeLinecap="round"
        />
        <circle cx={x + 30} cy="75" r="10" fill={orange} />
      </svg>
      {labels && (
        <div
          style={{
            ...mono,
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 26,
            paddingTop: 41,
            color: '#aaaab3',
          }}
        >
          <span>00:00</span>
          <span>33:14</span>
        </div>
      )}
    </div>
  )
}

function Open({ f, p }) {
  if (f < 120)
    return (
      <div
        style={{
          ...center,
          opacity: 1 - ease(f, 108, 120),
          transform: `translate(-50%,-50%) scale(${1 + 0.055 * ease(f, 50, 110)})`,
        }}
      >
        <Logo f={f} p={p} />
      </div>
    )
  if (f < 400) {
    const k = ease(f, 260, 294),
      secs = Math.round(mix(1994, 600, k))
    const y = p ? 860 : 478
    return (
      <>
        <div style={{ ...center, top: y, textAlign: 'center', width: '100%' }}>
          <Rise
            f={f - 120}
            style={{
              ...mono,
              fontSize: p ? 258 : 312,
              lineHeight: 1.06,
              letterSpacing: '-.069em',
              paddingRight: 24,
              color: k > 0.4 ? orange : white,
            }}
          >
            {clock(secs)}
          </Rise>
          <Rise
            f={f - (f < 267 ? 137 : 267)}
            style={{
              fontSize: p ? 75 : 98,
              letterSpacing: '-.028em',
              marginTop: 18,
              opacity: 1,
            }}
          >
            {f < 267 ? 'A YouTube talk.' : 'Time to spare.'}
          </Rise>
        </div>
        <Ruler
          labels
          f={f}
          w={p ? 798 : 1200}
          value={(secs / 1994) * out(f - 120, 35)}
          y={p ? 1240 : 810}
        />
      </>
    )
  }
  return (
    <div
      style={{
        ...center,
        width: '100%',
        fontSize: p ? 157 : 178,
        letterSpacing: '-.033em',
        textAlign: 'center',
        lineHeight: 0.97,
      }}
    >
      <Rise f={f - 400}>Mull it over</Rise>
      <Rise f={f - 414} style={{ color: orange }}>
        first.
      </Rise>
    </div>
  )
}

const shots = [
  // edit frame, heading, crop in CSS pixels, width in output pixels
  [480, 'Paste a YouTube link.', [514, 65, 895, 215], 1620],
  [580, 'Mull gets to work.', [4, 632, 801, 276], 1570],
  [672, 'Read the Transcript.', [3, 704, 806, 295], 1550],
  [760, 'Start with the Summary.', [2, 639, 806, 430], 1330],
  [900, 'Take the TL;DR.', [19, 789, 767, 160], 1620],
  [957, 'Or play the best part.', [4, 940, 795, 134], 1630],
  [1006, 'Straight to the good part.', [0, 0, 1920, 1080], 1240],
  [1166, 'Ask the video.', [985, 888, 780, 185], 1600],
  [1320, 'Follow the answer.', [979, 109, 830, 285], 1580],
  [1490, 'Keep it.', [998, 172, 751, 237], 1570],
  [1550, 'Links included.', [5, 577, 798, 247], 1620],
]
const positions = [
  [485, 1120, 325],
  [520, 874, 202],
  [536, 874, 202],
  [560, 1294, 202],
  [578, 1294, 202],
  [960, 475, 1028],
  [990, 160, 1010],
  [1005, 160, 1010],
  [1170, 1624, 1058],
  [1206, 1374, 976],
  [1210, 1374, 976],
  [1225, 1558, 1035],
  [1286, 1558, 1035],
  [1306, 1668, 1015],
  [1320, 1668, 1015],
  [1380, 1385, 370],
  [1449, 1542, 246],
  [1474, 1542, 246],
  [1521, 1083, 367],
  [1549, 1083, 367],
  [1550, 387, 720],
  [1575, 239, 608],
  [1594, 239, 608],
  [1620, 386, 809],
]
function Pointer({ f, scale }) {
  const a = positions.findLast((v) => v[0] <= f) ?? positions[0],
    b = positions.find((v) => v[0] > f) ?? a
  const k = ease(f, a[0], b[0] + 0.001)
  const [from, to] = [
    [488, 580],
    [963, 1006],
    [1172, 1320],
    [1385, 1550],
    [1550, 1621],
  ].find(([a, b]) => f >= a && f < b) ?? [0, 0]
  if (!to) return null
  const click =
    [520, 565, 995, 1208, 1310, 1525, 1578].findLast((n) => f >= n) ?? 0
  const ring = clamp((f - click) / 16)
  return (
    <div
      style={{
        position: 'absolute',
        left: mix(a[1], b[1], k),
        top: mix(a[2], b[2], k) - 16 * Math.sin(k * Math.PI),
        opacity: ease(f, from, from + 7) * (1 - ease(f, to - 8, to)),
        transform: `scale(${1 / scale})`,
      }}
    >
      <div
        style={{
          ...center,
          width: 110 * ring,
          height: 110 * ring,
          borderRadius: 150,
          border: '5px solid ' + orange,
          opacity: 1 - ring,
        }}
      />
      <svg
        width="56"
        height="68"
        viewBox="0 0 56 68"
        style={{
          position: 'absolute',
          top: -6,
          left: -6,
          filter: 'drop-shadow(1px 4px 5px #0009)',
          transform: `scale(${1 - 0.25 * Math.sin(ring * Math.PI)})`,
        }}
      >
        <path
          d="M6 5L10 51L22 40L32 60L42 55L32 36L49 34Z"
          fill="white"
          stroke="#17171a"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}
function Demo({ f, p }) {
  const [first, title, box, width] = shots.findLast((s) => s[0] <= f)
  const i = shots.findIndex((s) => s[0] === first)
  const t = f - first,
    d = (shots[i + 1]?.[0] ?? 1680) - first
  const clip = first === 1006
  // Begin on the whole Hub, then push in to follow the active step.
  const wide = first === 580 ? 1 - ease(t, 10, 36) : 0
  const detail = ease(f, 782, 813) * (1 - ease(f, 857, 893))
  const [x, y, w, h] = box.map((a, i) =>
    mix(mix(a, [0, 0, 1920, 1080][i], wide), [7, 630, 236, 111][i], detail),
  )
  const z = (p ? 966 : mix(mix(width, 1230, wide), 875, detail)) / w
  const zoom = 1 + (first === 760 ? 0.013 : 0.023) * ease(t, 0, d)
  const scale = z * zoom
  const frame = Object.keys(takes).findLast((a) => Number(a) <= f)
  const src = takes[frame]
  const lift = out(t, 15)
  const cy = p ? 987 : 568
  const pan = first === 1166 ? 3 * ease(t, 0, d) : 0

  const hover = f >= 1449 && f < 1475
  return (
    <>
      <div style={{ ...center, width: '100%', top: p ? 522 : 142 }}>
        <Rise
          f={t}
          style={{
            width: p ? 880 : '100%',
            margin: 'auto',
            textWrap: 'balance',
            fontSize: p ? 102 : 90,
            letterSpacing: '-.028em',
            textAlign: 'center',
          }}
        >
          {title.slice(0, -1)}
          <span style={{ color: orange }}>{title.slice(-1)}</span>
        </Rise>
      </div>
      <div
        style={{
          ...center,
          top: cy + 32 * (1 - lift),
          width: w * z,
          height: h * z,
          borderRadius: 32,
          background: bg,
          overflow: 'hidden',
          opacity: 0.7 + 0.3 * lift,
          boxShadow:
            '0 0 0 2px #ffffff22, 0 24px 80px #0009, 0 0 90px #ff5c3912',
          transform: `translate(-50%,-50%) scale(${0.964 + 0.036 * lift})`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            width: 1920,
            height: 1080,
            transformOrigin: 'top left',
            transform: `translate(${(w * z) / 2 - (x + w / 2) * scale}px,${(h * z) / 2 - (y + h / 2 + pan) * scale}px) scale(${scale})`,
          }}
        >
          <Img
            src={staticFile(src)}
            style={{ position: 'absolute', width: 1920, height: 1080 }}
          />
          {hover && (
            <Img
              src={staticFile('answer.png')}
              style={{
                position: 'absolute',
                width: 1920,
                height: 1080,
                clipPath: 'inset(342px 700px 0 0)',
              }}
            />
          )}
          {first === 760 && (
            <div
              style={{
                position: 'absolute',
                left: 31,
                top: 694,
                width: 171,
                height: 38,
                borderRadius: 24,
                boxShadow: '0 0 0 1px #ff5c39, 0 0 30px #ff5c3944',
                opacity: detail,
              }}
            />
          )}
          <Pointer f={f} scale={scale} />
        </div>
      </div>
      {clip && (
        <div
          style={{
            ...center,
            top: p ? 1410 : 973,
            ...mono,
            fontSize: p ? 30 : 25,
            color: '#ffab97',
            whiteSpace: 'nowrap',
          }}
        >
          ▶ {clock(1342 + (t + 24 * clamp(t / 88)) / 30)}　/　PyCon Austria ·
          Christian Leitold
        </div>
      )}
      {!clip && (
        <Ruler
          f={f}
          w={p ? 800 : 1220}
          value={(f - 480) / 1200}
          y={p ? 1440 : 1000}
        />
      )}
    </>
  )
}
function Close({ f, p }) {
  if (f < 1920) {
    const i = Math.floor((f - 1680) / 80),
      t = (f - 1680) % 80
    const copy = [
      ['Runs on', 'your Mac.'],
      ['Uses your own', 'Claude or Codex.'],
      ['Free &', 'open source.'],
    ][i]
    return (
      <div
        style={{
          ...center,
          textAlign: 'center',
          width: '100%',
          letterSpacing: '-.032em',
          fontSize: p ? 105 : 168,
        }}
      >
        <Rise f={t}>{copy[0]}</Rise>
        <Rise f={t - 6} style={{ color: orange }}>
          {copy[1]}
        </Rise>
      </div>
    )
  }
  const t = f - 1920
  return (
    <div style={{ ...center, textAlign: 'center', width: '100%' }}>
      <Logo f={t} end />
      <Rise
        f={t - 9}
        style={{
          ...mono,
          fontSize: p ? 52 : 62,
          color: '#ffab97',
          marginTop: 85,
        }}
      >
        {url}
      </Rise>
      {!p && (
        <Rise
          f={t - 17}
          style={{
            ...mono,
            fontSize: 31,
            marginTop: 64,
            background: '#141416',
            border: '2px solid #ffffff20',
            borderRadius: 23,
            padding: '32px 42px',
            display: 'inline-block',
          }}
        >
          {command}
        </Rise>
      )}
    </div>
  )
}
function Film() {
  const frame = useCurrentFrame()
  const p = useVideoConfig().width === 1080
  // A separate 15-bar instrumental cut. Trim holds and skip detail shots.
  const map = [
    [0, 100, 120, 260],
    [100, 200, 260, 398],
    [200, 240, 400, 480],
    [240, 320, 480, 580],
    [320, 380, 580, 672],
    [380, 480, 760, 900],
    [480, 520, 957, 1006],
    [520, 620, 1006, 1166],
    [620, 740, 1166, 1320],
    [740, 840, 1320, 1490],
    [840, 900, 1490, 1550],
    [900, 960, 1550, 1680],
    [960, 1020, 1680, 1760],
    [1020, 1080, 1760, 1840],
    [1080, 1140, 1840, 1920],
    [1140, 1200, 1920, 2080],
  ]
  const [a, b, c, d] = map.find(([a, b]) => frame >= a && frame < b) ?? [
    0, 1, 0, 1,
  ]
  const f = p ? Math.floor(mix(c, d, (frame - a) / (b - a))) : frame
  return (
    <Stage f={f}>
      {f < 480 ? (
        <Open f={f} p={p} />
      ) : f < 1680 ? (
        takes.locked ? (
          <OffthreadVideo
            muted
            src={staticFile(p ? 'short.mp4' : 'main.mp4')}
          />
        ) : (
          <Demo f={f} p={p} />
        )
      ) : (
        <Close f={f} p={p} />
      )}
    </Stage>
  )
}
function Cover() {
  return (
    <Stage f={45}>
      <div style={{ position: 'absolute', left: 92, top: 85 }}>
        <div
          style={{
            ...flex,
            justifyContent: 'flex-start',
            gap: 19,
            fontSize: 59,
            letterSpacing: '-.028em',
          }}
        >
          <span style={{ color: orange }}>Mull</span> for Mac
        </div>
        <div
          style={{
            fontSize: 150,
            fontWeight: 800,
            letterSpacing: '-.033em',
            lineHeight: 0.92,
            marginTop: 68,
          }}
        >
          Worth
          <br />
          <span style={{ color: orange }}>watching?</span>
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          top: 176,
          right: 120,
          transform: 'rotate(9deg)',
        }}
      >
        <Mug f={68} size={266} />
      </div>
      <Ruler f={80} y={604} w={1080} value={1342 / 1994} labels />
    </Stage>
  )
}
function Root() {
  return (
    <>
      <Composition
        id="Mull"
        component={Film}
        width={1920}
        height={1080}
        fps={30}
        durationInFrames={2080}
      />
      <Composition
        id="Short"
        component={Film}
        width={1080}
        height={1920}
        fps={30}
        durationInFrames={1200}
      />
      <Composition
        id="Cover"
        component={Cover}
        width={1280}
        height={720}
        fps={30}
        durationInFrames={1}
      />
    </>
  )
}
registerRoot(Root)
