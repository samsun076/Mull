import React from 'react'
import { AbsoluteFill, Composition, Img, registerRoot, staticFile, useCurrentFrame } from 'remotion'
import '@fontsource/inter-tight/latin-800.css'
import '@fontsource/inter-tight/latin-700.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/jetbrains-mono/latin-500.css'
import { edits } from './edit'
import timing from './timing.json'
import rects from './positions.json'

const orange = '#ff5c39'
const mono = { fontFamily: 'JetBrains Mono', fontWeight: 500, letterSpacing: '-.025em' }
const abs = { position: 'absolute' }
const mid = { ...abs, top: '50%', left: '50%', transform: 'translate(-50%,-50%)' }
const row = { display: 'flex', alignItems: 'center' }
const clamp = (v) => Math.min(1, Math.max(0, v))
const fade = (t, a, b) => {
  const k = clamp((t - a) / (b - a))
  return k * k * (3 - 2 * k)
}
const ease = (t, a, b) => {
  const k = clamp((t - a) / (b - a))
  return k * k * k * (10 + k * (-15 + 6 * k))
}
const during = (t, a, b, d = 0.28) => fade(t, a, a + d) * (1 - fade(t, b - d, b))
const lerp = (a, b, k) => a + (b - a) * k
const area = (key) => (typeof key === 'string' ? rects[key] : key)
const box = ([left, top, width, height]) => ({ ...abs, left, top, width, height })
const clock = (secs) => new Date(Math.floor(secs) * 1000).toISOString().slice(secs >= 3600 ? 12 : 14, 19)
const Logo = ({ size }) => <Img style={{ width: size, height: size }} src={staticFile('mull.svg')} />

// A diagram of the whistle and its reflection, also the series progress indicator.
// Off the valley floor the second arrival moves towards the first.
function Wave({
  width,
  height,
  n = 90,
  at,
  ridge = false,
  needle = false,
  played = orange,
  future = '#686870',
}) {
  const peaks = ridge ? [0.39, 0.51] : [0.26, 0.69]
  const pulse = (x, c) =>
    Math.exp(-Math.pow((x - c) * 14, 2)) + 0.22 * Math.exp(-Math.pow((x - c - 0.07) * 8, 2))
  return (
    <svg width={width} height={height} style={{ overflow: 'visible', display: 'block' }}>
      {Array.from({ length: n }, (_, i) => {
        const x = (i + 0.5) / n
        const power = (pulse(x, peaks[0]) + 0.72 * pulse(x, peaks[1])) * 0.73
        const tremble = 0.72 + 0.22 * Math.cos(i * 1.6) + 0.06 * Math.sin(i * 3.234)
        const h = height * (0.08 + 0.045 * Math.sin(i * 0.59) ** 2 + power * tremble)
        return (
          <line
            key={i}
            x1={x * width}
            x2={x * width}
            y1={(height - h) / 2}
            y2={(height + h) / 2}
            strokeWidth={(width / n) * 0.57}
            strokeLinecap="round"
            stroke={x <= at ? played : future}
          />
        )
      })}
      {needle && (
        <g transform={`translate(${width * at} 0)`}>
          <line y1="0" y2={height} stroke="white" strokeWidth={width / 480} strokeLinecap="round" />
          <circle cy={height} r={width / 165} fill="white" />
        </g>
      )}
    </svg>
  )
}

function Opening({ t, title, question, num, ridge }) {
  const intro = ease(t, 0, 0.85)
  const words = ease(t, 0.18, 0.95)
  return (
    <AbsoluteFill style={{ overflow: 'hidden', background: '#09090d' }}>
      <Img
        src={staticFile('cover-0.webp')}
        style={{
          ...abs,
          width: 2000,
          right: -435,
          top: -22,
          transform: `scale(${1.03 + 0.033 * fade(t, 0, 5)})`,
          filter: ridge ? 'hue-rotate(-16deg)' : 'none',
        }}
      />
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(90deg,#0a0a0c 4%,#0a0a0cfb 18%,#0a0a0cd9 36%,#0a0a0c55 53%,transparent 72%),linear-gradient(0deg,#0a090e80,transparent 48%)',
        }}
      />
      <div style={{ ...abs, top: 247, left: 142, ...row, gap: 18, fontSize: 60, letterSpacing: '-.014em' }}>
        <Logo size={68} />
        Mull
        <span style={{ height: 39, width: 2, background: '#ffffff50', margin: '0 15px' }} />
        <span style={{ ...mono, fontSize: 29, color: '#f7bfac', letterSpacing: '.06em' }}>GUIDE {num}</span>
      </div>
      <div
        style={{
          ...abs,
          top: 362,
          left: 133,
          fontSize: ridge ? 187 : 210,
          fontWeight: 800,
          letterSpacing: '-.016em',
          lineHeight: 1,
          opacity: 0.32 + 0.68 * intro,
          transform: `translateY(${(1 - intro) * 35}px)`,
        }}
      >
        {title}
        <span style={{ color: orange }}>.</span>
      </div>
      <div
        style={{
          ...abs,
          top: 625,
          left: 145,
          fontSize: 58,
          fontWeight: 500,
          fontFamily: 'Inter',
          letterSpacing: '-.04em',
          lineHeight: 1.17,
          width: 740,
          textWrap: 'balance',
          color: '#e2dedd',
          opacity: words,
          transform: `translateY(${(1 - words) * 24}px)`,
        }}
      >
        {question}
      </div>
      <div style={{ ...abs, left: 1090, top: 698, opacity: fade(t, 0.2, 1.15) }}>
        <Wave
          width={680}
          height={148}
          needle
          ridge={ridge}
          n={100}
          at={0.01 + 0.97 * fade(t, 0.28, 4.8)}
          future="#fff9eeaa"
        />
      </div>
    </AbsoluteFill>
  )
}

function Header({ t, title, num, duration }) {
  return (
    <div style={{ ...abs, left: 104, right: 104, top: 42, ...row, gap: 16, fontSize: 36 }}>
      <Logo size={42} />
      Mull
      <span style={{ ...mono, fontSize: 25, color: '#a7a4ad', marginLeft: 7 }}>/</span>
      <span style={{ fontWeight: 700, fontSize: 32, color: '#d3d2d8' }}>{title}</span>
      <div style={{ marginLeft: 'auto', ...row, gap: 23 }}>
        <Wave width={214} height={40} n={51} at={(t - 5) / (duration - 5)} ridge={num === '03'} />
        <span style={{ ...mono, color: '#d3d2d8', fontSize: 24 }}>{clock(t)}</span>
      </div>
    </div>
  )
}

// The offline player swaps its play icon for the valley art on the real seek.
// This animated plate occupies only that media rectangle, on top of the recorded image.
function Recording({ t, playback }) {
  const cue = playback.find(([a, b]) => a <= t && t < b)
  if (!cue) return null
  const [start, , at] = cue
  const ridge = at === 6276
  const local = Math.min(t - start, 6.4)
  return (
    <div
      style={{
        ...box(rects.player),
        borderRadius: 10,
        overflow: 'hidden',
        opacity: fade(local, 0, 0.24),
        background: 'linear-gradient(0deg,#0b0814ee,transparent 66%)',
      }}
    >
      <div style={{ ...abs, left: 32, bottom: 58 }}>
        <Wave
          width={512}
          height={76}
          n={104}
          needle
          at={0.01 + 0.98 * ((local % 7) / 7)}
          ridge={ridge}
          future="#fffc"
        />
      </div>
      <div
        style={{
          ...abs,
          left: 33,
          right: 33,
          bottom: 19,
          ...row,
          justifyContent: 'space-between',
          ...mono,
          fontSize: 14.5,
        }}
      >
        <span style={{ letterSpacing: '.11em' }}>{ridge ? 'THE RIDGE' : 'VALLEY FLOOR'}</span>
        {clock(at + local)}
      </div>
    </div>
  )
}

// Promo pointer with a constant screen size through camera moves.
function Pointer({ t, z, pointers }) {
  const action = pointers.find(([a, , , b]) => a <= t && t < b)
  if (!action) return null
  const [start, land, click, end, key, dx, dy] = action
  const [left, top, width, height] = area(key)
  const k = fade(t, start, land)
  const p = click === null ? 1 : clamp((t - click) / 0.48)
  const x = left + width / 2 + dx + ((key === 'send' ? -158 : 124) * (1 - k)) / z
  const y = top + height / 2 + dy + (65 * (1 - k) - 24 * Math.sin(k * Math.PI)) / z
  return (
    <div
      style={{ ...abs, left: x, top: y, opacity: during(t, start, end, 0.17), transform: `scale(${1 / z})` }}
    >
      {p > 0 && p < 1 && (
        <div
          style={{
            ...mid,
            width: 105 * p + 15,
            height: 105 * p + 15,
            borderRadius: 100,
            border: '4px solid ' + orange,
            opacity: 1 - p,
          }}
        />
      )}
      <svg
        viewBox="0 0 56 68"
        width={46}
        height={56}
        style={{
          ...abs,
          left: -5,
          top: -4,
          filter: 'drop-shadow(1px 4px 4px #000a)',
          transformOrigin: 'top left',
          transform: `scale(${1 - 0.22 * Math.sin(p * Math.PI)})`,
        }}
      >
        <path
          d="M6 5L10 51L22 40L32 60L42 55L32 36L49 34Z"
          fill="white"
          stroke="#121216"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}

function Screen({ t, edit }) {
  const { frames, camera, pointers, lights, playback } = edit
  const [, name] = frames.findLast(([start]) => start <= t)
  const a = camera.findLast(([start]) => start <= t)
  const b = camera.find(([start]) => start > t) ?? a
  const k = a === b ? 0 : ease(t, a[0], b[0])
  const [x, y, w, h] = a.slice(1).map((v, i) => lerp(v, b[i + 1], k))
  const z = Math.min(1690 / w, 754 / h, 3.42)
  const key = Math.floor(rects.type * clamp((t - 18.8) / 2.68))
  return (
    <>
      <div
        style={{
          ...mid,
          top: 492,
          width: w * z,
          height: h * z,
          background: '#0a0a0b',
          overflow: 'hidden',
          borderRadius: 30,
          boxShadow: '0 0 0 2px #ffffff22, 0 30px 85px #000b, 0 0 130px #ff5c390a',
        }}
      >
        <div
          style={{
            ...abs,
            width: 1440,
            height: 1024,
            transformOrigin: 'top left',
            transform: `translate(${-x * z}px,${-y * z}px) scale(${z})`,
          }}
        >
          <Img style={{ ...abs, width: 1440, height: 1024 }} src={staticFile(name + '.png')} />
          {name === 'focus' && key > 0 && (
            <Img style={box(rects.input)} src={staticFile('key' + key + '.png')} />
          )}
          <Recording t={t} playback={playback} />
          {lights.map(([a, b, key, r], i) => {
            const opacity = during(t, a, b, 0.4)
            if (!opacity) return null
            const [x, y, w, h] = area(key)
            return (
              <div
                key={i}
                style={{
                  ...box([x - 3, y - 3, w + 6, h + 6]),
                  opacity,
                  borderRadius: r,
                  boxShadow: `0 0 0 ${2.4 / z}px #ff825f, 0 0 ${25 / z}px #ff5c394d`,
                }}
              />
            )
          })}
          <Pointer t={t} z={z} pointers={pointers} />
        </div>
      </div>
      {name === 'home' && t > 8.4 && (
        <div
          style={{
            ...mid,
            top: 779,
            ...row,
            gap: 14,
            opacity: during(t, 8.4, 10.6),
            transform: `translate(-50%,-50%) scale(${1 - 0.085 * Math.sin(Math.PI * fade(t, 10.22, 10.6))})`,
          }}
        >
          {['⌘', 'V'].map((key) => (
            <div
              key={key}
              style={{
                ...row,
                justifyContent: 'center',
                borderRadius: 19,
                width: 92,
                height: 82,
                fontFamily: 'Inter',
                fontWeight: 500,
                fontSize: 46,
                background: '#29272a',
                boxShadow: '0 4px #464248, inset 0 1px 2px #fff5',
              }}
            >
              {key}
            </div>
          ))}
        </div>
      )}
    </>
  )
}

function Guide({ slug }) {
  const t = useCurrentFrame() / 30
  const { captions, duration } = timing[slug]
  const split = captions[0][1].indexOf('. ')
  const title = captions[0][1].slice(0, split)
  const question = captions[0][1].slice(split + 2)
  const ridge = slug === 'talk-to-it'
  const num = ridge ? '03' : '02'
  const [start, caption] = captions.findLast(([a]) => a <= t)
  const end = captions.find(([a]) => a > t)?.[0] ?? duration
  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#0a0a0b',
        color: '#f2f2f3',
        fontFamily: 'Inter Tight',
        fontWeight: 700,
        letterSpacing: '-.027em',
        lineHeight: 1.06,
      }}
    >
      {t < 5.32 && <Opening {...{ t, title, question, ridge, num }} />}
      {t >= 5 && (
        <AbsoluteFill
          style={{
            background:
              'radial-gradient(ellipse 78% 67% at 54% 125%,#512118 0%,#241413 45%,transparent 85%),radial-gradient(ellipse 84% 80% at 50% 34%,#222125,#0a0a0b)',
            opacity: fade(t, 5, 5.32) * (1 - fade(t, duration - 0.47, duration)),
          }}
        >
          <AbsoluteFill
            style={{
              background: 'radial-gradient(#ffffff17 1.25px, transparent 1.5px) 0 0/42px 42px',
              maskImage: 'linear-gradient(transparent,black 30%,black 70%,transparent)',
            }}
          />
          <Header {...{ t, title, num, duration }} />
          <Screen t={t} edit={edits[slug]} />
          <div
            style={{
              ...abs,
              top: 934,
              left: 0,
              right: 0,
              fontSize: 53,
              opacity: during(t, start, end, 0.18),
              textAlign: 'center',
              transform: `translateY(${10 * (1 - fade(t, start, start + 0.24))}px)`,
            }}
          >
            {caption.split('**').map((words, i) => (
              <span key={i} style={{ color: i % 2 ? '#ff805e' : '#f5f4f3' }}>
                {words}
              </span>
            ))}
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  )
}

function Root() {
  return Object.entries(timing).map(([slug, film]) => (
    <Composition
      key={slug}
      id={slug}
      width={1920}
      height={1080}
      fps={30}
      durationInFrames={film.duration * 30}
      component={Guide}
      defaultProps={{ slug }}
    />
  ))
}
registerRoot(Root)
