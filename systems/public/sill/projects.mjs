import { lang } from '../client.mjs';

export const en = lang === 'en';
export const t = (zh, english) => en ? english : zh;

export const projects = {
  light: {
    name:'映庭', english:'Courtyard Light', year:2026, place:t('台北・北投','Beitou, Taipei'),
    headline:t('讓一座庭院，照亮兩個房間。','One courtyard lights two rooms.'),
    idea:t('家人常在客廳與餐桌之間來回，原有隔牆卻把院子的光留在一側。我們把開口加寬，用橡木收住樑柱，讓坐在餐桌的人也能看見樹梢。',
      'The family moves between the living room and the dining table all day. A solid wall kept the courtyard light on one side. We widened the opening and wrapped the beam and posts in oak. Now the maple is in view from the table.'),
    programme:t('起居室、餐廳、兩房與庭院','Living and dining rooms, two bedrooms, courtyard'),
    materials:t('白橡木、清水混凝土、亞麻','White oak, cast concrete, linen'),
    caption:t('餐室／紙燈下的橡木桌','Dining room / Oak table under a paper lantern'),
    alt:t('庭院樹影穿過落地窗，灑在清水混凝土和橡木牆上','Courtyard shadows cross a concrete wall and an oak-framed dining room.'),
    detail:t('白橡木框景中的餐桌與紙燈','A round paper pendant over the table in the oak-lined dining room.'),
  },
  kiln: {
    name:'窯間茶席', english:'Kiln Tea Bar', year:2025, place:t('台南・中西','West Central, Tainan'),
    headline:t('泡茶的人，轉身就能取壺。','Every teapot within reach.'),
    idea:t('狹長街屋只容得下一列茶席。我們把展示櫃嵌進後牆，留出兩人錯身的走道。客人坐在吧檯前，視線剛好落在注水的手上。',
      'The narrow shophouse had space for one row of seats. Recessing the pottery shelf into the back wall leaves room for two hosts to pass. From a stool, the guest’s gaze falls naturally on the hands pouring the tea.'),
    programme:t('品茶吧檯、備飲區、茶器展示','Tasting counter, preparation area, ceramics display'),
    materials:t('窯變釉磚、髮絲不鏽鋼、礦物塗料','Kiln-glazed tile, brushed steel, mineral plaster'),
    caption:t('吧檯／沿街面的紅釉磚與鋼檯面','Counter / Red glaze and brushed steel'),
    alt:t('木格門旁的紅釉磚吧檯、陶壺壁龕與三張圓凳','A red-tiled tea counter, recessed ceramics shelf and three stools beside a lattice door.'),
    detail:t('側光映在鋼檯面，茶壺後方是一列嵌牆茶器','Side light catches a metal worktop and a row of teapots in a wall niche.'),
  },
  tide: {
    name:'聽潮書房', english:'Tidal Study', year:2024, place:t('基隆・中正','Zhongzheng, Keelung'),
    headline:t('把書架放低，讓海平線留下。','A low bookshelf keeps the horizon clear.'),
    idea:t('屋主想在窗前畫畫，又捨不得整牆的藏書。沿窗做一張長桌，把收納全藏在桌面以下。長虹玻璃拉上時，工作區安靜了，光線還是能穿進屋裡。',
      'The owner wanted to paint at the window without losing a wall of books. A continuous birch desk holds the library below its surface. A sliding panel of reeded glass closes off the study and still lets daylight reach the rest of the home.'),
    programme:t('工作室、閱讀角、單房起居','Workspace, reading nook, one-bedroom flat'),
    materials:t('樺木夾板、長虹玻璃、磨石子','Birch plywood, reeded glass, terrazzo'),
    caption:t('書房／窗下的長桌與藏書','Study / A window desk above the library'),
    alt:t('海景窗旁的藍色單椅、長書桌和長虹玻璃拉門','A blue chair, long desk and fluted glass sliding door facing the sea.'),
    detail:t('海景窗下的樺木書桌與畫具','A birch desk with brushes beneath the window overlooking the sea.'),
  },
};

export const title = key => en ? projects[key].english : projects[key].name;
export const useName = key => key === 'home' ? t('住宅','Residential') : t('商業','Commercial');
export const finish = {
  light:t('局部','Refresh'), full:t('全室','Full'), custom:t('訂製','Bespoke'),
};
export function scope({ use, level }) {
  const useText = use === 'home' ? t('居家動線與收納規劃','Home layout and storage') :
    t('顧客與員工動線規劃','Guest and staff circulation');
  return useText + t('，',' · ') + {
    light:t('保留原格局，更新牆面、燈具與局部櫃體。','existing layout retained, with new finishes, lighting and selected cabinets.'),
    full:t('含格局調整、基礎水電、木作與照明設計。','partition changes, basic plumbing and electrics, joinery and lighting.'),
    custom:t('含全室工程、訂製家具圖、特殊材質打樣與現場監造。','full renovation, bespoke furniture drawings, samples and site supervision.'),
  }[level];
}
export const ping = area => area + t(' 坪',' ping');
export const nt = range => 'NT$' + range.map(n => n.toLocaleString('en-US')).join(' – ');
export const statuses = {
  pending:t('待工作室確認','Awaiting confirmation'), confirmed:t('已確認','Confirmed'),
  completed:t('已完成','Completed'), cancelled:t('已取消','Cancelled'),
};
