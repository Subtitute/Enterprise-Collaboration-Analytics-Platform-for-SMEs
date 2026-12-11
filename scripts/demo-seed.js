// 08/12/2026: buoc seed 1 lan cua che do demo - service "demo-seed" (profile demo) trong infra/docker-compose.yml,
// bat bang infra/.env.demo. Chay lan luot seed.js -> seed-inventory.js -> seed-attendance.js roi ghi dau DONE vao
// volume rieng cua project demo, cac lan `up` sau bo qua. Lan truoc loi giua chung thi khong co dau -> chay lai
// (cac script idempotent theo ten to chuc/phong ban/du an/email).
// Chay tay ngoai Docker: node scripts/demo-seed.js (dat DEMO_SEED_MARKER neu khong co thu muc /state).
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

// 10/12/2026: gop CSDL - database moi cua ban demo trong nen dau cu (demo-seed.done, ghi luc con 11 container
// CSDL) khong con dung; doi ten dau de lan `up` dau tien sau khi doi seed lai, khong phai xoa volume demo-seed-state.
const MARKER = process.env.DEMO_SEED_MARKER || '/state/demo-seed-v2.done';
const STEPS = ['seed.js', 'seed-inventory.js', 'seed-attendance.js'];

if (fs.existsSync(MARKER)) {
  console.log(`Du lieu demo da co tu ${fs.readFileSync(MARKER, 'utf8').trim()} - bo qua.`);
  process.exit(0);
}

for (const step of STEPS) {
  console.log(`\n=== ${step} ===`);
  const result = spawnSync(process.execPath, [path.join(__dirname, step)], { stdio: 'inherit' });
  if (result.status !== 0) {
    console.error(`Seed demo dung o ${step} (ma thoat ${result.status}). Chay lai: docker compose ... up demo-seed`);
    process.exit(result.status ?? 1);
  }
}

fs.mkdirSync(path.dirname(MARKER), { recursive: true });
fs.writeFileSync(MARKER, new Date().toISOString());
console.log('\nSeed demo hoan tat. Dang nhap: admin@demo-sme.vn / Password123!');
