/** Trang thai yeu cau nghi phep (HRM-lite) - Technical_Spec.md muc 17. */
export enum LeaveRequestStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  // 10/12/2026: nguoi nop tu huy (truoc day luu thanh REJECTED kem ghi chu).
  CANCELLED = 'CANCELLED',
}
