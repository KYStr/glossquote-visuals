export const CYCLE_SECONDS = 18;
export const CHAPTER_SECONDS = 6;

export const EDITIONS = [
  {
    file: "neroli",
    key: "neroli",
    batch: "NO. 04 · NEROLI SOLAIRE",
    notes: "24% EXTRAIT · BITTER ORANGE · AMBERGRIS",
    altZh: "凝香室 No. 04 澄光苦橙厚底玻璃香水瓶佇立於日光石灰華石座上，折射暖金色焦散光紋並於斜射日光中釋放細緻香霧。",
    altEn: "MAISON SILLAGE No. 04 Neroli Solaire heavy-glass flacon on sunlit travertine casting golden refracted caustics while atomizing luminous mist.",
  },
  {
    file: "figue",
    key: "figue",
    batch: "NO. 11 · FIGUE FUMÉE",
    notes: "24% EXTRAIT · SMOKED FIG · BLACK TEA",
    altZh: "凝香室 No. 11 煙燻無花果干邑琥珀香精瓶置於黃昏暖石座上，折射赤陶玫瑰光斑與飄散細霧。",
    altEn: "MAISON SILLAGE No. 11 Figue Fumée cognac-amber glass flacon on warm late-afternoon travertine casting rose-copper caustics.",
  },
  {
    file: "cedre",
    key: "cedre",
    batch: "NO. 19 · CÈDRE BLANC",
    notes: "24% EXTRAIT · ATLAS CEDAR · OAKMOSS",
    altZh: "凝香室 No. 19 雪松白苔清透香精瓶佇立於晨光雪花石膏壁龕中，展現淡鼠尾草精萃液面與銀翠焦散光紋。",
    altEn: "MAISON SILLAGE No. 19 Cèdre Blanc pale sage-crystal flacon in morning gallery daylight casting silver-emerald caustics.",
  },
];

export function sceneIndexFromElapsed(elapsedSeconds) {
  const cyc = ((elapsedSeconds % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
  return Math.floor(cyc / CHAPTER_SECONDS) % EDITIONS.length;
}
