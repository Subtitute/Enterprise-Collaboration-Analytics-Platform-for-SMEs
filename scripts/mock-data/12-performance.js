// 29/11/2026: kich ban 12 - so do hieu nang tren he thong dang chay, CHI DOC (khong ghi du lieu nao).
// (1) Thoi gian phan hoi cac API chinh qua Gateway: moi endpoint goi tuan tu N lan (sau 3 lan khoi dong),
//     tinh p50/p95/max - moi service nghiep vu it nhat 1 endpoint, kem dang nhap (bcrypt) va phat hien bat
//     thuong (Isolation Forest, nang nhat).
// (2) Thoi gian tai dashboard tren trinh duyet that (Playwright): tu luc mo trang toi khi request /api/v1/
//     cuoi cung tra ve, so voi yeu cau phi chuc nang "dashboard tai KPI duoi 2 giay".
// Gateway gioi han 300 request/phut/nguoi dung nen cac lan goi cach nhau toi thieu 300 ms - kich ban nay
// khong do thong luong (request/giay). Ket qua: Doc/Mock_data.md muc 4.12 va muc ket qua lan chay.
// Chay: node scripts/mock-data/12-performance.js [N=30]
const path = require('path');
const { ACCOUNTS, api, loginRaw, sleep, check, summary } = require('./lib');
const { chromium } = require(require.resolve('@playwright/test', { paths: [path.join(__dirname, '../../e2e')] }));
const WEB = process.env.ECAP_WEB_URL || 'http://localhost';
const N = Number(process.argv[2]) || 30;
const WARMUP = 3;
const GAP_MS = 300;
const DASHBOARD_RUNS = 6;

// [vai tro, service, phuong thuc, duong dan, so lan]
const ENDPOINTS = [
  ['admin', 'iam', 'GET', '/users?limit=100', N],
  ['admin', 'analytics', 'GET', '/analytics/summary?range=30d', N],
  ['admin', 'analytics', 'GET', '/analytics/task-trend?range=30d', N],
  ['manager', 'project-task', 'GET', '/projects?limit=20', N],
  ['manager', 'project-task', 'GET', '/tasks?limit=50', N],
  ['manager', 'document', 'GET', '/files?limit=20', N],
  ['manager', 'crm', 'GET', '/customers?limit=20', N],
  ['manager', 'inventory', 'GET', '/products?limit=20', N],
  ['employee', 'hrm', 'GET', '/leave-requests/me/balance', N],
  ['employee', 'hrm', 'GET', '/attendance/me?limit=5', N],
  ['employee', 'notification', 'GET', '/notifications?limit=20', N],
  ['employee', 'messaging', 'GET', '/conversations?limit=100', N],
  ['employee', 'ml', 'GET', '/ml/face/enrollment', N],
  ['manager', 'ml', 'POST', '/ml/anomalies?range=30d', 5],
];

function stats(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const at = (p) => s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)];
  return { n: s.length, p50: at(0.5), p95: at(0.95), max: s[s.length - 1] };
}

async function paced(fn) {
  const t = Date.now();
  const r = await fn();
  const wait = GAP_MS - (Date.now() - t);
  if (wait > 0) await sleep(wait);
  return r;
}

async function measure(fn, n) {
  const times = [];
  let bad = 0;
  for (let i = 0; i < WARMUP + n; i++) {
    const r = await paced(fn);
    if (i < WARMUP) continue;
    times.push(r.ms);
    if (r.status >= 400) bad++;
  }
  return { ...stats(times), bad };
}

const row = (cols) => console.log(cols.map((c, i) => String(c).padEnd([14, 34, 4, 7, 7, 7][i] || 8)).join(' '));

async function browserLogin(page, who) {
  await page.goto(`${WEB}/login`, { waitUntil: 'domcontentloaded' });
  await page.fill('input[type=email]', ACCOUNTS[who][0]);
  await page.fill('input[autocomplete=current-password]', ACCOUNTS[who][1]);
  await page.click('button[type=submit]');
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 30000 });
}

/** Mo /dashboard `runs` lan (moi lan tai lai ca trang), do toi luc request /api/v1/ cuoi cung tra ve. */
async function dashboardLoads(browser, who, runs) {
  const ctx = await browser.newContext({ locale: 'vi-VN' });
  const page = await ctx.newPage();
  const net = { inflight: 0, last: 0, count: 0, errors: [], slowest: null };
  const isApi = (r) => r.url().includes('/api/v1/');
  page.on('request', (r) => { if (isApi(r)) { net.inflight++; net.count++; } });
  const done = (r) => {
    if (!isApi(r)) return;
    net.inflight--;
    net.last = Date.now();
    // timing(): startTime la moc thoi gian tuyet doi, responseEnd tinh bang ms KE TU startTime.
    const ms = Math.max(0, Math.round(r.timing().responseEnd));
    if (!net.slowest || ms > net.slowest.ms) net.slowest = { ms, url: r.url().split('/api/v1')[1] };
  };
  page.on('requestfinished', done);
  page.on('requestfailed', done);
  page.on('response', (r) => { if (isApi(r) && (r.status() >= 500 || r.status() === 429)) net.errors.push(`${r.status()} ${r.url()}`); });
  const waitQuiet = async () => {
    const start = Date.now();
    while (Date.now() - start < 20000) {
      await sleep(100);
      if (net.inflight <= 0 && Date.now() - net.last >= 1000) return true;
    }
    return false;
  };

  await browserLogin(page, who);
  await waitQuiet();
  const times = [];
  for (let i = 0; i < runs; i++) {
    net.count = 0;
    net.slowest = null;
    const t0 = Date.now();
    net.last = t0;
    await page.goto(`${WEB}/dashboard`, { waitUntil: 'domcontentloaded' });
    const quiet = await waitQuiet();
    times.push(net.last - t0);
    console.log(`  ${who} lan ${i + 1}: ${net.last - t0} ms, ${net.count} request API${quiet ? '' : ' (QUA 20s)'}, cham nhat ${net.slowest ? `${net.slowest.url} ${net.slowest.ms} ms` : '-'}`);
  }
  await ctx.close();
  const sorted = [...times].sort((a, b) => a - b);
  return { times, median: sorted[Math.floor((sorted.length - 1) / 2)], max: sorted[sorted.length - 1], errors: net.errors };
}

(async () => {
  let browser;
  try {
    // Quy mo du lieu dang do (to chuc demo).
    const meta = async (who, p) => ((await api(who, 'GET', p)).data || {}).meta || {};
    const [users, projects, tasks] = await Promise.all([meta('admin', '/users?limit=1'), meta('admin', '/projects?limit=1'), meta('admin', '/tasks?limit=1')]);
    console.log(`Du lieu: ${users.total ?? '?'} nguoi dung, ${projects.total ?? '?'} du an, ${tasks.total ?? '?'} cong viec\n`);

    console.log('1. Thoi gian phan hoi API qua Gateway (ms)');
    row(['service', 'endpoint', 'n', 'p50', 'p95', 'max']);
    for (const [who, service, method, p, n] of ENDPOINTS) {
      const r = await measure(() => api(who, method, p, method === 'POST' ? {} : undefined), n);
      row([service, `${method} ${p}`, r.n, r.p50, r.p95, r.max]);
      check(`${method} ${p} khong co phan hoi loi`, r.bad === 0, `${r.bad}/${r.n} loi`);
    }
    const [email, password] = ACCOUNTS.employee;
    const lg = await measure(() => loginRaw(email, password), 10);
    row(['iam', 'POST /auth/login', lg.n, lg.p50, lg.p95, lg.max]);
    check('POST /auth/login khong co phan hoi loi', lg.bad === 0, `${lg.bad}/${lg.n} loi`);

    // Doi het cua so gioi han 60 giay cua Gateway truoc khi trinh duyet goi API.
    await sleep(60000);
    console.log('\n2. Thoi gian tai dashboard tren trinh duyet (ms)');
    browser = await chromium.launch();
    for (const who of ['admin', 'employee']) {
      const d = await dashboardLoads(browser, who, DASHBOARD_RUNS);
      console.log(`  ${who}: lan dau ${d.times[0]} ms, trung vi ${d.median} ms, max ${d.max} ms`);
      check(`dashboard ${who}: trung vi < 2000 ms`, d.median < 2000, `${d.median} ms`);
      check(`dashboard ${who}: khong co phan hoi 5xx/429`, d.errors.length === 0, d.errors.slice(0, 3).join(' | '));
    }
  } catch (e) {
    check('ngoai le', false, e.stack);
  } finally {
    if (browser) await browser.close();
    summary();
  }
})();
