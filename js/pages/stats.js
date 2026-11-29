import { store } from '../store.js';
import { icons } from '../icons.js';
import { money, escapeHtml, emptyState } from '../ui.js';
import { summarize, categoryBreakdown, dailySeries, monthlySeries, calendarHeatmap, getCategory, getAccount } from '../selectors.js';
import { monthKey, monthLabel, addMonths, daysInMonth, formatPercent, groupBy, sumBy, fromISODate } from '../utils.js';
import { donut, groupedBars, areaChart, heatmap, bars } from '../charts.js';

export default function createStats(ctx) {
  const el = document.createElement('div');
  el.className = 'page';
  let month = monthKey();
  let breakdownType = 'expense';

  el.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'prev-month') {
      month = addMonths(month, -1);
      render();
    } else if (btn.dataset.action === 'next-month') {
      if (month < monthKey()) {
        month = addMonths(month, 1);
        render();
      }
    } else if (btn.dataset.action === 'this-month') {
      month = monthKey();
      render();
    } else if (btn.dataset.action === 'breakdown') {
      breakdownType = btn.dataset.type;
      render();
    }
  });

  function breakdownCard(s) {
    const rows = categoryBreakdown(s, month, breakdownType);
    const total = rows.reduce((acc, r) => acc + r.total, 0);
    const top = rows.slice(0, 6);
    const rest = rows.slice(6);
    const restSum = sumBy(rest, (r) => r.total);
    const segments = [
      ...top.map((r) => ({ value: r.total, color: r.color })),
      ...(restSum > 0 ? [{ value: restSum, color: 'var(--surface-3)' }] : []),
    ];
    const legend = [...top, ...(restSum > 0 ? [{ name: '其他分类', total: restSum, ratio: restSum / total, color: 'var(--surface-3)', icon: '···' }] : [])];

    return `<section class="card">
      <div class="card-head">
        <div class="card-title">分类占比<span class="sub">${monthLabel(month)}</span></div>
        <div class="segmented">
          <button data-action="breakdown" data-type="expense" class="${breakdownType === 'expense' ? 'is-active' : ''}">支出</button>
          <button data-action="breakdown" data-type="income" class="${breakdownType === 'income' ? 'is-active' : ''}">收入</button>
        </div>
      </div>
      ${
        total <= 0
          ? emptyState({ icon: '📊', title: breakdownType === 'expense' ? '本月还没有支出' : '本月还没有收入', desc: '记几笔之后，这里会出现分类占比。' })
          : `<div class="donut-row">
              <div class="donut-wrap">
                ${donut(segments, { size: 158, thickness: 18 })}
                <div class="donut-center">
                  <span class="dc-label">${breakdownType === 'expense' ? '支出' : '收入'}</span>
                  <span class="dc-value">${money(total)}</span>
                </div>
              </div>
              <div class="donut-legend">
                ${legend
                  .map(
                    (r) => `<div class="legend-row">
                      <span class="legend-dot" style="--dot:${r.color}"></span>
                      <span class="legend-name">${escapeHtml(r.name)}</span>
                      <span class="legend-value">${money(r.total)}</span>
                      <span class="legend-pct">${formatPercent(r.ratio, 0)}</span>
                    </div>`,
                  )
                  .join('')}
              </div>
            </div>`
      }
    </section>`;
  }

  function trendCard(s) {
    const series = monthlySeries(s, month, 6);
    return `<section class="card">
      <div class="card-head">
        <div class="card-title">近 6 个月收支</div>
        <div class="heatmap-legend">
          <span style="display:inline-flex;align-items:center;gap:4px"><i style="background:var(--expense)"></i>支出</span>
          <span style="display:inline-flex;align-items:center;gap:4px;margin-left:8px"><i style="background:var(--income)"></i>收入</span>
        </div>
      </div>
      ${groupedBars(
        series.map((r) => ({ label: r.label, a: r.expense, b: r.income })),
        { height: 172, width: 340 },
      )}
      <div class="chart-note"><span>最近 6 个月</span><span>单位：元</span></div>
    </section>`;
  }

  function dailyCard(s) {
    const daily = dailySeries(s, month);
    const values = daily.map((d) => d.expense);
    const labels = daily.map((d) => (d.day === 1 || d.day % 5 === 0 ? String(d.day) : ''));
    const maxDay = daily.reduce((best, d) => (d.expense > best.expense ? d : best), { expense: 0, day: 0 });
    return `<section class="card">
      <div class="card-head">
        <div class="card-title">每日支出<span class="sub">${monthLabel(month, 'short')}</span></div>
        <span class="tag ${maxDay.expense > 0 ? 'tag-warn' : ''}">${maxDay.expense > 0 ? `峰值 ${fromISODate(`${month}-${String(maxDay.day).padStart(2, '0')}`).getDate()} 日 ${money(maxDay.expense)}` : '暂无支出'}</span>
      </div>
      ${areaChart(values, { height: 146, width: 340, labels })}
      <div class="chart-note"><span>日均 ${money(summarize(s, month).avgPerDay)}</span><span>合计 ${money(summarize(s, month).expense)}</span></div>
    </section>`;
  }

  function heatmapCard(s) {
    const hm = calendarHeatmap(s, 16);
    return `<section class="card">
      <div class="card-head">
        <div class="card-title">消费热力图<span class="sub">最近 16 周</span></div>
        <div class="heatmap-legend">
          <span>少</span>
          ${[0, 1, 2, 3, 4].map((lv) => `<i class="hm-${lv}" style="display:block;width:10px;height:10px;border-radius:3px"></i>`).join('')}
          <span>多</span>
        </div>
      </div>
      ${heatmap(hm)}
      <div class="chart-note"><span>颜色越深，当天花得越多</span><span>合计 ${money(sumBy(hm.weeks.flat().filter((d) => !d.future), (d) => d.total))}</span></div>
    </section>`;
  }

  function rankCard(s) {
    const sum = summarize(s, month);
    const list = [...sum.entries]
      .filter((e) => e.type === 'expense')
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 8);
    return `<section class="card">
      <div class="card-head"><div class="card-title">本月大额支出</div><span class="faint" style="font-size:11.5px">TOP ${list.length || 0}</span></div>
      ${list.length ? `<div class="rank-list">${list
        .map((e, i) => {
          const cat = getCategory(s, e.categoryId);
          const acc = getAccount(s, e.accountId);
          return `<div class="rank-row">
            <span class="rank-no">${i + 1}</span>
            <span class="tx-icon" style="--cat-color:${cat?.color || '#94A3B8'};width:32px;height:32px;font-size:16px">${cat?.icon || '📦'}</span>
            <span class="tx-main"><span class="tx-title">${escapeHtml(e.note || cat?.name || '未分类')}</span><span class="tx-sub">${e.date.slice(5)} · ${escapeHtml(acc?.name || '')}</span></span>
            <span class="tx-amount">${money(e.amount)}</span>
          </div>`;
        })
        .join('')}</div>` : emptyState({ icon: '🏷️', title: '还没有支出记录' })}
    </section>`;
  }

  function summaryTiles(s) {
    const sum = summarize(s, month);
    const activeDays = new Set(sum.entries.map((e) => e.date)).size;
    return `<div class="stat-grid">
      <div class="stat-tile"><div class="st-k">支出</div><div class="st-v expense-text">${money(sum.expense)}</div><div class="st-sub">${sum.expenseCount} 笔</div></div>
      <div class="stat-tile"><div class="st-k">收入</div><div class="st-v income-text">${money(sum.income)}</div><div class="st-sub">${sum.entries.filter((e) => e.type === 'income').length} 笔</div></div>
      <div class="stat-tile"><div class="st-k">结余</div><div class="st-v">${money(sum.balance)}</div><div class="st-sub">收支差额</div></div>
      <div class="stat-tile"><div class="st-k">日均支出</div><div class="st-v">${money(sum.avgPerDay)}</div><div class="st-sub">记账 ${activeDays} 天</div></div>
    </div>`;
  }

  function html() {
    const s = store.getState();
    const isCurrent = month === monthKey();
    return `
      <header class="page-head">
        <div class="head-main">
          <div class="page-title">统计</div>
          <div class="page-sub">把钱的去向看清楚</div>
        </div>
        <div class="head-tools">
          <span class="month-switch">
            <button data-action="prev-month" aria-label="上个月">${icons.chevronLeft}</button>
            <span class="month-label">${monthLabel(month)}</span>
            <button data-action="next-month" aria-label="下个月" ${isCurrent ? 'disabled' : ''}>${icons.chevronRight}</button>
          </span>
          ${isCurrent ? '' : `<button class="month-back" data-action="this-month">回到本月</button>`}
        </div>
      </header>
      ${summaryTiles(s)}
      <div class="stats-split">
        ${breakdownCard(s)}
        ${trendCard(s)}
      </div>
      <div class="stats-split">
        ${dailyCard(s)}
        ${heatmapCard(s)}
      </div>
      <div style="margin-top:12px">${rankCard(s)}</div>
      <div style="height:12px"></div>
    `;
  }

  function render() {
    el.innerHTML = html();
  }

  return { el, render };
}
