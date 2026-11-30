export const CYCLE_SECONDS = 18;
export const CHAPTER_SECONDS = 6;

export const REFERENCES = [
  {
    file: "midnight",
    key: "midnight",
    refCode: "REF. CM-01 · 904L STEEL",
    calibre: "28,800 VPH · 72H RESERVE",
    altZh: "恆軸時計 Ref. 01 午夜藍太陽紋機械腕錶微距，拉絲精鋼錶殼搭配烤藍中央掃秒針與六點鐘金色鏤空擺輪。",
    altEn: "Macro view of CALIBRE MAISON Ref. 01 Midnight Sunray mechanical timepiece in brushed 904L steel with blued sweeping seconds hand and 6 o'clock balance wheel.",
  },
  {
    file: "salmon",
    key: "salmon",
    refCode: "REF. CM-02 · 18K ROSE GOLD",
    calibre: "28,800 VPH · GUILLOCHÉ DIAL",
    altZh: "恆軸時計 Ref. 02 鮭魚粉機刻紋機械腕錶微距，18K 玫瑰金倒角錶殼搭配菱格機刻面盤與六點鐘紅寶石擺輪。",
    altEn: "Macro view of CALIBRE MAISON Ref. 02 Salmon Guilloché timepiece in 18K rose gold with engine-turned dial and 6 o'clock ruby escapement.",
  },
  {
    file: "meteorite",
    key: "meteorite",
    refCode: "REF. CM-03 · DLC TITANIUM",
    calibre: "28,800 VPH · METEORITE DIAL",
    altZh: "恆軸時計 Ref. 03 隕石曜黑鍛碳機械腕錶微距，霧黑鈦金屬錶圈搭配結晶隕石面盤與香檳金太妃指針。",
    altEn: "Macro view of CALIBRE MAISON Ref. 03 Meteorite Carbon timepiece in satin DLC titanium with crystalline dial and champagne-gold dauphine hands.",
  },
];

export function sceneIndexFromElapsed(elapsedSeconds) {
  const cyc = ((elapsedSeconds % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
  return Math.floor(cyc / CHAPTER_SECONDS) % REFERENCES.length;
}
