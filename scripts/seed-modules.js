// 11/12/2026: module tuy chon dang bat cho cac script seed. Trong container demo-seed lay tu ECAP_MODULES (compose
// truyen cung gia tri voi Gateway); chay tay khong dat bien thi coi nhu bat het. Quy tac giong parseEnabledModules()
// (packages/common-dto/src/constants/modules.constant.ts): payroll can hrm.
const ALL_MODULES = ['crm', 'inventory', 'hrm', 'payroll', 'accounting'];
const raw = process.env.ECAP_MODULES;
const names = new Set((raw === undefined ? ALL_MODULES.join(',') : raw).split(',').map((s) => s.trim().toLowerCase()));

function moduleEnabled(name) {
  return names.has(name) && (name !== 'payroll' || names.has('hrm'));
}

module.exports = { moduleEnabled };
