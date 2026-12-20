const shapes = {
  bake:'<rect x="2.5" y="3" width="19" height="18" rx="3"/><path d="M3 9h18M6 6h3m6 0h.2m2.8 0h.2M6 17c0-5.7 12-5.7 12 0Z"/>',
  bag:'<path d="m4 8-1 11q0 2 2 2h14q2 0 2-2L20 8ZM8 10V7a4 4 0 0 1 8 0v3"/>',
  shop:'<path d="M4 12v9h16v-9M2 9l3-6h14l3 6q0 5-5 2-2 3-5 0-3 3-5 0-5 3-5-2Zm7 12v-6h6v6"/>',
  cal:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M8 14h.2m4 0h.2m4 0h.2M8 17h.2m4 0h.2"/>',
  down:'<path d="m6 9 6 6 6-6"/>', right:'<path d="m9 6 6 6-6 6"/>', left:'<path d="m15 6-6 6 6 6"/>',
  arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>', back:'<path d="M20 12H4m6-6-6 6 6 6"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',minus:'<path d="M5 12h14"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',
  tick:'<path d="m4 12 5 5L20 6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  flour:'<path d="M9 8 7 3h10l-2 5c4 2 6 9 5 11s-15 2-16 0 1-9 5-11Zm-1 0h8m-6 5 2 2 2-2m-2 4v-6"/>',
  wheat:'<path d="M2 22 17 7M8 16q-6-1-5-7 6 1 5 7Zm4-4q-6-1-5-7 6 1 5 7Zm4-4q-6-1-5-7 6 1 5 7ZM8 16q1 6 7 5-1-6-7-5Zm4-4q1 6 7 5-1-6-7-5Zm4-4q1 6 7 5-1-6-7-5Zm1-1q0-5 5-5 0 5-5 5Z"/>',
  tray:'<path d="M4 12h16l2 6H2Zm-2 6 1 2h18l1-2M7 9c2-2-2-2 0-5m5 5c2-2-2-2 0-5m5 5c2-2-2-2 0-5"/>',
  bread:'<path d="M5 11a5 5 0 0 1 2-9h10a5 5 0 0 1 2 9v8q0 2-2 2H7q-2 0-2-2Z"/><path d="M9 11h.1m5.9 0h.1M10 14q2 2 4 0"/>',
  fire:'<path d="M12 22c-7 0-11-9-5-15q0 4 3 4c-1-4 2-6 2-9 10 8 11 20 0 20Zm0 0c-5-1-2-6 1-9-1 3 6 6-1 9Z"/>',
  receipt:'<path d="M5 3v18l3-2 4 2 4-2 3 2V3l-3 2-4-2-4 2Zm4 6h6m-6 4h6"/>'
};
export const icon = (id,size=20) => `<svg aria-hidden="true" viewBox="0 0 24 24" width="${size}" height="${size}" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" fill="none">${shapes[id]}</svg>`;
