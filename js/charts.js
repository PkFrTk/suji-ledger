// 纯 SVG 图表：不依赖第三方库，全部返回 HTML 字符串
import { formatCompact, escapeHtml } from './utils.js';

let chartId = 0;
const nextId = () => `c${(chartId += 1)}`;

export function donut(segments, { size = 164, thickness = 18, gapPx = 2 } = {}) {
  const total = segments.reduce((s, x) => s + Math.max(Number(x.value) || 0, 0), 0);
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const base = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--surface-3)" stroke-width="${thickness}" />`;
  if (!total) return `<svg class="donut" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="暂无数据">${base}</svg>`;
  let offset = 0;
  const arcs = segments
    .filter((s) => s.value > 0)
    .map((s) => {
      const len = (s.value / total) * c;
      const dash = Math.max(len - gapPx, 0.6);
      const el = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${s.color || 'var(--accent)'}" stroke-width="${thickness}" stroke-dasharray="${dash.toFixed(2)} ${(c - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})" />`;
      offset += len;
      return el;
    })
    .join('');
  return `<svg class="donut" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="分类占比">${base}${arcs}</svg>`;
}

/** 分组柱状图：series = [{label, a, b}] */
export function groupedBars(series, { height = 168, width = 340, colorA = 'var(--expense)', colorB = 'var(--income)', showTicks = true } = {}) {
  const data = series.length ? series : [];
  const max = Math.max(1, ...data.flatMap((d) => [d.a || 0, d.b || 0]));
  const padTop = 12;
  const padBottom = 26;
  const innerH = height - padTop - padBottom;
  const step = width / Math.max(data.length, 1);
  const barW = Math.min(16, step * 0.22);
  const gap = 4;
  const groups = data
    .map((d, i) => {
      const cx = step * i + step / 2;
      const ah = Math.max(((d.a || 0) / max) * innerH, d.a ? 3 : 0);
      const bh = Math.max(((d.b || 0) / max) * innerH, d.b ? 3 : 0);
      return `<g class="bar-group">
        <rect x="${(cx - barW - gap / 2).toFixed(1)}" y="${(padTop + innerH - ah).toFixed(1)}" width="${barW.toFixed(1)}" height="${ah.toFixed(1)}" rx="3" fill="${colorA}"><title>${escapeHtml(d.label)} 支出 ${formatCompact(d.a || 0)}</title></rect>
        <rect x="${(cx + gap / 2).toFixed(1)}" y="${(padTop + innerH - bh).toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${colorB}" opacity=".85"><title>${escapeHtml(d.label)} 收入 ${formatCompact(d.b || 0)}</title></rect>
        <text x="${cx.toFixed(1)}" y="${height - 8}" text-anchor="middle" class="chart-axis">${escapeHtml(d.label)}</text>
      </g>`;
    })
    .join('');
  const ticks = showTicks
    ? `<line x1="0" y1="${padTop + innerH}" x2="${width}" y2="${padTop + innerH}" class="chart-grid" />`
    : '';
  return `<svg class="chart" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="走势对比">${ticks}${groups}</svg>`;
}

/** 单柱图（按天/按分类） */
export function bars(series, { height = 150, width = 340, color = 'var(--accent)', highlight = -1, padBottom = 22 } = {}) {
  const max = Math.max(1, ...series.map((d) => d.value || 0));
  const innerH = height - 10 - padBottom;
  const step = width / Math.max(series.length, 1);
  const barW = Math.min(12, step * 0.55);
  return `<svg class="chart" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="柱状图">
    ${series
      .map((d, i) => {
        const h = Math.max(((d.value || 0) / max) * innerH, d.value ? 2.5 : 0);
        const x = step * i + step / 2 - barW / 2;
        return `<rect x="${x.toFixed(1)}" y="${(10 + innerH - h).toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="${Math.min(3, barW / 2)}" fill="${i === highlight ? color : 'var(--surface-3)'}" class="${i === highlight ? 'bar-active' : ''}"><title>${escapeHtml(d.label)}: ${formatCompact(d.value || 0)}</title></rect>`;
      })
      .join('')}
  </svg>`;
}

/** 平滑面积折线图 */
export function areaChart(values, { height = 148, width = 340, color = 'var(--accent)', labels = [] } = {}) {
  const id = nextId();
  const data = values.length ? values : [0];
  const max = Math.max(1, ...data);
  const min = Math.min(0, ...data);
  const pad = { top: 14, right: 4, bottom: 20, left: 4 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const step = data.length > 1 ? innerW / (data.length - 1) : innerW;
  const pts = data.map((v, i) => [pad.left + i * step, pad.top + innerH - ((v - min) / (max - min || 1)) * innerH]);
  const path = smoothPath(pts);
  const area = `${path} L ${pts[pts.length - 1][0].toFixed(1)} ${(pad.top + innerH).toFixed(1)} L ${pts[0][0].toFixed(1)} ${(pad.top + innerH).toFixed(1)} Z`;
  const last = pts[pts.length - 1];
  const ticks = labels
    .map((label, i) => {
      if (!label) return '';
      const x = pad.left + (data.length > 1 ? (innerW / (data.length - 1)) * i : 0);
      return `<text x="${x.toFixed(1)}" y="${height - 4}" text-anchor="middle" class="chart-axis">${escapeHtml(label)}</text>`;
    })
    .join('');
  return `<svg class="chart" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="趋势图">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${color}" stop-opacity=".26"/>
      <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
    </linearGradient></defs>
    <path d="${area}" fill="url(#${id})" />
    <path d="${path}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" class="area-line" />
    <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3.4" fill="${color}" stroke="var(--surface)" stroke-width="2" />
    ${ticks}
  </svg>`;
}

function smoothPath(pts) {
  if (!pts.length) return '';
  if (pts.length === 1) return `M ${pts[0][0]} ${pts[0][1]}`;
  let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const t = 0.18;
    const c1x = p1[0] + (p2[0] - p0[0]) * t;
    const c1y = p1[1] + (p2[1] - p0[1]) * t;
    const c2x = p2[0] - (p3[0] - p1[0]) * t;
    const c2y = p2[1] - (p3[1] - p1[1]) * t;
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`;
  }
  return d;
}

/** 日历热力图 */
export function heatmap({ weeks = [], weekdays = [], max = 1 } = {}) {
  const cell = 13;
  const gap = 4;
  const top = 16;
  const left = 4;
  const cols = weeks.length;
  const W = left + cols * (cell + gap);
  const H = top + 7 * (cell + gap);
  const monthLabels = [];
  let lastMonth = -1;
  const rects = weeks
    .map((week, wi) =>
      week
        .map((day, di) => {
          if (day.future) {
            return `<rect x="${left + wi * (cell + gap)}" y="${top + di * (cell + gap)}" width="${cell}" height="${cell}" rx="3" fill="transparent" />`;
          }
          const m = Number(day.date.slice(5, 7));
          if (di === 0 && m !== lastMonth) {
            monthLabels.push({ x: left + wi * (cell + gap), label: `${m}月` });
            lastMonth = m;
          }
          return `<rect x="${left + wi * (cell + gap)}" y="${top + di * (cell + gap)}" width="${cell}" height="${cell}" rx="3" class="hm-cell hm-${day.level}" data-total="${day.total}" data-date="${day.date}"><title>${day.date} · ${formatCompact(day.total)}</title></rect>`;
        })
        .join(''),
    )
    .join('');
  const labels = monthLabels
    .map((m) => `<text x="${m.x}" y="10" class="chart-axis">${m.label}</text>`)
    .join('');
  return `<svg class="chart heatmap" viewBox="0 0 ${W} ${H}" role="img" aria-label="每日支出热力图">${labels}${rects}</svg>`;
}

/** 环形进度 */
export function ring(ratio, { size = 108, thickness = 10, color = 'var(--accent)', track = 'var(--surface-3)' } = {}) {
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(ratio, 1));
  const dash = c * p;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="进度 ${Math.round(p * 100)}%">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${thickness}" />
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${thickness}" stroke-linecap="round" stroke-dasharray="${dash.toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})" class="ring-value" />
  </svg>`;
}

export function sparkline(values, { width = 104, height = 30, color = 'var(--accent)', fill = true } = {}) {
  const id = nextId();
  const data = values.length ? values : [0, 0];
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const step = width / Math.max(data.length - 1, 1);
  const pts = data.map((v, i) => [i * step, height - 3 - ((v - min) / (max - min || 1)) * (height - 6)]);
  const line = smoothPath(pts);
  const area = `${line} L ${width} ${height} L 0 ${height} Z`;
  const last = pts[pts.length - 1];
  return `<svg class="sparkline" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity=".22"/><stop offset="100%" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    ${fill ? `<path d="${area}" fill="url(#${id})" />` : ''}
    <path d="${line}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" />
    <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.4" fill="${color}" />
  </svg>`;
}
