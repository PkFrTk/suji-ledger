import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, createEntry, createRecurring } from '../js/model.js';
import { exportCSV, parseCsv, parseImport, parseMoney, exportICS } from '../js/transfer.js';

const ALIPAY_CSV = `\uFEFF支付宝交易记录明细查询
账号:[test@example.com]
起始日期:[2026-11-01 00:00:00]    终止日期:[2026-11-30 23:59:59]
---------------------------------交易记录明细列表------------------------------------
交易创建时间,交易分类,交易对方,商品说明,收/支,金额,收/付款方式,交易状态,交易订单号,商家订单号,备注
2026-11-01 12:30:22,餐饮美食,瑞幸咖啡,生椰拿铁,支出,18.00,余额宝,交易成功,20261101001,,
2026-11-02 08:05:10,交通出行,滴滴出行,快车,支出,26.50,花呗,交易成功,20261102002,,
2026-11-10 09:00:00,转账红包,公司,工资,收入,18500.00,招商银行储蓄卡,交易成功,20261110003,,
2026-11-11 20:00:00,其他,某店,退款,不计收支,30.00,余额宝,退款成功,20261111004,,
2026-11-12 19:00:00,购物,优衣库,卫衣,支出,199.00,余额宝,交易成功,20261112005,,
`;

const WECHAT_CSV = `\uFEFF微信支付账单明细,,,,,,,,
微信昵称：[测试],,,,,,,,
起始时间：[2026-11-01 00:00:00],,,,,,,,
交易时间,交易类型,交易对方,商品,收/支,金额(元),支付方式,当前状态,交易单号,商户单号,备注
2026-11-03 21:00:00,商户消费,美团,外卖,支出,¥45.80,零钱,支付成功,1001,,,
2026-11-04 09:00:00,转账,朋友,还款,收入,¥200.00,零钱,已存入零钱,1002,,,
`;

const GENERIC_CSV = `日期,时间,类型,分类,账户,目标账户,金额,备注,标签
2026-11-05,12:00,支出,餐饮,支付宝,,32.00,麻辣烫,
2026-11-06,09:00,收入,工资,招商银行·储蓄卡,,18500.00,月薪,
`;

test('parseMoney 兼容货币符号与千分位', () => {
  assert.equal(parseMoney('¥1,234.50'), 1234.5);
  assert.equal(parseMoney('45.80元'), 45.8);
  assert.equal(parseMoney('-30'), 30);
  assert.equal(parseMoney('abc'), null);
});

test('parseCsv 处理 BOM/引号/CRLF', () => {
  const rows = parseCsv('\uFEFFa,b\r\n"x,1","y""2"\r\n');
  assert.deepEqual(rows, [
    ['a', 'b'],
    ['x,1', 'y"2'],
  ]);
});

test('支付宝 CSV：跳过不计收支，自动映射账户与分类', () => {
  const state = createInitialState();
  const { entries, stats } = parseImport(ALIPAY_CSV, state);
  assert.equal(stats.format, '支付宝');
  assert.equal(entries.length, 4);
  assert.equal(stats.skipped, 1);
  assert.equal(stats.income, 18500);
  assert.equal(entries[0].type, 'expense');
  assert.equal(entries[0].categoryId, 'cat_food');
  assert.equal(entries[0].accountId, 'acc_alipay');
  assert.equal(entries[0].note, '瑞幸咖啡 · 生椰拿铁');
  const salary = entries.find((e) => e.type === 'income');
  assert.equal(salary.categoryId, 'cat_salary');
  assert.equal(salary.accountId, 'acc_cmb');
  assert.equal(entries[1].accountId, 'acc_credit'); // 花呗 → 信用卡
});

test('微信 CSV：¥ 金额与收入识别', () => {
  const state = createInitialState();
  const { entries, stats } = parseImport(WECHAT_CSV, state);
  assert.equal(stats.format, '微信/其他');
  assert.equal(entries.length, 2);
  assert.equal(entries[0].amount, 45.8);
  assert.equal(entries[0].accountId, 'acc_wechat');
  assert.equal(entries[1].type, 'income');
});

test('素记导出 CSV 可再导入', () => {
  const state = createInitialState();
  state.entries = [
    createEntry({ type: 'expense', amount: 32, categoryId: 'cat_food', accountId: 'acc_alipay', date: '2026-11-05', time: '12:00', note: '麻辣烫' }),
    createEntry({ type: 'income', amount: 18500, categoryId: 'cat_salary', accountId: 'acc_cmb', date: '2026-11-06', time: '09:00', note: '月薪' }),
  ];
  const csv = exportCSV(state);
  const { entries, stats } = parseImport(csv, state);
  assert.equal(stats.format, '素记 CSV');
  assert.equal(entries.length, 2);
  assert.equal(entries[0].categoryId, 'cat_food');
  assert.equal(entries[0].accountId, 'acc_alipay');
  assert.equal(entries[1].type, 'income');
});

test('ICS 日历：周期账单 + 信用卡还款日', () => {
  const state = createInitialState();
  state.recurring = [
    createRecurring({ name: '房租', type: 'expense', amount: 4200, categoryId: 'cat_housing', accountId: 'acc_cmb', freq: 'monthly', nextDate: '2026-12-05' }),
    createRecurring({ name: '会员,续费', type: 'expense', amount: 25, categoryId: 'cat_fun', accountId: 'acc_alipay', freq: 'monthly', nextDate: '2026-12-01' }),
  ];
  const ics = exportICS(state, { months: 12, today: '2026-11-29' });
  assert.ok(ics.startsWith('BEGIN:VCALENDAR'));
  assert.ok(ics.trimEnd().endsWith('END:VCALENDAR'));
  assert.ok(ics.includes('SUMMARY:支出 · 房租'));
  assert.ok(ics.includes('会员\\,续费'), '逗号需要转义');
  assert.ok(ics.includes('招商银行·信用卡 · 还款日'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261205'));
  const events = (ics.match(/BEGIN:VEVENT/g) || []).length;
  assert.ok(events >= 24, `事件数 ${events}`);
});

test('信用卡额度字段会被保留', () => {
  const state = createInitialState();
  const credit = state.accounts.find((a) => a.id === 'acc_credit');
  assert.equal(credit.creditLimit, 20000);
  assert.equal(credit.repayDay, 20);
  assert.equal(credit.billDay, 5);
});
