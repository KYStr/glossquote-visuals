import { statement } from '../public/relay/records.mjs';

// Fixed, non-overlapping two-hour appointments, in Taipei local time.
const dates = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' });
const today = () => dates.format(new Date());
const slots = ['09:00', '11:00', '13:00', '15:00', '17:00'];
const areas = {
  daan: ['大安', 'Da’an'], xinyi: ['信義', 'Xinyi'], songshan: ['松山', 'Songshan'],
  zhongshan: ['中山', 'Zhongshan'], zhongzheng: ['中正', 'Zhongzheng'], neihu: ['內湖', 'Neihu'],
  datong: ['大同', 'Datong'], nangang: ['南港', 'Nangang'], shilin: ['士林', 'Shilin'],
  wanhua: ['萬華', 'Wanhua'], wenshan: ['文山', 'Wenshan'], beitou: ['北投', 'Beitou'],
};
const devices = {
  ac: ['冷氣', 'AC'], fridge: ['冰箱', 'Fridge'], washer: ['洗衣機', 'Washer'],
  dryer: ['烘衣機', 'Dryer'], oven: ['烤箱', 'Oven'], tv: ['電視', 'TV'], other: ['其他家電', 'Other'],
};
const crew = {
  lin: ['林子安', 'Ian Lin'], chen: ['陳柏宇', 'Bo Chen'], wu: ['吳品蓉', 'Jo Wu'], huang: ['黃明哲', 'Jay Huang'],
};
const steps = ['pending', 'assigned', 'accepted', 'onsite', 'review', 'closed'];

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function fields(value, keys) {
  check(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)),
    '請檢查工單欄位。 | Check the work order fields.');
}

function clean(value, max, message) {
  check(typeof value === 'string' && value.trim() && value.length <= max &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value), message);
  return value.trim();
}

function appointment({ date, slot }) {
  check(typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date) && date >= today(),
    '請選擇今天或之後的有效日期。 | Choose a valid date from today onward.');
  check(slots.includes(slot), '請選擇有效的到府時段。 | Choose a valid appointment window.');
}

function validateItem(item) {
  fields(item, ['kind', 'name', 'qty', 'price']);
  const { kind, qty, price } = item;
  check(kind === 'labor' || kind === 'part', '請選擇工資或材料。 | Choose labor or part.');
  const name = clean(item.name, 48, '請填寫工料名稱，最多 48 字。 | Enter an item name up to 48 characters.');
  check(Number.isInteger(qty) && qty >= 1 && qty <= 99,
    '數量須為 1 到 99 的整數。 | Quantity must be a whole number from 1 to 99.');
  check(Number.isInteger(price) && price >= 1 && price <= 99999,
    '單價須為 1 到 99,999 的整數。 | Unit price must be a whole number from 1 to 99,999.');
  return { kind, name, qty, price };
}
const sum = items => items.reduce((total, item) => total + item.qty * item.price, 0);

const demo = { role: 'demo', id: 'demo' };
const daily = ['create','assign','accept','arrive','finish'];
const privileged = actor => actor?.role === 'owner' || actor?.role === 'demo';

export function authorize(state, action, payload, actor = demo) {
  if (privileged(actor)) return daily.includes(action) || action === 'close' || action === 'reconcile';
  return actor?.role === 'staff' && daily.includes(action);
}

export function project(state, actor = demo) {
  if (privileged(actor)) return state;
  if (actor?.role !== 'staff') return {};
  // Explicit allowlist so future private fields never go into the operational feed.
  const jobs = state.jobs.map(job => {
    const { id, date, slot, area, device, urgent, customer, address, issue, status, tech, summary, photo } = job;
    const history = job.history.map(({ status, at, date, slot }) => ({ status, at, date, slot }));
    return { id, date, slot, area, device, urgent, customer, address, issue, status, tech, history,
      ...(summary && { summary }), ...(photo && { photo }) };
  });
  return structuredClone({ slots:state.slots, areas:state.areas, crew:state.crew, devices:state.devices, jobs });
}

function reconcile(state, payload, actor) {
  fields(payload, ['month','count','total']);
  const { month, count, total } = payload;
  check(typeof month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month <= today().slice(0,7),
    '請選擇有效的對帳月份。 | Choose a valid billing month.');
  const report = statement(state,month);
  check(report.count && count === report.count && total === report.total &&
    report.rows.every(row => row.job.total === row.total && row.job.invoice),
    '請核對最新結案件數與工料總額。 | Review the latest closed orders and item totals.');
  check(!report.verified, '這批完工單已對帳。 | These orders are already reconciled.');
  state.reconciled ??= {};
  state.reconciled[month] = { count, total, labor:report.labor, parts:report.parts, at:Date.now(), by:actor.id };
  return state;
}

export function apply(state, action, payload, actor = demo) {
  check(authorize(state,action,payload,actor), '此帳號無權執行這項操作。 | This action is not permitted.');
  if (action === 'reconcile') return reconcile(state,payload,actor);
  if (action === 'create') {
    const repeat = payload != null && Object.hasOwn(payload,'repeatOf');
    fields(payload, ['date', 'slot', 'area', 'customer', 'address', 'device', 'issue', 'urgent', ...(repeat ? ['repeatOf'] : [])]);
    const { date, slot, area, device, urgent } = payload;
    appointment(payload);
    check(typeof area === 'string' && Object.hasOwn(areas, area),
      '請選擇台北市服務區。 | Choose a Taipei district.');
    check(typeof device === 'string' && Object.hasOwn(devices, device) && typeof urgent === 'boolean',
      '請檢查家電種類和急件選項。 | Check the appliance and priority.');
    const customer = clean(payload.customer, 32, '請填寫客戶化名，最多 32 字。 | Enter a customer alias up to 32 characters.');
    const address = clean(payload.address, 96, '請填寫示範地址，最多 96 字。 | Enter a demo address up to 96 characters.');
    const issue = clean(payload.issue, 200, '請填寫故障說明，最多 200 字。 | Describe the fault in up to 200 characters.');
    const source = repeat && state.jobs.find(job => job.id === payload.repeatOf);
    if (repeat) {
      const matches = (value,text) => Array.isArray(value) ? value.includes(text) : value === text;
      check(source && source.area === area && matches(source.customer,customer) && matches(source.address,address),
        '再次報修的客戶或地址有變動，請重新選取。 | Select the customer and address again.');
    }
    const id = 'R-' + state.next++;
    state.jobs.unshift({ id, date, slot, area, device, urgent, customer:source?.customer ?? customer,
      address: source?.address ?? address, issue,
      status: 'pending', tech: null, history: [{ status: 'pending', at: Date.now(), date, slot }] });
    return state;
  }

  const transitions = {
    assign: ['pending', 'assigned', ['id', 'tech', 'date', 'slot']],
    accept: ['assigned', 'accepted', ['id', 'tech']],
    arrive: ['accepted', 'onsite', ['id', 'tech']],
    finish: ['onsite', 'review', ['id', 'tech', 'items', 'summary']],
    close: ['review', 'closed', ['id', 'total']],
  };
  check(typeof action === 'string' && Object.hasOwn(transitions, action),
    '不支援此操作。 | Unsupported action.');
  const [from, to, keys] = transitions[action];
  const withPhoto = action === 'finish' && payload != null && Object.hasOwn(payload,'photo');
  fields(payload, withPhoto ? [...keys,'photo'] : keys);
  const { id, tech, date, slot } = payload;
  const job = state.jobs.find(row => row.id === id);
  check(job, '找不到工單，請重新整理。 | Work order not found. Refresh the page.');
  check(job.status !== 'closed', '已結案，不能修改或重複計費。 | Already closed. This order cannot be changed or billed again.');
  check(job.status === from, '工單進度已變動，請確認目前狀態。 | This step is unavailable. Check the current status.');
  if (action !== 'close') {
    check(typeof tech === 'string' && Object.hasOwn(crew, tech) && (action === 'assign' || job.tech === tech),
      '請確認負責的技師。 | Check the assigned technician.');
  }

  if (action === 'assign') {
    appointment(payload);
    check(!state.jobs.some(other => other.tech === tech && other.date === date && other.slot === slot),
      '該技師同時段已有工單，請改選人員或時段。 | This technician is booked. Pick another person or window.');
    Object.assign(job, { date, slot, tech });
  }
  if (action === 'arrive') {
    check(!state.jobs.some(other => other.tech === tech && other.status === 'onsite'),
      '該技師尚有維修中的工單，請先完成。 | Finish the current on-site job first.');
  }
  if (action === 'finish') {
    const summary = clean(payload.summary, 500, '請填寫完工摘要，最多 500 字。 | Enter a repair summary up to 500 characters.');
    check(Array.isArray(payload.items) && payload.items.length >= 1 && payload.items.length <= 12,
      '請填寫 1 到 12 項工料。 | Add 1 to 12 line items.');
    const items = Array.from(payload.items, validateItem);
    if (withPhoto) validatePhoto(payload.photo, state.jobs);
    Object.assign(job, { items, summary, total: sum(items), ...(withPhoto && { photo:payload.photo }) });
  }
  if (action === 'close') {
    check(payload.total === sum(job.items) && payload.total === job.total,
      '核對金額與工料合計不符。 | The confirmed amount does not match the item total.');
    job.invoice = 'INV-' + id;
  }
  job.status = to;
  job.history.push({ status: to, at: Date.now(), ...(to === 'assigned' && { date, slot }) });
  return state;
}

export function seed() {
  const date = today();
  const jobs = [];
  const state = { slots, areas, devices, crew, jobs, next: 1041 };
  // Names and service locations are fictional. Both locales share one set of records.
  function add(tech, window, area, device, status, customer, address, issue, report, urgent = false) {
    const id = 'R-' + state.next++;
    const slot = slots[window];
    const started = Date.now() - (30 - jobs.length) * 3600000;
    const history = steps.slice(0, steps.indexOf(status) + 1).map((step, i) => ({
      status: step, at: started + i * 900000, ...(i < 2 && { date, slot }),
    }));
    const job = { id, date, slot, area, device, status, customer, address, issue, urgent, tech, history };
    if (report) {
      const [summary, part, price] = report;
      const items = [
        { kind: 'labor', name: ['到府檢修', 'Service visit'], qty: 1, price: 800 },
        { kind: 'part', name: part, qty: 1, price },
      ];
      Object.assign(job, { items, summary, total: sum(items) });
      if (status === 'closed') job.invoice = 'INV-' + id;
    }
    jobs.unshift(job);
  }
  add('lin', 0, 'daan', 'ac', 'closed', ['許先生', 'Mr. Hsu'], ['晴巷 12 號', '12 Qing Ln'], ['出風口滴水', 'Dripping air vent'],
    [['換新排水管，試機後無滴水。', 'Replaced drain hose and tested for leaks.'], ['排水管', 'Drain hose'], 350]);
  add('lin', 1, 'daan', 'washer', 'accepted', ['夏小姐', 'Ms. Hsia'], ['青田街 23 巷 8 號 3 樓', '3F, 8, Ln 23, Qingtian St'], ['脫水時劇烈晃動', 'Shakes during spin cycle']);
  add('lin', 3, 'xinyi', 'fridge', 'assigned', ['方先生', 'Mr. Fang'], ['松谷路 88 號', '88 Songgu Rd'], ['冷藏室結冰', 'Ice in fresh food compartment']);
  add('chen', 0, 'songshan', 'fridge', 'review', ['徐小姐', 'Ms. Hsu'], ['禾光路 10 號', '10 Heguang Rd'], ['冷藏溫度過高', 'Fridge too warm'],
    [['更換門邊膠條，確認門扇密合。', 'Replaced door gasket and checked the seal.'], ['磁吸膠條', 'Door gasket'], 1250]);
  add('chen', 2, 'zhongshan', 'ac', 'assigned', ['柳太太', 'Mrs. Liu'], ['合青路 7 號', '7 Heqing Rd'], ['室內機有異音', 'Noisy indoor unit']);
  add('chen', 4, 'datong', 'washer', 'assigned', ['紀先生', 'Mr. Chi'], ['豐雨街 9 號', '9 Fengyu St'], ['洗衣槽不轉', 'Drum fails to turn']);
  add('wu', 0, 'neihu', 'washer', 'closed', ['尹小姐', 'Ms. Yin'], ['芳橋街 6 號', '6 Fangqiao St'], ['進水異常', 'Irregular water flow'],
    [['更換進水閥，完成洗程測試。', 'Replaced inlet valve and ran a test cycle.'], ['進水閥', 'Inlet valve'], 680]);
  add('wu', 1, 'neihu', 'ac', 'onsite', ['周先生', 'Mr. Chou'], ['湖苑街 26 號', '26 Huyuan St'], ['壓縮機無法啟動', 'Compressor will not start']);
  add('wu', 2, 'nangang', 'oven', 'accepted', ['朱先生', 'Mr. Chu'], ['晴禾路 75 號', '75 Qinghe Rd'], ['烘烤溫度偏低', 'Low baking temperature']);
  add('wu', 4, 'xinyi', 'tv', 'assigned', ['丁小姐', 'Ms. Ting'], ['映日街 96 號', '96 Yingri St'], ['畫面閃爍', 'Flickering screen']);
  add('huang', 1, 'shilin', 'dryer', 'accepted', ['容小姐', 'Ms. Jung'], ['晨光街 25 號', '25 Chenguang St'], ['啟動後不加熱', 'No heat after start']);
  add('huang', 3, 'beitou', 'washer', 'assigned', ['江先生', 'Mr. Chiang'], ['湧泉路 18 號', '18 Yongquan Rd'], ['門鎖無法開啟', 'Door stuck shut']);
  add(null, 4, 'songshan', 'ac', 'pending', ['馮小姐', 'Ms. Feng'], ['晨星街 8 號', '8 Chenxing St'], ['出風不冷', 'Not cooling']);
  add(null, 3, 'daan', 'washer', 'pending', ['許先生', 'Mr. Hsu'], ['晴巷 12 號', '12 Qing Ln'], ['無法排水', 'Will not drain']);
  add(null, 2, 'xinyi', 'fridge', 'pending', ['梁先生', 'Mr. Liang'], ['松林街 15 號 2 樓', '2F, 15 Songlin St'], ['冷凍庫失溫', 'Freezer thawing'], null, true);
  return state;
}

// Accept one small canvas JPEG, with bounded frame dimensions, marker lengths and scan.
// No external URL, SVG or original upload is persisted or served as a separate file.
function validatePhoto(photo, jobs) {
  const invalid = '完工照須為小於 36 KiB 的有效 JPEG，請重選照片。 | Choose a valid JPEG under 36 KiB.';
  const prefix = 'data:image/jpeg;base64,';
  check(typeof photo === 'string' && photo.startsWith(prefix) && photo.length <= prefix.length + 49152, invalid);
  const encoded = photo.slice(prefix.length);
  const bytes = Buffer.from(encoded,'base64');
  check(bytes.length < 36 * 1024 && bytes.length > 128 && bytes.toString('base64') === encoded &&
    bytes[0] === 255 && bytes[1] === 216 && bytes.at(-2) === 255 && bytes.at(-1) === 217, invalid);
  let frame = false, quantization = false, huffman = false, scan = false;
  for (let i = 2; i < bytes.length - 2;) {
    check(bytes[i] === 255 && i + 4 <= bytes.length - 2, invalid);
    const code = bytes[i+1], size = bytes.readUInt16BE(i+2);
    const end = i + 2 + size;
    check(size >= 2 && end <= bytes.length - 2, invalid);
    if (code === 0xe0) {
      check(size === 16 && bytes.toString('latin1',i+4,i+9) === 'JFIF\0', invalid);
    } else if (code === 0xe2) {
      check(size < 4096 && bytes.toString('latin1',i+4,i+16) === 'ICC_PROFILE\0', invalid);
    } else if (code === 0xdb) {
      check(size >= 67, invalid);
      quantization = true;
    } else if (code === 0xc4) {
      check(size >= 20, invalid);
      huffman = true;
    } else if (code === 0xc0) {
      check(!frame && size === 17 && bytes[i+4] === 8 && bytes[i+9] === 3, invalid);
      for (const dimension of [bytes.readUInt16BE(i+5),bytes.readUInt16BE(i+7)]) {
        check(dimension > 0 && dimension <= 1024, invalid);
      }
      frame = true;
    } else if (code === 0xda) {
      check(frame && quantization && huffman && size === 12 && bytes[i+4] === 3 && end < bytes.length - 2, invalid);
      for (let j = end; j < bytes.length - 2; j++) {
        if (bytes[j] === 255) check(bytes[++j] === 0, invalid);
      }
      scan = true;
      break;
    } else check(false, invalid);
    i = end;
  }
  check(scan, invalid);
  check(jobs.reduce((length, job) => length + (job.photo?.length || 0), photo.length) <= 640 * 1024,
    '試用照片容量已滿，可移除這張照片後提交。 | Demo photo storage is full. Remove the photo before submitting.');
}
