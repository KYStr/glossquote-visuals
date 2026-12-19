// Shared by the price preview and the server. Rates are fictional TWD per ping.
export const references = {
  light: { use: 'home', area: 36, level: 'full' },
  kiln:  { use: 'shop', area: 24, level: 'custom' },
  tide:  { use: 'home', area: 18, level: 'light' },
};
const rates = {
  home: {
    light: [45000, 65000, 4000, 5000],
    full: [80000, 120000, 5500, 7000],
    custom: [130000, 180000, 8000, 10000],
  },
  shop: {
    light: [55000, 80000, 5000, 6500],
    full: [95000, 145000, 6500, 8500],
    custom: [150000, 210000, 9000, 12000],
  },
};

export function quote({ use, area, level }) {
  if (typeof use !== 'string' || !Object.hasOwn(rates, use)
    || typeof level !== 'string' || !Object.hasOwn(rates[use], level)) {
    throw new Error('請選擇空間與裝修級別。 | Select a use and finish level.');
  }
  if (typeof area !== 'number' || !Number.isInteger(area * 2) || area < 5 || area > 200) {
    throw new Error('請填 5 到 200 坪，以半坪為單位。 | Enter 5–200 ping in steps of 0.5.');
  }
  const [buildLow, buildHigh, designLow, designHigh] = rates[use][level].map(rate => rate * area);
  return {
    build: [buildLow, buildHigh],
    design: [designLow, designHigh],
    total: [buildLow + designLow, buildHigh + designHigh],
  };
}

export const times = ['10:30', '14:00', '16:30'];
// ISO date arithmetic in UTC after shifting to Taipei's calendar (UTC+8).
export function dates(now = Date.now()) {
  const list = [];
  for (let offset = 1; offset <= 21; offset++) {
    const day = new Date(now + 8 * 3600000 + offset * 86400000);
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 1) list.push(day.toISOString().slice(0, 10));
  }
  return list;
}

export function isOpen(booking) {
  return booking.status === 'pending' || booking.status === 'confirmed';
}

export function upcoming(slot, now = Date.now()) {
  return Date.parse(slot + ':00+08:00') > now;
}
