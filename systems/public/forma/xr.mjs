import { products } from './furniture.mjs'
import { createRenderer } from './xr-render.mjs'
import { controls } from './xr-ui.mjs'

export async function available() {
  try {
    return Boolean(globalThis.isSecureContext && globalThis.XRWebGLLayer &&
      globalThis.WebGL2RenderingContext && await navigator.xr?.isSessionSupported('immersive-ar'))
  } catch {
    return false
  }
}

// Use just the first visible plane. Do not aim through a wall to find a floor behind it.
// The native hit's +Y column is the surface normal. A horizontal plane may also be a
// table, so the shopper confirms the entire footprint on an empty area of the floor.
function locate(frame, source, space, eye, last) {
  const hit = frame.getHitTestResults(source)[0]?.getPose(space)
  if (!hit || hit.emulatedPosition || !(hit.transform.matrix[5] >= .99)) return null
  const { x,y,z } = hit.transform.position
  const dx = eye.x - x, dz = eye.z - z
  if (![x,y,z].every(Number.isFinite) || eye.y - y < .45 || Math.hypot(dx,dz) > 7) return null
  const yaw = Math.atan2(dx,dz)
  if (!last || Math.abs(last.y-y) > .05 || Math.hypot(last.x-x,last.z-z) > .16) {
    return { x,y,z,yaw,steady:1 }
  }
  return {
    x:last.x*.55+x*.45, y:last.y*.55+y*.45, z:last.z*.55+z*.45,
    yaw, steady:Math.min(3,last.steady+1)
  }
}

let active = false
// Call in the click handler. No permission requests, camera frames, or room data
// exist in this module before this explicit action.
export async function startXR({ sku, finish, lang, root, add }) {
  const product = products.find(p => p.id === sku)
  const material = product?.finishes.find(f => f.id === finish)
  if (!material || !root?.isConnected || root.hidden || active) throw Error('AR not ready')
  active = true
  const events = new AbortController()
  const { signal } = events
  const listen = (target, type, run) => target.addEventListener(type, run, { signal })
  let session, gl, renderer, overlay, source, observer, frameId
  let ended = false, stopped = false, failure, resolveStop
  const completion = new Promise(resolve => { resolveStop = resolve })
  function stop(error) {
    if (stopped) return
    stopped = true
    failure = error
    resolveStop()
  }
  const exit = () => stop()
  const dialog = root.closest('dialog')
  const closed = () => !root.isConnected || root.hidden || (dialog && !dialog.open)
  let target = null, placed = false, lost = false
  let saving = false, saved = false, saveFailed = false
  function update() {
    const state = lost && placed ? 'lost' : placed ? (saved ? 'saved' : saveFailed ? 'failed' : 'placed')
      : target?.steady === 3 ? 'ready' : 'scan'
    overlay.update(state,placed,saving,saved)
  }
  function place() {
    if (placed || lost || target?.steady !== 3) return
    placed = true
    update()
  }
  function move() {
    placed = false
    target = null
    update()
  }
  function turn(step) {
    if (placed) target.yaw += step * Math.PI / 12
  }
  async function save() {
    if (saved || saving || stopped || !placed) return
    saving = true
    saveFailed = false
    update()
    try {
      if (await add(sku,finish) === false) throw Error('Save declined')
      saved = true
    } catch {
      saveFailed = true
    } finally {
      saving = false
      if (!stopped) update()
    }
  }
  async function setup() {
    const canvas = document.createElement('canvas')
    gl = canvas.getContext('webgl2', { alpha:true, xrCompatible:true, antialias:true })
    if (!gl || !session.domOverlayState) throw Error('AR overlay unavailable')
    if (!gl.getContextAttributes()?.xrCompatible) await gl.makeXRCompatible()
    if (stopped) return
    listen(canvas,'webglcontextlost', () => stop(Error('AR context lost')))
    const layer = new XRWebGLLayer(session,gl,{ alpha:true, depth:true, antialias:true })
    session.updateRenderState({ baseLayer:layer, depthNear:.035, depthFar:18 })
    const [space,viewer] = await Promise.all([
      session.requestReferenceSpace('local'), session.requestReferenceSpace('viewer')
    ])
    if (stopped) return
    listen(space,'reset',move)
    const hits = await session.requestHitTestSource({ space:viewer, entityTypes:['plane'] })
    if (stopped) {
      hits.cancel()
      return
    }
    source = hits
    renderer = createRenderer(gl,product,finish)
    function draw(time,frame) {
      if (stopped) return
      try {
        if (closed() || session.visibilityState === 'hidden') return exit()
        const pose = session.visibilityState === 'visible' ? frame.getViewerPose(space) : null
        lost = !pose || pose.emulatedPosition
        if (!placed) target = lost ? null : locate(frame,source,space,pose.transform.position,target)
        update()
        renderer.draw(layer,lost ? null : pose,target,placed)
        frameId = session.requestAnimationFrame(draw)
      } catch (error) {
        stop(error)
      }
    }
    frameId = session.requestAnimationFrame(draw)
  }

  try {
    listen(root,'forma-xr-close',exit)
    listen(window,'pagehide',exit)
    if (dialog) listen(dialog,'close',exit)
    observer = new MutationObserver(() => { if (closed()) exit() })
    observer.observe(root,{ attributes:true,attributeFilter:['hidden'] })
    for (let el = root.parentNode; el; el = el.parentNode) observer.observe(el,{ childList:true })
    session = await navigator.xr.requestSession('immersive-ar',{
      requiredFeatures:['hit-test','dom-overlay'], domOverlay:{ root }
    })
    listen(session,'end', () => { ended = true; exit() })
    if (stopped || closed()) return
    listen(session,'visibilitychange', () => {
      if (session.visibilityState === 'hidden') exit()
    })
    listen(root,'beforexrselect',event => event.preventDefault())
    listen(root,'keydown',event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        exit()
      } else if (event.key === 'Tab') {
        const keys = [...root.querySelectorAll('button:enabled')].filter(el => !el.closest('[hidden]'))
        const next = keys.indexOf(document.activeElement) + (event.shiftKey ? -1 : 1)
        event.preventDefault()
        event.stopPropagation()
        keys[(next+keys.length)%keys.length]?.focus({ preventScroll:true })
      }
    })
    overlay = controls(root,product,material,lang,{ signal, exit, place, move, turn, add:save })
    setup().catch(stop)
    await completion
    if (failure) throw failure
  } finally {
    stopped = true
    events.abort()
    observer?.disconnect()
    if (frameId != null) {
      try { session.cancelAnimationFrame(frameId) } catch { /* session already ended */ }
    }
    try { source?.cancel() } catch { /* already invalidated by the session */ }
    try {
      if (session && !ended) await session.end()
    } finally {
      try {
        overlay?.dispose()
        renderer?.dispose()
        gl?.getExtension('WEBGL_lose_context')?.loseContext()
      } finally {
        active = false
      }
    }
  }
}
