// Original line drawings on 48 and 24 unit grids.
const strokes = {
  cut: 'M22 24C19 19 13 8 7 6c.5 4.8 6 12 12 18l4 4 4-4C33 18 39 10 40 5 34 7 28 19 25 23l-3 4-6 7M25 26l6 8M18 23l4-1M25 22l3 1M16.3 33.8C11 28 3.8 36 9 41c4.7 4.4 12-2.8 7.3-7.2Zm15 0c5-5.8 12.6 2.2 7.3 7.2-4.7 4.4-12-2.8-7.3-7.2ZM24 24h-.1M36 42q.6 3 5 2M29 12l-2-3m-6 4-2-4',
  color: 'M23 21C12 21 5 23 5 25c0 2 8 4 18 4s18-2 18-4q0-2-9-3.5M5 25q2 12 13 15h10q11-3 13-15M16 40v2h14v-2M12 31q1 3 6 5M21 25 37 5q2-2 3 1L27 26M25 26l-8-8-5 5M20 20l-4 4m6-2-3 3M8 25q3-2 6-1M30 26q5-2 8-1',
  care: 'M20 39C8 39 5 28 11 19c4-6 7-9 9-15 3 8 9 12 11 19M13 24q-3 6 4 10m6 6c-1-13 8-14 19-19-1 12-6 21-19 19Zm-3 4 16-15M28 36l.4-5m3 1.8 5 .3M36 7v10m-5-5h10m1 4v4m-2-2h4',
  right: 'M4 12h16m-6-6 6 6-6 6',
  left: 'M20 12H4m6-6-6 6 6 6',
  prev: 'M14.5 5 8 12l6.5 7',
  next: 'M9.5 5l6.5 7-6.5 7',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
  calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1m-9 3h1m3 0h1',
  check: 'M4 12l5 5L20 6',
  close: 'M5 5l14 14M5 19 19 5',
  plus: 'M12 4v16M4 12h16',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  shop: 'M3 9l3-6h12l3 6c0 4-5 4-6 1-1 3-5 3-6 0-1 3-6 3-6-1Zm2 4v8h14v-8M9 21v-6h6v6',
};

export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const size = ['cut', 'color', 'care'].includes(name) ? 48 : 24;
  svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', strokes[name]);
  svg.append(path);
  return svg;
}
