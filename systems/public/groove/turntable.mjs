import { createPressing } from './pressing.mjs'
import { records } from './catalog.mjs'

const clip = x => Math.max(0, Math.min(1,x))
const ease = x => clip(x)**2 * (3 - 2*clip(x))
const lerp = (a,b,k) => a + (b-a)*k
const tau = Math.PI*2

export function turntable(en, cue) {
  const get = selector => document.querySelector(selector)
  const canvas = get('[data-art]')
  const button = get('[data-motion]')
  const arm = get('.arm'), player = get('.player'), vinyl = get('.vinyl')
  const stage = get('.stage')
  const sleeve = get('.sleeve'), label = get('.vinyl .label'), pin = get('.pin')
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  let paused = media.matches, visible = true, away = false
  let frame = 0, last = 0, size = 524, renderer, pending = false, fallback = false
  let album = 0, requested = 0, angle = 0, load = paused ? 1 : 0, flip = 0
  let phase = paused ? 'rest' : 'load', travel = paused ? 1 : 0, lift = 1
  let playing = false, opening = !paused, settled = false

  function install(i) {
    album = i
    sleeve.firstElementChild.src = './' + records[i].id + '.svg'
    label.src = './' + records[i].id + '-label.svg'
    angle = 0
  }
  // The jacket and the loose LP clear both the left edge of the deck and
  // each other before the jacket passes behind the plinth.
  function place() {
    const out = ease(load*2), home = ease(load*2-1)
    const slide = 235*(1-home)
    // Fit the swept bounds of the sleeve (its far left corner reaches -190)
    // and the moving aluminium case into the poster, clear of the headline.
    const extent = 14 + 180*out*(1-home)
    const zoom = 958 / (992 + slide + extent)
    stage.style.transform = 'translateX('+((32+extent*zoom)/10)+'%) scale('+zoom+')'
    const fold = Math.abs(Math.cos(Math.PI*flip))
    const jacketX = lerp(lerp(315,116,out),309,home)
    const discX = lerp(lerp(449,710,out),540,home)
    const discY = lerp(346,365,home)
    const dx = 370 + (discX-370)*fold - (540+slide)
    const dy = discY-365
    const theta = Math.PI/36, c = Math.cos(theta), s = Math.sin(theta)
    const x = (dx*c + dy*s)/5.24, y = (dy*c - dx*s)/5.24
    player.style.transform = 'translateX('+slide/10+'%) rotate(5deg)'
    vinyl.style.transform = 'translate('+x+'%,'+y+'%) rotate(-5deg) scaleX('+fold+') rotate(5deg)'
    vinyl.style.boxShadow = '0 '+(2+9*(1-home))+'px '+(4+10*(1-home))+'px #0009'
    sleeve.style.transform = 'translateX('+((370+(jacketX-370)*fold-309)/5.56)+'%) scaleX('+fold+') rotate('+(-10+out*4-home*4)+'deg)'
    sleeve.style.zIndex = load < .5 ? '2' : '-1'
    pin.style.zIndex = load >= .99 ? '3' : '1'
    settled = load === 1
  }
  function positionArm() {
    arm.style.transform = 'rotate('+ease(travel)*(25-lift*3.3)+'deg) rotateX('+(lift*8)+'deg)'
    arm.style.filter = 'drop-shadow('+(2+lift*4)+'px '+(3+lift*8)+'px '+(1+lift*2)+'px #0009)'
  }
  function draw() {
    if (!settled || load < 1) place()
    if (renderer) {
      try {
        renderer.draw(angle,size)
        canvas.hidden = false
      } catch { lost() }
    }
    label.style.transform = 'rotate('+angle+'rad)'
  }
  function advance(dt) {
    const changing = album !== requested
    if (phase === 'flip') {
      const prev = flip
      flip += dt/.48
      if (prev < .5 && flip >= .5) install(requested)
      if (flip >= 1) {
        flip = 0
        phase = 'load'
      }
    } else if (changing && !travel && lift === 1) {
      phase = 'return'
      load = Math.max(0,load-dt/1.03)
      if (!load) phase = 'flip'
    } else if (load < 1) {
      phase = 'load'
      load = Math.min(1,load+dt/1.37)
      if (load === 1) phase = 'rest'
    } else {
      // A silent initial cue touches the run-in, then lifts clear. Subsequent
      // starts lower the stylus and gate the sound at the point of contact.
      const swing = changing
      const before = travel + lift
      if (swing && lift === 1) travel = Math.max(0,travel - dt/.58)
      else if (!swing && travel < 1) travel = Math.min(1,travel+dt/.65)
      else if (swing || (!opening && !playing)) lift = Math.min(1,lift+dt/.28)
      else {
        lift = Math.max(0,lift-dt/.32)
        if (!lift) {
          opening = false
          if (playing && !changing) cue()
        }
      }

      if (before !== travel+lift) positionArm()
    }
    if (load === 1) angle = (angle + dt*tau/1.8) % tau
  }
  function tick(now) {
    frame = 0
    if (!running()) return
    const dt = last ? Math.min(.052,(now-last)/1000) : 0
    last = now
    advance(dt)
    draw()
    frame = requestAnimationFrame(tick)
  }
  function running() { return !paused && visible && !document.hidden && !away }
  function lost() {
    renderer?.dispose()
    renderer = null
    fallback = true
    canvas.hidden = true
    status()
  }
  function status() {
    canvas.dataset.status = paused ? 'paused' : (!visible || document.hidden || away) ? 'idle'
      : fallback ? 'fallback' : renderer ? 'active' : 'loading'
    button.querySelector('[data-pause]').hidden = paused
    button.querySelector('[data-play]').hidden = !paused
    button.ariaLabel = paused ? (en ? 'Play motion' : '播放動畫') : (en ? 'Pause motion' : '暫停動畫')
  }
  function update() {
    if (running()) {
      if (!pending && !renderer && !fallback) {
        pending = true
        createPressing(canvas,lost).then(gpu => {
          if (away) gpu.dispose()
          else renderer = gpu
        }).catch(lost).finally(() => {
          pending = false
          if (!away) status()
        })
      }
      if (!frame) frame = requestAnimationFrame(tick)
    } else {
      cancelAnimationFrame(frame)
      frame = last = 0
      if (!visible && playing && !document.hidden) cue()
    }
    status()
  }
  button.onclick = () => { paused = !paused; update(); if (paused && playing) cue() }
  media.addEventListener('change',e => { if (e.matches) { paused = true; update() } })
  document.addEventListener('visibilitychange',update)
  window.addEventListener('pagehide',e => {
    away = true
    update()
    if (!e.persisted) renderer?.dispose()
  })
  window.addEventListener('pageshow',() => { away = false; update() })
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    update()
  }).observe(get('.art'))
  new ResizeObserver(([entry]) => {
    size = Math.max(2,Math.round(entry.contentRect.width * Math.min(1.5,window.devicePixelRatio)))
  }).observe(vinyl)
  canvas.hidden = true
  positionArm()
  place()
  update()
  return {
    select(i) {
      requested = i
      opening = false

      if (!running()) {
        install(i)
        phase = 'rest'
        travel = flip = 0
        lift = load = 1
        positionArm()
        place()
        label.style.transform = ''
      }
    },
    sound(on) {
      playing = on
      opening = false

      if (on && (!running() || (album === requested && !lift))) cue()
      if (paused && load === 1) {
        lift = on ? 0 : 1
        travel = on ? 1 : 0
        positionArm()
      }
    }
  }
}
