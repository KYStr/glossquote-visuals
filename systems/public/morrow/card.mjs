import { flowers } from './collection.mjs'

// This detached print surface produces the exact same PNG for the proof and the download.
// The shared WebGPU canvas is never accessed here.
const sprig = new Image()
sprig.src = './sprig.svg'
export const prepared = Promise.all([sprig.decode(), document.fonts.load('500 45px MorrowTC','暮枝')])
const stationery = document.createElement('canvas')
stationery.width = 1500
stationery.height = 940
const brush = stationery.getContext('2d')
const paper = brush.createImageData(1500,940)
let noise = 8
for (let i=0; i<paper.data.length; i+=4) {
  noise = (Math.imul(noise,1664525) + 1013904223) >>> 0
  const grain = 9 * (noise / 4294967296 - .5)
  paper.data[i] = 246 + grain
  paper.data[i+1] = 236 + grain
  paper.data[i+2] = 217 + grain
  paper.data[i+3] = 255
}

const chunks = new Intl.Segmenter('zh-Hant', {granularity:'grapheme'})
function typeset(text) {
  const lines = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const {segment} of chunks.segment(paragraph)) {
      if (line && brush.measureText(line+segment).width > 1220) {
        const space = line.lastIndexOf(' ')
        const end = space > line.length / 2 ? space + 1 : line.length
        lines.push(line.slice(0,end).trimEnd())
        line = line.slice(end)
      }
      line += segment
    }
    lines.push(line.trimEnd())
  }
  return lines
}

export function printCard(flower, message) {
  const ink = flowers[flower].ink
  brush.putImageData(paper,0,0)
  brush.save()
  brush.strokeStyle = ink
  brush.lineWidth = 2
  brush.strokeRect(45,45,1410,850)
  brush.lineWidth = 1
  brush.strokeRect(55,55,1390,830)
  brush.fillStyle = ink
  brush.beginPath()
  brush.ellipse(750,156,53,67,0,0,2*Math.PI)
  brush.fill()
  if (sprig.naturalWidth) brush.drawImage(sprig,710,110,80,86)
  brush.textAlign = 'center'
  brush.textBaseline = 'middle'
  brush.letterSpacing = '7px'
  brush.font = '34px "Times New Roman",serif'
  brush.fillText('MORROW',750,789)
  brush.font = '500 24px MorrowTC,serif'
  brush.fillText('暮枝',750,841)
  brush.fillRect(485,790,88,1)
  brush.fillRect(927,790,88,1)
  brush.letterSpacing = '1px'
  let lines, size = 65
  do {
    brush.font = '500 '+size+'px "Baskerville","Times New Roman","DFKai-SB","BiauKai","Kaiti TC","Songti TC","PMingLiU",serif'
    lines = typeset(message.trim())
    if (lines.length*size*1.45 <= 480) break
    size -= 2
  } while (size > 19)
  const leading = size*1.45
  lines.forEach((line, i) => brush.fillText(line,750,480+(i-(lines.length-1)/2)*leading,1220))
  brush.restore()
  return stationery.toDataURL('image/png')
}

export function downloadCard(flower, message, code = flower) {
  const link = document.createElement('a')
  link.download = 'MORROW-'+code+'.png'
  link.href = printCard(flower, message)
  link.click()
}
