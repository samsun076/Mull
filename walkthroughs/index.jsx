import React from 'react'
import { AbsoluteFill, Composition, Img, registerRoot, staticFile, useCurrentFrame } from 'remotion'
import '@fontsource/inter-tight/latin-800.css'
import '@fontsource/inter-tight/latin-700.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/jetbrains-mono/latin-500.css'
import { edits } from './edit'
import timing from './timing.json'
import waves from './waves.json'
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

// Amplitude from the same NASA speech cuts heard in the films.
function Wave({
  width,
  height,
  n = 90,
  at,
  clip = waves.suits,
  needle = false,
  played = orange,
  future = '#686870',
}) {
  return (
    <svg width={width} height={height} style={{ overflow: 'visible', display: 'block' }}>
      {Array.from({ length: n }, (_, i) => {
        const x = (i + 0.5) / n
        const power = clip.peaks[Math.floor(x * clip.peaks.length)]
        const h = height * (0.064 + 0.9 * power)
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

function Opening({ t, question, num }) {
  const intro = ease(t, 0, 0.85)
  const words = ease(t, 0.18, 0.95)
  return (
    <AbsoluteFill style={{ overflow: 'hidden', background: '#09090d' }}>
      <Img
        src={staticFile('episode.jpg')}
        style={{
          ...abs,
          width: 1660,
          right: -126,
          top: -57,
          transform: `scale(${1.03 + 0.033 * fade(t, 0, 5)})`,
          objectFit: 'cover',
        }}
      />
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(90deg,#0a0a0c 22%,#0a0a0cf8 31%,#0a0a0ccb 44%,#0a0a0c30 67%,transparent 87%),linear-gradient(0deg,#08080bf5 1%,#08080bb3 32%,transparent 62%)',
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
          fontSize: 190,
          fontWeight: 800,
          letterSpacing: '-.016em',
          lineHeight: 1,
          opacity: 0.32 + 0.68 * intro,
          transform: `translateY(${(1 - intro) * 35}px)`,
        }}
      >
        Worth it<span style={{ color: orange }}>?</span>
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
          clip={waves.suits}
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
        <Wave
          width={214}
          height={40}
          n={51}
          at={num === '03' ? t / (duration - 4) : (t - 5) / (duration - 9)}
          clip={num === '03' ? waves.size : waves.suits}
        />
        <span style={{ ...mono, color: '#d3d2d8', fontSize: 24 }}>{clock(t)}</span>
      </div>
    </div>
  )
}

// The local player receives Mull's seeks. Only this media rectangle is added in the edit.
function Recording({ t, playback }) {
  const cue = playback.find(([a, b]) => a <= t && t < b)
  if (!cue) return null
  const [start, , key] = cue
  const clip = waves[key]
  const progress = clamp((t - clip.at) / clip.duration)
  const at = key === 'suits' ? lerp(rects.bestAt, clip.source, ease(t, 57.8, 58.94)) : clip.source
  return (
    <div
      style={{
        ...box(rects.player),
        borderRadius: 10,
        overflow: 'hidden',
        opacity: fade(t - start, 0, 0.24),
        background: 'linear-gradient(0deg,#06050aff 0%,#06050ac9 30%,transparent 68%)',
      }}
    >
      <div style={{ ...abs, left: 32, bottom: 58 }}>
        <Wave width={512} height={76} n={104} needle at={progress} clip={clip} future="#fffc" />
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
        <span style={{ letterSpacing: '.11em' }}>JESSICA VOS</span>
        {clock(at + progress * clip.duration)}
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
  // Start mid-keystroke. Leave a beat to read the full question before Send.
  const key = Math.min(rects.type, 3 + Math.floor((rects.type - 3) * clamp(t / 2.18)))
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
          {name === 'line' && (
            <div
              style={{
                ...abs,
                left: 0,
                top: rects.line[1] + 74.5,
                width: 604,
                height: 55,
                background: 'linear-gradient(transparent,#0a0a0b)',
              }}
            />
          )}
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

function Credits({ t, duration }) {
  const a = fade(t, duration - 4, duration - 3.61)
  return (
    <AbsoluteFill
      style={{
        background: 'radial-gradient(ellipse at 50% 110%, #321b15, #0a0a0c 72%)',
        justifyContent: 'center',
        alignItems: 'center',
        opacity: a * (1 - fade(t, duration - 0.34, duration)),
      }}
    >
      <div
        style={{
          ...mono,
          display: 'flex',
          alignItems: 'center',
          gap: 24,
          color: '#ff9876',
          fontSize: 31,
          letterSpacing: '.085em',
        }}
      >
        <Wave width={140} height={36} n={35} at={1} /> EPISODE 28
      </div>
      <div style={{ fontSize: 100, marginTop: 42, letterSpacing: '-.035em' }}>3 Weeks in a Capsule</div>
      <div style={{ fontSize: 50, marginTop: 24, color: '#ede4df' }}>Houston We Have a Podcast</div>
      <div style={{ fontSize: 37, marginTop: 66, fontFamily: 'Inter', fontWeight: 500, color: '#c6c2c4' }}>
        Audio and photo by NASA. Not endorsed by NASA.
      </div>
      <div style={{ fontSize: 37, marginTop: 23, fontFamily: 'Inter', fontWeight: 500, color: '#c6c2c4' }}>
        Voice: elevenlabs.io · Non-commercial use only
      </div>
    </AbsoluteFill>
  )
}

function Guide({ slug }) {
  const t = useCurrentFrame() / 30
  const { captions, duration } = timing[slug]
  const talk = slug === 'talk-to-it'
  const title = talk ? 'Talk to it' : 'Worth it?'
  const question = captions[0][1].slice(title.length + 1)
  const num = talk ? '03' : '02'
  const [start, caption, source] = captions.findLast(([a]) => a <= t)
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
      {!talk && t < 5.32 && <Opening {...{ t, question, num }} />}
      {(talk || t >= 5) && t < duration - 4 && (
        <AbsoluteFill
          style={{
            background:
              'radial-gradient(ellipse 78% 67% at 54% 125%,#512118 0%,#241413 45%,transparent 85%),radial-gradient(ellipse 84% 80% at 50% 34%,#222125,#0a0a0b)',
            opacity: (talk ? 1 : fade(t, 5, 5.32)) * (1 - fade(t, duration - 4.23, duration - 4)),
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
          {talk && t < 3.12 && (
            <div
              style={{
                ...mid,
                top: 169,
                ...row,
                gap: 18,
                fontSize: 36,
                whiteSpace: 'nowrap',
                color: '#f4f3f4',
                opacity: 1 - fade(t, 2.88, 3.12),
              }}
            >
              <Img
                src={staticFile('episode.jpg')}
                style={{ width: 78, height: 54, borderRadius: 10, objectFit: 'cover' }}
              />
              <span style={{ fontFamily: 'Inter', fontWeight: 500, fontSize: 29, color: '#c4c1c4' }}>
                Houston We Have a Podcast
              </span>
              <span style={{ color: orange }}>·</span>3 Weeks in a Capsule
            </div>
          )}
          <div
            style={{
              ...abs,
              top: 934,
              left: 0,
              right: 0,
              fontSize: caption.replaceAll('**', '').length > 50 ? 50 : 53,
              opacity: during(t, start, end, 0.18),
              textAlign: 'center',
              transform: `translateY(${10 * (1 - fade(t, start, start + 0.24))}px)`,
            }}
          >
            {source === 'NASA' && <span style={{ color: '#ff9876' }}>“</span>}
            {caption.split('**').map((words, i) => (
              <span key={i} style={{ color: i % 2 ? '#ff805e' : '#f5f4f3' }}>
                {words}
              </span>
            ))}
            {source === 'NASA' && <span style={{ color: '#ff9876' }}>”</span>}
          </div>
        </AbsoluteFill>
      )}
      {t >= duration - 4 && <Credits t={t} duration={duration} />}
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
