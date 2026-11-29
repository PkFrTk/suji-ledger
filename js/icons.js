// 内联 SVG 图标（stroke 跟随 currentColor）
const wrap = (path, opts = {}) => {
  const { size = 22, fill = 'none', sw = 1.7 } = opts;
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
};

export const icons = {
  book: wrap('<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H20v16H6.5A2.5 2.5 0 0 1 4 17.5v-11Z"/><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20"/><path d="M8 8h7"/>'),
  chart: wrap('<path d="M5 20V11"/><path d="M12 20V4"/><path d="M19 20v-6"/>'),
  target: wrap('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>'),
  wallet: wrap('<path d="M3.5 8.5A2.5 2.5 0 0 1 6 6h12a2.5 2.5 0 0 1 2.5 2.5v8A2.5 2.5 0 0 1 18 19H6a2.5 2.5 0 0 1-2.5-2.5v-8Z"/><path d="M3.5 9.5h17"/><circle cx="16.5" cy="13.5" r="1.1" fill="currentColor" stroke="none"/>'),
  settings: wrap('<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h8M16 17h4"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="12" r="2.2"/><circle cx="14" cy="17" r="2.2"/>'),
  plus: wrap('<path d="M12 5v14M5 12h14"/>'),
  minus: wrap('<path d="M5 12h14"/>'),
  search: wrap('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-3.6-3.6"/>'),
  eye: wrap('<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.6"/>'),
  eyeOff: wrap('<path d="M4 4l16 16"/><path d="M9.6 6.2A9.7 9.7 0 0 1 12 5.8c6 0 9.5 6.2 9.5 6.2a17 17 0 0 1-2.8 3.6"/><path d="M6.1 8.2A16.6 16.6 0 0 0 2.5 12S6 18.2 12 18.2a9.9 9.9 0 0 0 3.9-.8"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  back: wrap('<path d="M15 5l-7 7 7 7"/>'),
  chevronLeft: wrap('<path d="M15 5l-7 7 7 7"/>'),
  chevronRight: wrap('<path d="M9 5l7 7-7 7"/>'),
  chevronDown: wrap('<path d="M5 9l7 7 7-7"/>'),
  close: wrap('<path d="M6 6l12 12M18 6L6 18"/>'),
  check: wrap('<path d="M5 12.5l4.5 4.5L19 6.5"/>'),
  edit: wrap('<path d="M4 20h4l10.5-10.5a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="M13.5 6.5l4 4"/>'),
  trash: wrap('<path d="M4 7h16"/><path d="M9.5 7V4.8h5V7"/><path d="M6.5 7l.9 12.2h9.2L18.5 7"/><path d="M10.5 11v4.5M13.5 11v4.5"/>'),
  copy: wrap('<rect x="8.5" y="8.5" width="11" height="11" rx="2.4"/><path d="M15.5 5.5H6.4A2.4 2.4 0 0 0 4 7.9v9.1"/>'),
  calendar: wrap('<rect x="4" y="5.5" width="16" height="15" rx="3"/><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4"/>'),
  clock: wrap('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  tag: wrap('<path d="M11.6 4H20v8.4l-8.5 8.5a1.8 1.8 0 0 1-2.6 0L4 16.1a1.8 1.8 0 0 1 0-2.6L11.6 4Z"/><circle cx="16.2" cy="7.8" r="1.2"/>'),
  download: wrap('<path d="M12 4v11"/><path d="M7.5 11l4.5 4.5 4.5-4.5"/><path d="M5 20h14"/>'),
  upload: wrap('<path d="M12 20V9"/><path d="M7.5 13L12 8.5l4.5 4.5"/><path d="M5 4h14"/>'),
  repeat: wrap('<path d="M4.5 9.5A7.5 7.5 0 0 1 18 7.2l1.5 1.6"/><path d="M19.5 4.5v4.3h-4.3"/><path d="M19.5 14.5A7.5 7.5 0 0 1 6 16.8l-1.5-1.6"/><path d="M4.5 19.5v-4.3h4.3"/>'),
  sparkles: wrap('<path d="M12 3.5l1.6 4.2 4.2 1.6-4.2 1.6L12 15.1l-1.6-4.2-4.2-1.6 4.2-1.6L12 3.5Z"/><path d="M18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2Z"/>'),
  moon: wrap('<path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.5 8.5 0 1 0 10.2 10.2Z"/>'),
  sun: wrap('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4"/>'),
  info: wrap('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="8" r=".9" fill="currentColor" stroke="none"/>'),
  spark: wrap('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/>'),
  trendUp: wrap('<path d="M3.5 16.5l6-6 3.5 3.5 6.5-6.5"/><path d="M14.5 7.5h5v5"/>'),
  trendDown: wrap('<path d="M3.5 7.5l6 6 3.5-3.5 6.5 6.5"/><path d="M14.5 16.5h5v-5"/>'),
  filter: wrap('<path d="M4 6h16M7 12h10M10 18h4"/>'),
  walletAdd: wrap('<path d="M4 7.5A3.5 3.5 0 0 1 7.5 4H19v7"/><path d="M4 7.5V17a3.5 3.5 0 0 0 3.5 3.5H19V11"/><path d="M16 14h.01"/><path d="M12.5 15.5h-1"/>'),
  more: wrap('<circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none"/>'),
  arrowUp: wrap('<path d="M12 19V6"/><path d="M6.5 11.5L12 6l5.5 5.5"/>'),
  arrowDown: wrap('<path d="M12 5v13"/><path d="M17.5 12.5L12 18l-5.5-5.5"/>'),
  swap: wrap('<path d="M4 8h13l-3-3M20 16H7l3 3"/>'),
  targetArrow: wrap('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'),
  refresh: wrap('<path d="M20 11a8 8 0 1 0-2.5 6.3"/><path d="M20 5v6h-6"/>'),
  cloudOff: wrap('<path d="M6.5 18a4 4 0 0 1-.6-7.9A5.5 5.5 0 0 1 16 7.6"/><path d="M18.4 9.2A4.2 4.2 0 0 1 18 17.5"/><path d="M4 4l16 16"/>'),
  editNote: wrap('<path d="M5 19h14"/><path d="M7 15.5l8.5-8.5 2.5 2.5L9.5 18H7v-2.5Z"/>'),
  filterList: wrap('<path d="M5 7h14M8 12h8M11 17h2"/>'),
  calendarCheck: wrap('<rect x="4" y="5.5" width="16" height="15" rx="3"/><path d="M4 10.5h16M8 14.5l2.2 2.2 4.3-4.3"/>'),
  piggy: wrap('<path d="M4 13.5c0-3 2.6-5.5 6-5.5h3.5c1 0 2 .3 2.8.8L19 8v3.2c.6.8 1 1.7 1 2.8 0 1-.4 1.9-1 2.6V19h-2.5l-.6-1.4H9.6L9 19H6.5v-2.2A5.6 5.6 0 0 1 4 13.5Z"/><circle cx="15.5" cy="12.5" r=".9" fill="currentColor" stroke="none"/>'),
};

export function icon(name, size = 22) {
  return icons[name] || icons.info;
}
