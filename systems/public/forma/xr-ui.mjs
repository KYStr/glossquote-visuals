const style = `
.forma-xr {
  position:absolute;inset:0;display:flex;flex-direction:column;justify-content:space-between;
  box-sizing:border-box;color:#fffbf4;background:transparent;overflow:auto;gap:10px;
  padding:max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right))
          max(16px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));
  font:500 15px/1.36 system-ui,sans-serif;text-align:start;letter-spacing:normal
}
.forma-xr .fx-row { display:flex;align-items:center;gap:8px;justify-content:space-between }
.forma-xr .fx-name,.forma-xr .fx-panel {
  color:#fffaf2;background:rgba(32,30,26,.94);border:1px solid #fff2;
  padding:11px 14px;border-radius:19px;box-sizing:border-box
}
.forma-xr .fx-name { font-size:15px;font-weight:650 }
.forma-xr .fx-name small { display:block;color:#ede2d1;font:500 13px/1.5 system-ui,sans-serif }
.forma-xr .fx-panel { width:min(100%,440px);align-self:center;padding:10px;display:grid;gap:10px }
.forma-xr .fx-hint { font-size:14px;text-align:center;line-height:1.45;letter-spacing:.01em }
.forma-xr button.fx-key {
  all:unset;cursor:pointer;display:grid;place-content:center;box-sizing:border-box;
  text-align:center;background:#fffaef;color:#231f1b;font-weight:650;line-height:1.25;
  min-height:46px;min-width:46px;padding:5px 12px;border-radius:99px;touch-action:manipulation
}
.forma-xr .fx-row>button.fx-key { flex-shrink:0 }
.forma-xr button.fx-key.fx-turn { padding:0;font:500 24px system-ui,sans-serif }
.forma-xr button.fx-key.fx-add { flex:1;background:#ffaf83;min-width:0;padding-inline:7px }
.forma-xr button.fx-key.fx-move { background:#514d45;color:#fffaef }
.forma-xr button.fx-key:disabled { background:#48453f;color:#dfd9cf;cursor:default }
.forma-xr button.fx-key:focus-visible { outline:3px solid #fff;outline-offset:3px;box-shadow:0 0 0 3px #ab3607 }
.forma-xr button.fx-key:active:enabled { background:#f5c396 }
.forma-xr .fx-row[hidden],.forma-xr button.fx-key[hidden] { display:none }
@media(max-height:455px) {
  .forma-xr .fx-panel { width:min(100%,590px);display:flex;align-items:center;flex-wrap:wrap }
  .forma-xr .fx-panel>.fx-row { flex:1;min-width:min(100%,235px) }
  .forma-xr .fx-hint { flex:1;min-width:156px }
}
`

export function controls(root, product, finish, lang, actions) {
  const t = (zh,en) => lang === 'en' ? en : zh
  const label = obj => t(obj.zh, obj.en)
  const el = (parent, tag, className, text) => {
    const node = document.createElement(tag)
    node.className = className
    if (text) node.textContent = text
    parent.append(node)
    return node
  }
  const button = (parent, text, run, variant='', aria) => {
    const node = el(parent, 'button', 'fx-key ' + variant, text)
    node.type = 'button'
    if (aria) node.setAttribute('aria-label', aria)
    node.addEventListener('click', run, { signal: actions.signal })
    return node
  }
  const overlay = el(root, 'div', 'forma-xr')
  el(overlay, 'style', '', style)
  const top = el(overlay, 'div', 'fx-row')
  const name = el(top, 'div', 'fx-name', label(product) + ' · ' + label(finish))
  el(name, 'small', '', `1:1  ·  ${product.width} × ${product.depth} × ${product.height} cm`)
  const exit = button(top, t('離開 AR','Exit AR'), actions.exit)
  const panel = el(overlay, 'div', 'fx-panel')
  const hint = el(panel, 'div', 'fx-hint')
  hint.setAttribute('role','status')
  const place = button(panel, t('放在這裡','Place here'), actions.place)
  const row = el(panel, 'div', 'fx-row')
  button(row, '↶', () => actions.turn(1), 'fx-turn', t('逆時針轉 15 度','Rotate left 15 degrees'))
  button(row, '↷', () => actions.turn(-1), 'fx-turn', t('順時針轉 15 度','Rotate right 15 degrees'))
  const move = button(row, t('重擺','Move'), actions.move, 'fx-move')
  const add = button(row, t('加入選品','Save'), actions.add, 'fx-add')
  const messages = {
    scan:t('緩慢移動手機，對準一塊空地。','Move slowly and aim at a clear floor.'),
    ready:t('確認白框內是空地，再放下家具。','Check that the outline is on clear floor.'),
    placed:t('走動看不同角度，或用箭頭旋轉。','Walk around or rotate with the arrows.'),
    lost:t('定位中斷，請重新對準原來的地面。','Tracking lost. Point back at the same floor.'),
    saved:t('已加入選品。','Saved to your selection.'),
    failed:t('加入失敗，請再試一次。','Could not save. Try again.')
  }
  let previous = ''
  function update(state, placed, saving, saved) {
    const key = [state,placed,saving,saved].join('-')
    if (previous === key) return
    const justPlaced = !place.hidden && placed
    const justMoved = place.hidden && !placed
    place.hidden = placed
    row.hidden = !placed
    place.disabled = state !== 'ready'
    add.disabled = saving || saved
    add.textContent = saved ? t('已加入','Saved') : saving ? t('加入中','Saving') : t('加入選品','Save')
    hint.textContent = messages[state]
    if (justPlaced) move.focus({ preventScroll:true })
    if (justMoved) exit.focus({ preventScroll:true })
    previous = key
  }
  update('scan',false,false,false)
  exit.focus({ preventScroll:true })
  return { update, dispose: () => overlay.remove() }
}
