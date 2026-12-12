import { lang } from '../client.mjs';

export const en = lang === 'en';
export const t = (zh, english) => en ? english : zh;
export const money = amount => `NT$ ${amount.toLocaleString('en-US')}`;
export const number = id => String(id).padStart(2, '0');
export const ticket = id => `#${String(id).padStart(3, '0')}`;
export const date = (iso, day = false) => new Intl.DateTimeFormat(en ? 'en-GB' : 'zh-TW', {
  timeZone: 'Asia/Taipei', hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
  ...(day ? {month: '2-digit', day: '2-digit'} : {}),
}).format(new Date(iso));

export const originals = {
  moriawase: ['炭火串燒盛合', 'Charcoal skewer platter'],
  gyudon: ['月見牛丼', 'Beef & egg rice bowl'],
  tsukune: ['炭烤雞肉丸', 'Glazed chicken skewers'],
  gyoza: ['羽根煎餃', 'Pan-fried gyoza'],
  aspara: ['豚肉蘆筍卷', 'Asparagus pork rolls'],
  unagi: ['蒲燒鰻魚飯', 'Grilled eel rice bowl'],
  karaage: ['若雞唐揚', 'Chicken karaage'],
  ramen: ['叉燒豚骨拉麵', 'Tonkotsu ramen'],
  edamame: ['鹽味枝豆', 'Chilled edamame'],
  matcha: ['冰抹茶歐蕾', 'Iced matcha latte'],
};

export function escapeText(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}
export const dishName = item => item[en ? 'nameEn' : 'name'] || dishes[item.id][0];
export const safeName = item => escapeText(dishName(item));

export const dishes = {
  moriawase: [
    t(...originals.moriawase),
    t('蔥雞、豚肉與時蔬，五串慢烤上桌。', 'Five skewers of chicken, pork and seasonal greens.'),
  ],
  gyudon: [
    t(...originals.gyudon),
    t('甘醬牛五花、洋蔥、鮮蛋黃', 'Simmered beef, onion, egg yolk'),
  ],
  tsukune: [
    t(...originals.tsukune),
    t('手打肉丸、蛋黃醬油，兩串', 'Two skewers, soy-cured yolk'),
  ],
  gyoza: [
    t(...originals.gyoza),
    t('豬肉高麗菜餡、薄脆冰花', 'Pork, cabbage, crispy skirt'),
  ],
  aspara: [
    t(...originals.aspara),
    t('薄切豬五花、青蘆筍，三串', 'Three pork-wrapped skewers'),
  ],
  unagi: [
    t(...originals.unagi),
    t('炭香鰻片、越光米、漬物', 'Glazed eel, rice and pickles'),
  ],
  karaage: [
    t(...originals.karaage),
    t('薑汁醃雞腿、現切檸檬', 'Ginger-marinated thigh, lemon'),
  ],
  ramen: [
    t(...originals.ramen),
    t('慢熬豚骨湯、叉燒、溏心蛋', 'Pork broth, chashu, soft egg'),
  ],
  edamame: [
    t(...originals.edamame),
    t('冰鎮毛豆莢、海鹽', 'Green soybeans, sea salt'),
  ],
  matcha: [
    t(...originals.matcha),
    t('石磨抹茶、鮮乳、冰塊', 'Stone-ground matcha, milk, ice'),
  ],
};

export const flavor = {
  house: t('招牌原味', 'House style'), salt: t('海鹽', 'Sea salt'), spicy: t('七味微辣', 'Mild spice'),
  light: t('清淡少鹽', 'Light salt'), tare: t('甘口醬燒', 'Sweet soy glaze'),
  soy: t('醬油醋', 'Soy vinegar'), chili: t('辣油', 'Chili oil'), plain: t('不附醬', 'No sauce'),
  pepper: t('黑胡椒', 'Black pepper'), peppercorn: t('山椒', 'Sansho pepper'),
  lemon: t('檸檬', 'Lemon'), mayo: t('明太子美乃滋', 'Pollock roe mayo'),
  garlic: t('蒜香', 'Garlic'), less: t('微糖', 'Light sugar'), none: t('無糖', 'Unsweetened'),
  sweet: t('正常甜', 'Regular sugar'),
};

export const category = {
  all: t('全部餐點', 'All'), grill: t('炭火串燒', 'Skewers'), bowl: t('飯麵', 'Bowls'),
  side: t('小食', 'Sides'), drink: t('飲品', 'Drinks'),
};
export const stages = {
  new: t('待接單', 'New'), cooking: t('製作中', 'Cooking'), served: t('已出餐', 'Served'),
};

const paths = {
  menu: 'M12 6C8 4 5 4 2 5v14c3-1 6-1 10 1 4-2 7-2 10-1V5c-3-1-6-1-10 1v14',
  progress: 'M2 18h20M4 15a8 8 0 1 1 16 0H4M12 7V4m-1 0h2',
  kitchen: 'M6 18v-5A4.4 4.4 0 0 1 7.5 4.4a5.1 5.1 0 0 1 9 0A4.4 4.4 0 0 1 18 13v5m-12-1h12v4H6zM10 14l-1-3m5 3 1-3',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  back: 'M20 12H4m6 6-6-6 6-6',
  up: 'M12 20V4m-6 6 6-6 6 6',
  down: 'm6 9 6 6 6-6',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M6 18 18 6',
  check: 'm4 12 5 5 11-11',
  bill: 'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2V3zm4 6h6m-6 4h5',
  pen: 'M4 16 16 4a2.8 2.8 0 1 1 4 4L8 20l-5 1 1-5ZM14 6l4 4',
  all: 'M3 4h7v6H3zM14 4h7v6h-7zM3 14h7v6H3zM14 14h7v6h-7z',
  grill: 'M3 21 21 3M7 14l3 3-2 2-3-3zm4-5 4 4-2 2-4-4zm5-4 3 3-2 2-3-3z',
  bowl: 'M3 11h18c0 5-4 9-9 9s-9-4-9-9Zm6 10h6M8 8c-2-2 2-3 0-5m5 5c-2-2 2-3 0-5',
  side: 'M3 14c2 5 16 5 18 0M2 13h20M5 11a3 3 0 0 1 5-3 3 3 0 0 1 6 0 3 3 0 0 1 3 3',
  drink: 'M5 7h14l-2 14H7L5 7Zm1 4h12m-5 0 2-8 5-1',
  fire: 'M12 2c3 5-5 7-3 11 1-1 3-2 3-5 5 2 3 6 5 6 2-1 1-4 1-4 5 7 0 12-6 12S1 15 6 9c0 0-1 3 1 4C5 8 13 6 12 2Z',
  bin: 'M3 6h18M6 6l1 15h10l1-15m-8 4v7m4-7v7M9 5V3h6v2',
};
export function icon(name, size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}
