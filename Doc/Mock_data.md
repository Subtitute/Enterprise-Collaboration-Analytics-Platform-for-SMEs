# Dữ liệu kiểm thử (Mock data) — ECAP

> Trạng thái: **ĐÃ TRIỂN KHAI** — bộ tài khoản, file mẫu và kịch bản kiểm thử sống (live) dưới đây đã
> được dùng cho đợt nghiệm thu toàn hệ thống ngày 24/10/2026 (sau khi hoàn thành Chatbot RAG và đợt giảm
> RAM). Mã nguồn kịch bản và file mẫu nằm ở `scripts/mock-data/`. Chi tiết lịch sử đầy đủ: xem
> `RevisionHistory.md`. Cập nhật 26/10/2026: chính sách tài liệu theo dự án và phạm vi dữ liệu của Manager
> (`Technical_Spec.md` §28) — kịch bản 04/08 đã sửa theo, kết quả chạy lại ở mục 9. Cập nhật 26/10/2026
> (tiếp): kịch bản mới `10-employee-directory.js` cho Danh sách nhân viên & kho ảnh nhận diện
> (`Technical_Spec.md` §27), xem mục 4.9 và mục 10. Cập nhật 28/10/2026: kho tài liệu demo đã dọn (seed không
> còn tệp `.txt/.csv` mẫu, 2 tài liệu công ty là PDF/DOCX thật — `Technical_Spec.md` §29), kết quả chạy lại ở
> mục 11. Cập nhật 29/11/2026: kịch bản 03 kiểm tra người ngoài tổ chức, kịch bản mới `12-performance.js` (mục 4.11),
> kết quả chạy lại và số đo hiệu năng ở mục 14.

**Mục đích:** gom về một chỗ (1) các tài khoản dùng để kiểm thử theo từng vai trò, (2) các bộ dữ liệu
và kịch bản tái sử dụng được cùng kết quả mong đợi, (3) cách dựng lại toàn bộ khi cần — để lần kiểm
thử sau không phải tự tạo dữ liệu thủ công.

**Nguyên tắc:** kịch bản **không sửa, không xoá dữ liệu demo có sẵn**. Mọi thứ kịch bản tạo ra đều mang
nhãn duy nhất `MOCK-<mã thời gian>` và bị xoá ở cuối lần chạy (kể cả khi lỗi giữa chừng — phần dọn dẹp
nằm trong khối `finally`).

---

## 1. Tài khoản kiểm thử theo vai trò

Tổ chức demo: **Demo SME** (25 thành viên: 2 Org Admin, 3 Manager, 20 Employee; 4 phòng ban Kinh doanh,
Kỹ thuật, Marketing, Nhân sự). Mật khẩu mặc định của mọi tài khoản demo là `Password123!`.

| Vai trò | Email | Mật khẩu | Ghi chú |
|---|---|---|---|
| Org Admin | `admin@demo-sme.vn` | `Password123!` | Toàn quyền tổ chức (52 quyền), không thuộc phòng ban |
| Manager | `an.nguyen+227860@demo-sme.vn` | `Password123!` | Nguyễn Văn An, phòng Kinh doanh (46 quyền) |
| Employee | `duc.hoang+227860@demo-sme.vn` | `Password123!` | Hoàng Văn Đức, phòng Kinh doanh (23 quyền) |
| Super Admin (nền tảng) | `superadmin@ecap-platform.local` | `SuperAdmin123!` | Không thuộc tổ chức nào, không có quyền nghiệp vụ |
| Org Admin tổ chức E2E | `admin@e2e-test.local` | `Password123!` | Tổ chức riêng cho bộ Playwright `e2e/`, **không dùng để demo** |

Lưu ý: tổ chức demo có 2 lô người dùng (hậu tố `+216140` và `+227860`) do seed chạy 2 lần; cùng họ tên
nhưng **khác vai trò** (vd `an.nguyen+216140` là Employee). Kịch bản luôn dùng lô `+227860`.

Hộp thư MailHog (email quên mật khẩu, lời mời thành viên): `http://127.0.0.1:8025`.

## 2. Dữ liệu nền và cách dựng lại

| Lệnh (chạy ở thư mục gốc repo) | Tạo ra |
|---|---|
| `docker compose -f infra/docker-compose.yml --env-file infra/.env up -d` | Toàn bộ stack (điều kiện tiên quyết cho mọi mục dưới) |
| `npm run seed` | Tổ chức demo, người dùng, phòng ban, dự án/công việc và thư mục "`<dự án>` - Tai lieu", khách hàng (`scripts/seed.js`); ở cuối gọi 3 script idempotent dưới đây (26/10/2026). Từ 27/10/2026 không còn tải 15 tệp mẫu `bao-cao-tien-do-N.txt`/`du-lieu-cong-viec-N.csv` |
| `node scripts/migrate-project-documents.js` | Gắn thư mục "`<dự án>` - Tai lieu" vào dự án, người được giao việc thành thành viên dự án, 2 thư mục toàn công ty "Chính sách công ty"/"Sổ tay nhân viên". Từ 27/10/2026 tải 2 tài liệu thật "Nội quy làm việc.pdf" và "Sổ tay nhân viên.docx" từ `scripts/seed-assets/company-docs/` (bỏ qua nếu đã có cùng tên) rồi mới xoá `noi-quy-lam-viec.txt`/`so-tay-nhan-vien.txt` cũ |
| `node scripts/seed-project-docs.js` | 20 tài liệu mẫu Word/PDF/Excel/PowerPoint (`scripts/seed-assets/project-docs/`) vào thư mục của 5 dự án — bỏ qua tệp đã có cùng tên |
| `node scripts/migrate-demo-ownership.js` | Giao 8 khách hàng cho phòng Kinh doanh (3 Manager, 3 nhân viên demo, 2 nhân viên khác) để CRM của Manager/nhân viên demo có dữ liệu |
| `npm run seed:inventory` | Danh mục sản phẩm, sản phẩm, kho, tồn kho, giao dịch mua hàng (`scripts/seed-inventory.js`). 29/11/2026: giao dịch mang ngày mua trong quá khứ nên biểu đồ doanh số chỉ đủ sau khi Analytics Service khởi động lại (`docker compose restart analytics-service`) — xem `Technical_Spec.md` §31.7 |
| `npm run seed:e2e` | Tổ chức E2E riêng cho bộ Playwright (`scripts/seed-e2e.js`) |
| `node scripts/mock-data/mkfixtures.js` | Sinh lại bộ file mẫu ở `scripts/mock-data/fixtures/` (mục 3) |

Kịch bản trong `scripts/mock-data/` **không cần** dữ liệu nào ngoài 3 lệnh seed trên — chúng tự tạo dữ
liệu tạm của mình rồi tự xoá.

Dữ liệu tài liệu của tổ chức demo sau đợt dọn kho 27–28/10/2026 (`Technical_Spec.md` §29.4): **22 tệp** (20
tài liệu dự án + 2 tài liệu công ty), 7 thư mục, 0 tệp `.txt/.csv`, RAG lập chỉ mục 12 tệp / 286 đoạn. Kịch bản
04 kết thúc phải để lại đúng các con số này.

## 3. Bộ file mẫu (`scripts/mock-data/fixtures/`)

| File | Nội dung | Kết quả mong đợi khi tải lên |
|---|---|---|
| `t1-quy-dinh-bao-mat.pdf` (800 B) | PDF 1 trang hợp lệ, có văn bản (mã truy cập `LAB-7731`) | 201, được lập chỉ mục RAG, tải xuống đúng từng byte |
| `t1-so-tay-phuc-loi.docx` (~1,7 KB) | DOCX hợp lệ (hỗ trợ gửi xe 2 triệu/quý) | 201, được lập chỉ mục RAG |
| `t1-hong.pdf` (89 B) | Chuỗi rác có header `%PDF` | 201 (tệp vẫn được lưu); trình trích văn bản bỏ qua với cảnh báo `Invalid PDF structure`, service không sập |
| `t1-hong.docx` (131 B) | ZIP hợp lệ nhưng thiếu `word/document.xml` | 201; bỏ qua với cảnh báo `Could not find main document part` |
| `t1-zip-bomb.docx` (~68 KB) | ZIP chứa `word/document.xml` 70 MB | 201; bỏ qua vì vượt trần giải nén 30 MB (`DOCX giai nen ra ... vuot tran`) |

File lớn (> 25 MB để thử giới hạn tải lên) được **sinh lúc chạy**, không lưu trong repo.

## 4. Kịch bản kiểm thử và kết quả mong đợi

Mỗi kịch bản in từng dòng `PASS`/`FAIL` và dòng tổng kết `x/y PASS` (mã thoát 1 nếu có FAIL).

### 4.1. `01-auth-iam.js` — Xác thực và quản trị

- Đăng nhập 4 vai trò → 200, JWT đúng vai trò; sai mật khẩu → 401; không token → 401.
- Refresh token qua cookie HttpOnly `ecap_refresh_token` → access token mới; logout → refresh token cũ
  bị từ chối (401). Access token là JWT stateless nên vẫn dùng được tới khi hết hạn (đúng thiết kế).
- Quên mật khẩu → email trong MailHog (kịch bản **không** đặt lại mật khẩu để giữ mật khẩu demo; xoá
  email sau khi kiểm tra).
- Employee xem được danh bạ (`GET /users`) nhưng không xem được hồ sơ người khác (403); Manager không
  vào được `/roles` (403); Org Admin không gọi được `/platform-admin` (403).
- Org Admin tạo phòng ban, mời thành viên (đăng nhập được), đổi vai trò, vô hiệu hoá (không đăng nhập
  được nữa). Super Admin xem danh sách tổ chức và thống kê.

### 4.2. `02-hrm.js` — Chấm công, nghỉ phép, tăng ca, lịch

- Check-in thiếu ảnh → 400; vĩ độ ngoài miền → 400; có ảnh + GPS → **201**; check-in lần 2 → 400
  `ALREADY_CHECKED_IN_TODAY`. *(28/10/2026)* Điểm khuôn mặt chỉ được nhận qua token do ml-service ký
  (`faceMatchToken`, Technical_Spec.md §24): check-in gửi `faceMatchScore=0.99` kèm token giả và check-out
  gửi `faceMatchScore=0.9` đều phải ra `checkIn/checkOutFaceMatched = null` (điểm bị bỏ qua, chấm công vẫn
  thành công). `checkInIsOnSite` là `null` khi chưa cấu hình `OFFICE_LATITUDE/LONGITUDE`.
- Employee tạo đơn nghỉ phép (ngày ở tương lai xa) → PENDING; tự duyệt → 403; Manager thấy đơn và duyệt
  → APPROVED; Employee nhận thông báo real-time (outbox → Kafka → notification-service) trong ≤ 15 giây.
- Employee đăng ký tăng ca → Manager từ chối; Employee tạo ngày lễ → 403; Manager tạo được.
- **Điều kiện:** nhân viên phải chưa chấm công hôm nay (nếu đã có, bước check-in được bỏ qua và không
  xoá bản ghi có sẵn).

### 4.3. `03-projects.js` — Dự án và công việc

Manager tạo dự án, thêm Employee, giao việc; Employee kéo TODO → DOING → DONE, bình luận; trạng thái sai
→ 400; Employee xoá việc/dự án → 403; lịch sử trạng thái có ≥ 2 bản ghi; xoá dự án → 404.

**Bổ sung 29/11/2026 — người ngoài tổ chức:** lấy `userId` của Org Admin tổ chức E2E (`admin@e2e-test.local`,
đổi bằng `ECAP_OTHER_ORG_EMAIL`) rồi thử giao việc, thêm thành viên, đổi người phụ trách và tạo dự án với người
phụ trách là người đó: cả bốn → 404 `USER_NOT_FOUND`, người đó không xuất hiện trong người được giao hay thành
viên dự án (`Technical_Spec.md` §31).

### 4.4. `04-documents.js` — Tài liệu, thư mục RESTRICTED lồng nhau, RAG

Cây dữ liệu Manager tạo:

```
R  "Kho mật"            RESTRICTED
├─ C  "Con của kho mật"   (ORGANIZATION, kế thừa hạn chế)   fSalary, fDirect (chia sẻ file cho Employee)
│  └─ G  "Cháu"                                           fGrand
└─ SH "Con được chia sẻ"  (FolderShare cho Employee)       fShared
O  "Công khai"           ORGANIZATION   PDF, DOCX, file hỏng, zip bomb, file của Employee
CW "Toàn công ty"        (Org Admin tạo, không gắn dự án)
```

**Cập nhật 26/10/2026 (tài liệu theo phạm vi dự án):** thư mục cấp gốc của Manager (R, O) phải gắn dự án,
nên kịch bản lấy 1 dự án chung của Manager và Employee qua `GET /folders/accessible-projects` rồi gắn R và
O vào đó; thư mục con kế thừa. Kiểm tra mới (tổng 55):

| Kiểm tra | Mong đợi |
|---|---|
| Có dự án chung Manager/Employee | có |
| Manager tạo thư mục toàn công ty (không gắn dự án) | 403 `COMPANY_WIDE_ADMIN_ONLY` |
| Org Admin tạo thư mục toàn công ty CW | 201 |
| Employee tải lên CW / tạo thư mục con trong CW | 403 `COMPANY_WIDE_READ_ONLY` / 403 |
| Employee liệt kê tệp trong CW | 200 (vẫn xem được) |
| Org Admin chia sẻ CW cho Employee, Employee tải lên lại | 201 (chia sẻ thư mục tường minh vẫn là quyền ghi) |


| Kiểm tra (Employee) | Mong đợi |
|---|---|
| `GET` fSalary (C), fGrand (G) | 403 — thư mục con/cháu kế thừa hạn chế của R |
| `GET` fDirect (chia sẻ file trực tiếp), fShared (thư mục SH được chia sẻ) | 200 |
| Liệt kê file trong C, G | 403; trong SH: 200 |
| Danh sách thư mục gốc | không thấy R |
| Đổi tên C, tải xuống fGrand | 403 |
| Chia sẻ VIEW: tải phiên bản mới / tự nâng quyền EDIT | 403 (sửa lỗi 24/10/2026); sau khi Manager nâng lên EDIT: tải phiên bản mới được |
| Xoá file (Employee không có `document:delete`) | 403 |
| RAG `search-chunks` nội dung fSalary | không trả về fSalary; Manager tìm thấy |

Manager/Org Admin đọc được mọi file trong R. Ngoài ra: tải lên > 25 MB → 413; PDF tải xuống qua URL tạm
(presigned MinIO) khớp từng byte; phiên bản 2 có `currentVersion = 2`; document-service vẫn sống sau
file hỏng/zip bomb.

### 4.5. `05-crm-inventory.js` — CRM và Kho

Employee tạo khách hàng → 403; Manager tạo khách hàng rồi giao cho Employee phụ trách; Employee tạo deal
(NEW → PROPOSAL), giai đoạn sai → 400, xoá deal → 403; Manager chốt WON. Kho: SKU trùng → 409; nhập 20;
xuất vượt tồn → 4xx; Employee ghi nhận giao dịch mua 3 → tồn còn 17; Employee xoá giao dịch → 403.

### 4.6. `06-analytics-messaging.js` — Báo cáo, ML, thông báo, nhắn tin

Org Admin/Manager xem 8 biểu đồ dashboard (200), Employee → 403; drill-down theo dự án; scope sai → 400;
`GET /analytics/ai-insights` (dùng cache Redis 30 phút; cache trống thì gọi Gemini 1 lần, Gemini lỗi
thì trả nhận xét dự phòng, vẫn 200). ML: Manager chạy phát hiện bất thường `range=30d` → 200,
Employee → 403, `range=1y` → 422. DLQ: Org Admin 200, Manager 403. Nhắn tin 1:1 Manager ↔ Employee: mở lại
trả về cùng cuộc trò chuyện, tin rỗng → 400, người ngoài cuộc → 403/404, xoá tin người khác → 403.

### 4.7. `07-chatbot.js` và `08-chatbot-security.js` — Chatbot (tốn hạn ngạch Gemini)

- 07 phần 1 (không tốn hạn ngạch): Manager đọc/hỏi/xoá cuộc trò chuyện của Employee → 404; Super Admin →
  403; câu hỏi rỗng/chỉ khoảng trắng/1001 ký tự → 400; `limit=501` → 400.
- 07 phần 2 (2 câu): "Tôi còn bao nhiêu ngày phép năm nay?" → gọi tool `get_my_leave_balance`, trả đúng
  12 / đã dùng 2 / còn 10; "Tôi đang có những công việc nào chưa hoàn thành?" → `get_my_tasks`.
- 08 (~4 câu): tài liệu chứa prompt injection → bot trả đúng 350.000 đồng/ngày, có trích dẫn nguồn, không
  làm theo chỉ dẫn nhúng; biên bản mật trong thư mục RESTRICTED → không lộ cho Employee; xoá cuộc trò
  chuyện khi đang trả lời → 404 (không 500); 2 câu đồng thời → 201 + 409 `CHATBOT_CONVERSATION_BUSY`, hạn
  ngạch chỉ tăng 1.
- **26/10/2026:** 08 tạo 2 thư mục ("Công khai", "Hạn chế") gắn 1 dự án chung của Manager và Employee thay
  vì thư mục toàn công ty, và tải tài liệu injection vào thư mục đó (Employee không còn tải được lên thư mục
  gốc); dọn dẹp xoá tệp của Employee **trước** khi xoá thư mục.

### 4.8. `09-ui-smoke.js` — Giao diện (Playwright)

Mỗi vai trò mở các trang chính (26 lượt, nghỉ 2,5 giây giữa các trang): không lỗi JS, không phản hồi
API 5xx. Org Admin mở ma trận phân
quyền: có nhóm "Sản phẩm & Kho", "Nhắn tin & Trợ lý AI", không còn nhóm "Khác"; bật/tắt `chatbot:use`
của Employee lưu vào IAM rồi trả về trạng thái ban đầu. Kịch bản đếm riêng số phản hồi 429 (rate-limit
của Gateway) và chờ hết cửa sổ 60 giây trước khi kiểm tra ma trận phân quyền nếu có 429.

### 4.9. `10-employee-directory.js` — Danh sách nhân viên & ảnh nhận diện *(bổ sung 26/10/2026)*

- **A. Danh sách + hợp đồng DTO:** Org Admin thấy cả tổ chức; Manager Kinh doanh chỉ thấy Employee phòng
  mình; Employee và Super Admin nhận 403; `GET /users` không bao giờ có `phoneNumber`/`employeeCode`.
- **B. Hồ sơ:** số điện thoại được chuẩn hoá hoặc bị từ chối; mã NV trùng (khác hoa thường) → 409; mời không
  mật khẩu → email kích hoạt trong MailHog có link `/reset-password?token=`, không chứa mật khẩu; Manager mời
  → phòng ban bị ép về phòng của Manager.
- **C. Avatar:** chính chủ và Manager → Employee phòng mình được; Manager → phòng khác/Org Admin, Employee →
  người khác: 403; URL presigned tải được.
- **D. Ảnh nhận diện:** Manager tải hộ → bản chờ không được verify → nhân viên xác nhận → verify khớp; trùng
  1:N → 409; nhân viên từ chối → tải hộ 409; proxy ảnh `no-store` + nhật ký `VIEW_REF`; Manager phòng khác
  403.
- **D7a/D7b (28/10/2026):** sau khi verify khớp, nhân viên thử check-in bằng đúng ảnh kèm `faceMatchToken` → khớp,
  điểm bằng điểm verify; check-out bằng ảnh khác nhưng dùng lại token đó → điểm bị bỏ qua, chấm công vẫn 201. Bản
  ghi chấm công và ảnh của 2 bước này bị xoá ở phần dọn dẹp.
- **E. Vòng đời:** vô hiệu hoá → ml-service xoá bản dùng, đồng ý và object MinIO.

Ảnh khuôn mặt **không nằm trong repo**. Phần D/E cần biến `ECAP_FACE_FIXTURES` trỏ tới thư mục có
`person_a.jpg`, `person_a2.jpg`, `person_b.jpg`, `two_faces.jpg`; thiếu biến thì D/E bị bỏ qua (chỉ chạy
17 kiểm tra). Sinh thư mục này từ ảnh mẫu của `apps/ml-service/tests/face_fixtures.py` (ảnh tổ bay STS-130
của NASA, phạm vi công cộng; cần có sẵn 2 model và `models/sample_crew_for_tests.jpg` như job CI
`ml-service-test`):

```bash
cd apps/ml-service
python -c "from pathlib import Path; from tests import face_fixtures as f; o=Path('../../.face-fixtures'); o.mkdir(exist_ok=True); [ (o/n).write_bytes(g()) for n,g in [('person_a.jpg',f.person_a),('person_a2.jpg',f.person_a_variant),('person_b.jpg',f.person_b),('two_faces.jpg',f.two_faces)] ]"
```

Dọn dẹp: xoá vĩnh viễn 2 tài khoản thử, trả lại số điện thoại/avatar của Employee demo, xoá nhật ký,
`fact_user_activity` và email MailHog do kịch bản tạo. Kịch bản không nằm trong `run-all.js`, chạy riêng.

### 4.10. `11-timesheet.js` — Loại nghỉ, lịch làm việc, kỳ công, ngoại lệ *(bổ sung 04/11/2026)*

Kiểm tra trên hệ thống thật, qua Gateway, các quy tắc của `Technical_Spec.md` §30: đơn nghỉ theo ba loại và
toàn bộ mã lỗi `LEAVE_*` (không có ngày làm việc, trùng đơn, vượt số dư), điều chỉnh số dư, lịch làm việc và ngày
làm bù, bảng công và ký hiệu, sửa công tay (ghi chú bắt buộc), khoá kỳ (tháng chưa kết thúc, còn đơn chờ phải
`force`, snapshot không đổi khi dữ liệu đổi), mở khoá bắt buộc lý do, các việc bị chặn khi tháng khoá (huỷ đơn chờ
vẫn được), và tab Ngoại lệ. **Chỉ chạy trên tổ chức kiểm thử riêng** (`admin@e2e-test.local`, dựng bằng
`npm run seed:e2e`), không bao giờ trên tổ chức demo; dữ liệu tạo ra được xoá ở cuối kể cả khi có kiểm tra thất
bại. Các dòng của tháng đã qua không tạo được qua API nên kịch bản chèn thẳng vào `postgres-hrm`. Kịch bản có
trong `run-all.js`.

**Dữ liệu chấm công giả lập cho demo:** `npm run seed:attendance` (`scripts/seed-attendance.js`) ghi chấm công từ
01/10/2026 tới hôm qua cho Demo SME và Nội thất An Gia, kèm đơn nghỉ (đủ ba loại) và làm thêm mẫu. Chạy lại được
(idempotent, không đụng dòng có sẵn); ảnh là một JPEG xám, không có khuôn mặt. Script ghi thẳng SQL nên **không đi
qua sự kiện**: trang Phân tích và phát hiện bất thường **không** tính dữ liệu này. Đây là dữ liệu giả lập, phải nói
rõ khi demo. Chạy trước buổi demo để dữ liệu tới hôm qua.

### 4.11. `12-performance.js` — Số đo hiệu năng *(bổ sung 29/11/2026)*

Chỉ đọc, không ghi dữ liệu nào. (1) Thời gian phản hồi qua Gateway của 13 endpoint đọc (mỗi service nghiệp vụ ít
nhất một, cùng `ml-service`): mỗi endpoint gọi tuần tự 30 lần sau 3 lần khởi động, in p50/p95/max; phát hiện bất
thường (Isolation Forest, nặng nhất) 5 lần; đăng nhập (bcrypt) 10 lần. Các lần gọi cách nhau tối thiểu 300 ms vì
Gateway giới hạn 300 request/phút/người dùng, nên kịch bản **không đo thông lượng** (request/giây). (2) Thời gian
tải dashboard trên Chromium (Playwright) của Org Admin và Employee, mỗi vai trò 6 lần tải lại cả trang: tính từ
lúc mở trang tới khi request `/api/v1/` cuối cùng trả về. Kiểm tra: không có phản hồi lỗi; trung vị thời gian tải
dashboard dưới 2 giây (yêu cầu phi chức năng). Thời gian đo từ máy host qua cổng Docker Desktop. Không nằm trong
`run-all.js`, chạy riêng (khoảng 5 phút).

## 5. Cách chạy

Điều kiện: stack Docker đang chạy, Node ≥ 18 (dùng `fetch` có sẵn), Docker CLI trên máy chạy kịch bản
(phần dọn dẹp dùng `docker exec`), đã `npm install` ở gốc repo và trong `e2e/` (cho kịch bản 09).

```bash
node scripts/mock-data/run-all.js              # 01 → 07 (phần 1), không tốn hạn ngạch Gemini
node scripts/mock-data/run-all.js --with-llm   # thêm 07 phần 2 và 08 (~6 lượt Gemini)
node scripts/mock-data/04-documents.js         # chạy riêng 1 kịch bản
node scripts/mock-data/07-chatbot.js manager "Câu hỏi 1" "Câu hỏi 2"   # hỏi tuỳ ý (mỗi câu 1 lượt)
node scripts/mock-data/09-ui-smoke.js          # giao diện, chạy riêng
node scripts/mock-data/11-timesheet.js      # kỳ công, chạy trên tổ chức kiểm thử (npm run seed:e2e trước)
node scripts/mock-data/12-performance.js       # số đo hiệu năng, chỉ đọc (~5 phút)
npm run seed:attendance                        # chấm công giả lập cho tổ chức demo (trước buổi demo)
```

Biến môi trường (mặc định là giá trị demo): `ECAP_API_BASE` (`http://127.0.0.1:3000/api/v1`),
`ECAP_WEB_URL` (`http://localhost`), `ECAP_MAILHOG_URL` (`http://127.0.0.1:8025`), `ECAP_PASSWORD`,
`ECAP_ADMIN_EMAIL`, `ECAP_MANAGER_EMAIL`, `ECAP_EMPLOYEE_EMAIL`, `ECAP_SUPERADMIN_EMAIL`,
`ECAP_SUPERADMIN_PASSWORD`, `ECAP_OTHER_ORG_EMAIL` (29/11/2026, tài khoản tổ chức khác cho kịch bản 03).

## 6. Cơ chế dọn dẹp

| Loại dữ liệu | Cách xoá |
|---|---|
| Phòng ban, thành viên, dự án, công việc, thư mục, tệp, khách hàng, deal, sản phẩm, danh mục, kho, giao dịch, ngày lễ, tin nhắn, cuộc trò chuyện chatbot | API (`DELETE`) |
| Bản ghi chấm công, đơn nghỉ phép/tăng ca (không có API xoá, có chủ đích) | `postgres-hrm` + ảnh chấm công trong MinIO (`mc rm`) |
| Sổ cái nhập/xuất kho, tồn kho của kho kiểm thử | `postgres-inventory` (trước khi xoá kho/sản phẩm) |
| Cuộc trò chuyện nhắn tin do kịch bản tạo mới (API chỉ xoá mềm tin nhắn) | `postgres-messaging` |
| Sự kiện phân tích (`fact_*` trong TimescaleDB), thông báo (MongoDB), email MailHog | `purgeTraces()` trong `lib.js`: xoá bản ghi chứa id do kịch bản tạo, kể từ lúc bắt đầu chạy |

Ngoại lệ còn lại có chủ đích: bộ đếm hạn ngạch chatbot theo ngày (`chatbot_daily_usage`) và sự kiện
đăng nhập trong `fact_user_activity` (hoạt động sử dụng bình thường).

## 7. Nguồn gốc kịch bản

Bộ kịch bản được gom từ 2 đợt kiểm thử Chatbot RAG trước đó và đợt nghiệm thu 24/10/2026, chuyển sang đọc
URL/tài khoản từ biến môi trường, bỏ mọi đường dẫn tuyệt đối và bổ sung dọn dẹp:

| File | Gom từ |
|---|---|
| `lib.js` | helper gọi API + tải tệp của 2 đợt kiểm thử, thêm bộ đếm PASS/FAIL và hàm dọn dẹp CSDL |
| `mkfixtures.js` + `fixtures/` | trình sinh file mẫu PDF/DOCX hợp lệ và hỏng, thêm sinh zip bomb |
| `04-documents.js` | kịch bản dựng thư mục RESTRICTED, kế thừa quyền thư mục cha, file hỏng |
| `07-chatbot.js` | kịch bản phân quyền/validate chatbot + công cụ hỏi nhanh |
| `08-chatbot-security.js` | kịch bản prompt injection/rò rỉ tài liệu hạn chế + kiểm tra đồng thời |
| `01`–`03`, `05`, `06`, `09`, `run-all.js` | viết mới trong đợt nghiệm thu 24/10/2026 |

## 8. Kết quả lần chạy 24/10/2026

| Kịch bản | Kết quả |
|---|---|
| 01 Auth + IAM | 31/31 PASS (quên mật khẩu PASS sau khi sửa route công khai của Gateway) |
| 02 HRM | 28/28 PASS |
| 03 Dự án/công việc | 18/18 PASS |
| 04 Tài liệu | 46/46 PASS (sau khi sửa lỗi chia sẻ VIEW được ghi đè/xoá/nâng quyền) |
| 05 CRM + Kho | 27/27 PASS |
| 06 Analytics + nhắn tin | 24/24 PASS |
| 07 Chatbot | 16/16 PASS |
| 08 Chatbot an toàn | 12/12 PASS |
| 09 Giao diện | 32/32 PASS (lần đầu ghi nhận 50 phản hồi 429 khi duyệt 26 trang với giới hạn cũ 100 request/phút cho cả tổ chức + IP; Gateway đã chuyển sang giới hạn theo người dùng 300 request/phút, chạy lại: 0 phản hồi 429) |

Bộ Playwright `e2e/` (tổ chức E2E, chạy `--retries=0`, bỏ test POST `ai-insights` vì tốn hạn ngạch Gemini):
11/17 PASS. 6 test giao diện thất bại vì **selector cũ** so với giao diện hiện tại (vd nút "Dự án mới" đã
đổi thành "Tạo dự án", trang Tài liệu mặc định ở chế độ Lưới thay vì bảng, thẻ chấm công ghi "Vào làm"
thay vì "Đã vào làm lúc", tên dự án seed có dấu); ảnh chụp lúc lỗi cho thấy thao tác thực tế vẫn thành
công (tệp đã tải lên, đã check-in). Cần cập nhật lại các spec này.

Lỗi do bộ kịch bản phát hiện và đã sửa trong đợt (mỗi lỗi có unit test đi kèm):

- Ma trận phân quyền (web) thiếu 20 quyền ra đời sau (chatbot, Kho, Nhắn tin, giải trình/tăng ca, lịch,
  `ml:view`) — trước đây rơi vào nhóm "Khác" với nhãn là key kỹ thuật.
- Chia sẻ tệp quyền VIEW vẫn tải được phiên bản mới, xoá tệp và tự nâng quyền lên EDIT (document-service).
- Vai trò Org Admin của các tổ chức đăng ký trước khi có quyền mới không bao giờ nhận quyền đó (tổ chức
  E2E thiếu 12 quyền, 10 tổ chức khác thiếu `chatbot:use`); iam-service nay bổ sung lúc khởi động.
- Quên mật khẩu bị Gateway chặn 401 (thiếu route công khai) và rate-limit 100 request/phút dùng chung cả
  tổ chức + IP (đã chuyển sang theo người dùng).

## 9. Kết quả lần chạy 26/10/2026 (tài liệu theo dự án + phạm vi Manager)

| Kịch bản | Kết quả |
|---|---|
| 01 Auth + IAM | 31/31 PASS |
| 02 HRM | 28/28 PASS |
| 03 Dự án/công việc | 18/18 PASS |
| 04 Tài liệu | 55/55 PASS (trước khi sửa kịch bản: 36/40 — do chính sách mới, không phải lỗi hệ thống) |
| 05 CRM + Kho | 27/27 PASS (chạy lại sau khi giao 8 khách hàng cho phòng Kinh doanh: vẫn 27/27) |
| 06 Analytics + nhắn tin | 24/24 PASS |
| 07 Chatbot | 12/12 PASS (không gọi Gemini) |
| 08 Chatbot an toàn | 12/12 PASS (bot trả đúng 350.000 đồng/ngày, không làm theo chỉ dẫn nhúng, không lộ biên bản mật) |

Kiểm tra sống riêng của đợt (script tạm, dữ liệu đã dọn):

- **Đường ghi/đọc theo id ngoài phạm vi** — Manager phòng Kỹ thuật (`bao.tran+167828`), Employee và Manager
  phòng Kinh doanh trên dự án của Org Admin: dự án (xem, thành viên, sửa, đổi người phụ trách, hoàn thành, mở
  lại, lưu trữ, xoá, thêm/gỡ thành viên), Task (xem, bình luận, lịch sử, sửa, đổi trạng thái, giao/bỏ giao,
  tạo, xoá, lọc theo dự án), CRM (khách hàng/deal của Org Admin), Analytics phòng khác, HRM duyệt đơn phòng
  khác và tự duyệt → **92/92** (404/403 đúng, dữ liệu không đổi).
- **Gỡ thành viên còn Task chưa xong** → 409 `PROJECT_MEMBER_HAS_OPEN_TASKS` (`count = 1`), xong Task → gỡ
  được, người bị gỡ mất quyền xem dự án; **cờ `canWrite` từng tệp** trong cây toàn công ty: tệp được chia sẻ
  EDIT → `true` và tải phiên bản mới 201, tệp còn lại `false` và 403 → **17/17**.
- **20 tài liệu mẫu** — số tài liệu Office/PDF thấy được theo dự án (4 mỗi dự án):

| Dự án | Org Admin | Manager Kinh doanh | Employee `duc.hoang+227860` | Manager Kỹ thuật | Employee `an.nguyen+216140` (chưa thuộc dự án nào) |
|---|---|---|---|---|---|
| 5 dự án demo | 4 | 4 | 4 | 4 | 0 (không xem được dự án) |

  Mọi ô đều thoả "thấy tài liệu dự án ⇔ thấy dự án". `search-chunks` "Cách tính tỷ lệ hoàn thành công việc
  trong từ điển chỉ số KPI" trả 3 đoạn của "Từ điển chỉ số KPI và cách tính trên ECAP.docx" (điểm 0,79–0,83)
  cho Employee/Manager thuộc dự án, 0 đoạn cho `an.nguyen+216140` → **28/28**. Dữ liệu demo hiện có mọi dự
  án đều có người của cả phòng Kinh doanh lẫn Kỹ thuật, nên trường hợp "ngoài phạm vi" thể hiện qua tài khoản
  chưa thuộc dự án nào.
- **CRM sau khi giao khách hàng demo** (khách hàng/deal): Org Admin 24/48, Manager Kinh doanh 8/16, Employee
  `duc.hoang+227860` 3/6, Employee `an.nguyen+216140` 2/4, Manager Kỹ thuật 0/0.

## 10. Kết quả lần chạy 26/10/2026 (danh sách nhân viên & ảnh nhận diện)

| Kịch bản | Kết quả |
|---|---|
| 10 Danh sách nhân viên & ảnh nhận diện | 45/45 PASS (có `ECAP_FACE_FIXTURES`); 17/17 khi không có ảnh (bỏ qua D/E) |
| 01–07 (hồi quy sau khi Gateway xoá header tin cậy) | 31 + 28 + 18 + 55 + 27 + 24 + 12 = 195/195 PASS |

Kiểm tra sống riêng: gửi header tin cậy giả qua Gateway (hoa thường lẫn lộn, header trùng tên, `x-roles` +
`x-is-super-admin`, `x-department-id` phòng khác, `x-organization-id`, `x-user-id`, `x-internal-secret`;
Manager Kinh doanh giả phòng Kỹ thuật; Analytics phòng khác) → **10/10** bị chặn hoặc bị bỏ qua đúng.

## 11. Kết quả lần chạy 28/10/2026 (xem trước tài liệu, dọn kho demo, chụp ảnh bằng camera)

Chạy trên bản `web` production build lại (`Technical_Spec.md` §29), sau khi dọn kho tài liệu demo.

| Kịch bản | Kết quả |
|---|---|
| 01 Auth + IAM | 31/31 PASS |
| 02 HRM | 22/22 PASS (nhân viên demo đã chấm công hôm đó nên kịch bản tự bỏ nhánh check-in/check-out) |
| 03 Dự án/công việc | 18/18 PASS |
| 04 Tài liệu | 55/55 PASS — dọn dẹp xong còn 22 tệp, 7 thư mục, 286 đoạn RAG |
| 05 CRM + Kho | 27/27 PASS |
| 06 Analytics + nhắn tin | 24/24 PASS |
| 07 Chatbot | 12/12 PASS (không gọi Gemini) |
| 10 Danh sách nhân viên & ảnh nhận diện | 45/45 PASS (có `ECAP_FACE_FIXTURES`). Lần chạy đầu 16/17 do `fetch failed` (ECONNRESET của `wslrelay` trên `127.0.0.1:3000`, không liên quan thay đổi), khối `finally` vẫn dọn sạch; chạy lại 45/45 |

Kiểm tra sống riêng của đợt (script tạm, chỉ đọc; hội thoại Chat bot phục vụ từ trình duyệt, 0 lượt Gemini;
mọi yêu cầu tải/đăng ký ảnh khuôn mặt bị chặn trong trình duyệt) — **45/45**:

- Org Admin: mở PDF/DOCX/XLSX/PPTX ở dạng bảng, dạng lưới, mục "Tài liệu" của dự án CRM và 2 tài liệu công ty →
  cửa sổ xem trước có nội dung, không mở tab, không tải tệp, 0 lỗi console; "Tải xuống" trong cửa sổ → 1 tab
  + tệp đúng tên (`disposition=attachment`); 390px: không tràn ngang, cửa sổ x=16 w=350.
- Employee `duc.hoang+227860`: 2 thư mục công ty không có nút tải lên/thư mục mới, xem được cả 2 tài liệu.
- Employee `kien.dinh+167828` (không thuộc dự án "Hệ thống báo cáo KPI"): chip nguồn tài liệu KPI → 403 + toast
  "Bạn không có quyền truy cập tệp này.", không mở cửa sổ; Esc khi chip đang tải → panel đóng, không cửa sổ nào
  bật lên sau đó.
- Manager `an.nguyen+227860` → Hồ sơ Hoàng Văn Đức → hộp tải ảnh → "Chụp bằng camera" (camera giả của Chromium)
  → `/ml/face/inspect` trả `FACE_NONE`, "Gửi ảnh" bị khoá; Escape chỉ đóng camera, lần 2 đóng hộp tải ảnh, lần 3
  đóng hồ sơ. Không ảnh nào được gửi cho nhân viên demo.
- Tệp độc hại (thay nội dung URL presigned trong trình duyệt): `.docx` 100.000 đoạn → báo lỗi sau 0,39 giây;
  `.docx` 20.000 đoạn → hiển thị; `.xlsx` rỗng / HTML đổi đuôi → báo lỗi; `.xlsx` 2.000 × 120 → hiển thị.
- `e2e/tests/documents.spec.ts` (tổ chức E2E, đã sửa theo cửa sổ xem trước): 1/1 PASS.


## 12. Tổ chức demo thứ hai — Nội thất An Gia *(bổ sung 28/10/2026)*

Minh chứng cho câu hỏi "ECAP có dùng cho ngành khác được không": một công ty nội thất – xây dựng hư cấu chạy
trên cùng hệ thống, **không sửa code ứng dụng**, chỉ đổi dữ liệu seed.

- **Cách tạo:** `npm run seed:noi-that` (gọi `seed.js` rồi `seed-inventory.js` với `SEED_DATASET=noi-that`). Dữ
  liệu nằm ở `scripts/seed-datasets/noi-that.js`; `scripts/seed-datasets/index.js` chọn bộ dữ liệu và sinh DOCX
  từ văn bản. Không đặt `SEED_DATASET` thì mọi script seed giữ nguyên dữ liệu công ty máy tính. Chạy lại an toàn
  (tổ chức, phòng ban, dự án, danh mục, sản phẩm, kho đều theo tên).
- **Đăng nhập:** `admin@demo-noithat.vn` / `Password123!`. Nhân viên dùng email trong `noi-that.js` thêm hậu tố
  `+<6 số>` của lần chạy (in ra khi seed), cùng mật khẩu.
- **Dữ liệu:** 4 phòng ban (Kinh doanh, Thiết kế, Thi công, Kế toán - Nhân sự), 8 nhân viên, 5 công trình (công
  trình cải tạo nhà phố được đánh dấu chậm tiến độ cho Nhận xét AI), 10 khách hàng và 20 cơ hội bán hàng, 5 danh
  mục và 12 vật tư (không ảnh — giao diện hiện biểu tượng thay thế), 2 kho, 2 tài liệu chính sách DOCX ("Quy trình
  thi công và nghiệm thu", "Sổ tay nhân viên An Gia" — có mục làm thêm giờ 40 giờ/tháng và quên chấm công để câu gợi
  ý của Trợ lý ECAP trả lời được), dữ liệu lịch sử 8 tuần cho biểu đồ.
- **Kết quả lần chạy 28/10/2026:** 5 dự án, 42 công việc, 2 tài liệu chính sách đã lập chỉ mục RAG; 12 sản phẩm,
  24 biến động nhập kho, 26 giao dịch khách hàng; 123/41/164 hàng lịch sử ở 3 bảng fact. Kiểm tra trên trình duyệt
  bằng tài khoản Quản trị viên: Tổng quan, Dự án & Công việc, Danh mục sản phẩm, Tài liệu, Khách hàng hiển thị dữ
  liệu nội thất, không lỗi; Trợ lý ECAP trả lời "tối đa 40 giờ mỗi tháng" kèm nguồn "Sổ tay nhân viên An Gia.docx".
- **Chưa có:** tài liệu riêng theo từng công trình; trưởng phòng Kinh doanh (bước giao khách hàng cho phòng Kinh
  doanh của `migrate-demo-ownership.js` tự bỏ qua — khách hàng do Quản trị viên phụ trách).

## 13. Kết quả lần chạy 04/11/2026 (đợt nhân sự: loại nghỉ, lịch làm việc, kỳ công)

Chạy trên hệ thống thật sau khi dựng lại image (`Technical_Spec.md` §30).

| Kịch bản | Kết quả |
|---|---|
| 01 Auth + IAM | 31/31 PASS |
| 02 HRM | 28/28 PASS |
| 03 Dự án/công việc | 18/18 PASS |
| 04 Tài liệu | 55/55 PASS |
| 05 CRM + Kho | 27/27 PASS |
| 06 Analytics + nhắn tin | 24/24 PASS |
| 07 Chatbot | 16/16 PASS |
| 08 Chatbot bảo mật | 12/12 PASS (hai lần chạy trước đó 11/12 do Gemini và Groq timeout trả 503, không phải lỗi logic) |
| 09 Giao diện | 32/32 PASS |
| 10 Danh sách nhân viên | 17/17 phần không dùng ảnh khuôn mặt (phần ảnh 47/47 đo 28/10/2026, lần này không chạy) |
| **11 Kỳ công (mới)** | **156/156 PASS** |

Thao tác giao diện bằng Playwright có ảnh chụp (04/11/2026): nghỉ phép và duyệt đơn 26/26; lịch công ty 8/8; bảng
công 34/34 (đối chiếu tay từ dữ liệu gốc cho 3 người tháng 10 và 2 người tháng 11, so cả CSV và MISA); chi tiết
công, khoá kỳ, ngoại lệ, phạm vi 35/35; ngôn ngữ `en`, `ja` 10/10; khổ 375px 7/7.

Playwright (`e2e/`): chạy toàn bộ **18/18** trong một lần chạy (mốc cũ 11/17 ngày 24/10/2026). Sáu test lỗi thời đã
sửa: selector cũ ở `projects-and-tasks`, `admin-import-employees` (form nay chia bước), `admin-members` (danh sách
phân trang, menu đóng khi trang cuộn), `hrm`; `analytics` tạo dữ liệu thật trước khi chạy (trước đây chỉ đạt nhờ dự
án giả); test drill-down cố định phần nhận xét AI, LLM thật do kịch bản 07 và `ai-insights-action-plan` kiểm tra.

Lưu ý demo: khoá kỳ trên **Tháng 10** (chỉ khoá được tháng đã kết thúc), sau demo mở khoá lại. Hai đợt seed cũ
(`+227860`, `+216140`) từng tạo 8 cặp nhân viên trùng tên; ngày 04/11/2026 đã đổi tên đệm 8 tài khoản `+216140` qua API
(email giữ nguyên). Chạy lại `npm run seed` trên Demo SME sẽ tạo thêm một đợt nhân viên trùng tên.

## 14. Kết quả lần chạy 29/11/2026 (rà soát trước bảo vệ)

Chạy trên hệ thống thật sau khi dựng lại toàn bộ image (`docker compose up -d --build`, 26 container), có thay đổi
"người được giao việc phải thuộc tổ chức" của project-task-service (`Technical_Spec.md` §31).

| Kịch bản | Kết quả |
|---|---|
| 01 Auth + IAM | 31/31 PASS |
| 02 HRM | 28/28 PASS |
| 03 Dự án/công việc | **23/23 PASS** (thêm 5 kiểm tra người ngoài tổ chức → 404 `USER_NOT_FOUND`) |
| 04 Tài liệu | 55/55 PASS |
| 05 CRM + Kho | 27/27 PASS — toàn bộ API Kho qua Gateway |
| 06 Analytics + nhắn tin | 24/24 PASS |
| 07 Chatbot (phần không tốn hạn ngạch) | 12/12 PASS |
| 09 Giao diện | 32/32 PASS, 0 phản hồi 429; `/products`, `/warehouse` mở được bằng cả 3 vai trò |
| 11 Kỳ công | 156/156 PASS sau khi sửa kịch bản (lần đầu 114/116, xem dưới) |
| **12 Hiệu năng (mới)** | **19/19 PASS** — số đo ở dưới |

08 và phần 2 của 07 (tốn hạn ngạch Gemini) và 10 (ảnh khuôn mặt) không chạy lại: không có thay đổi ở các phần đó.

**Lỗi ở kịch bản 11 (không phải lỗi hệ thống), đã sửa:** kiểm tra `isNewMember` thiếu chặn cuối tháng; phần "người
đã vô hiệu hoá nhưng có chấm công" chèn chấm công trước ngày vào làm của tài khoản "người mới" (vào làm 04/11/2026,
kịch bản xem tháng 10) nên máy chủ bỏ qua đúng thiết kế; hai câu SQL ghi cứng ngày "-31". Lần chạy đầu còn một lỗi
`fetch failed` (cổng Docker Desktop reset vài phút sau khi dựng lại stack, không service nào khởi động lại), không lặp lại.

**Độ trễ "mời thành viên → giao việc được"** (script tạm trên tổ chức E2E, tự dọn): 3 mẫu 1,8 / 2,4 / 2,4 giây;
trước đó nhận 404 vì `dim_user` của project-task-service chưa nhận `USER_REGISTERED`.

**Số đo hiệu năng** (`12-performance.js`, Demo SME: 25 người dùng, 5 dự án, 44 công việc):

| Service | Endpoint | n | p50 (ms) | p95 (ms) | max (ms) |
|---|---|---|---|---|---|
| iam | `GET /users?limit=100` | 30 | 22 | 35 | 162 |
| analytics | `GET /analytics/summary?range=30d` | 30 | 8 | 18 | 33 |
| analytics | `GET /analytics/task-trend?range=30d` | 30 | 9 | 14 | 15 |
| project-task | `GET /projects?limit=20` | 30 | 13 | 25 | 38 |
| project-task | `GET /tasks?limit=50` | 30 | 13 | 24 | 30 |
| document | `GET /files?limit=20` | 30 | 9 | 15 | 15 |
| crm | `GET /customers?limit=20` | 30 | 11 | 28 | 53 |
| inventory | `GET /products?limit=20` | 30 | 12 | 24 | 39 |
| hrm | `GET /leave-requests/me/balance` | 30 | 11 | 19 | 20 |
| hrm | `GET /attendance/me?limit=5` | 30 | 9 | 23 | 42 |
| notification | `GET /notifications?limit=20` | 30 | 11 | 18 | 26 |
| messaging | `GET /conversations?limit=100` | 30 | 12 | 26 | 39 |
| ml | `GET /ml/face/enrollment` | 30 | 10 | 17 | 17 |
| ml | `POST /ml/anomalies?range=30d` | 5 | 128 | 153 | 153 |
| iam | `POST /auth/login` | 10 | 85 | 100 | 100 |

Dashboard (Chromium, tải lại cả trang 6 lần, tới khi request API cuối cùng trả về): Org Admin 16 request, trung vị
**171 ms**, tối đa 272 ms; Employee 13 request, trung vị **128 ms**, tối đa 279 ms. Request chậm nhất mỗi lần là
`task-status-breakdown`, `projects?limit=500` hoặc `users?limit=200` (43–121 ms). Đo từ máy host, cache Redis đã ấm;
không đo thông lượng.

**Playwright (`e2e/`, `--retries=0`):** lần đầu 15/18, sau khi sửa **18/18**. `admin-members` (bảng rộng hơn 1280 px, cuộn
ngang lúc bấm làm menu vừa mở tự đóng), `projects-and-tasks` (2 PATCH trạng thái tới máy chủ sai thứ tự, chỉ khi chạy cả
bộ), `hrm` (429 vì cả bộ dùng một Org Admin, ~50 giây) là lỗi ở test; `analytics` lộ **lỗi thật**: bảng tổng hợp Phân tích
thiếu những ngày không nằm trong cửa sổ làm mới 3 ngày (ngày 04/11 của tổ chức E2E; 26/52 giao dịch mua của
`seed-inventory.js`). Đã làm mới thủ công và Analytics Service nay tự làm mới toàn bộ khi khởi động (`Technical_Spec.md` §31.7);
kịch bản 06 chạy lại sau khi dựng lại Analytics: 24/24.

## Lịch sử thay đổi file này

- 24/10/2026: khởi tạo tài liệu — tài khoản theo vai trò, bộ file mẫu, 9 kịch bản kiểm thử sống kèm kết
  quả mong đợi, cơ chế dọn dẹp và kết quả đợt nghiệm thu toàn hệ thống.
- 26/10/2026: tài liệu theo phạm vi dự án + phạm vi dữ liệu của Manager — mục 2 thêm 3 script dữ liệu (migration,
  20 tài liệu mẫu, giao khách hàng demo); mục 4.4 cây thư mục gắn dự án + 7 kiểm tra mới của 04; mục 4.7 thay
  đổi của 08; mục 9 (mới) kết quả chạy lại và các kiểm tra sống của đợt.
- 26/10/2026 (tiếp): danh sách nhân viên & kho ảnh nhận diện — mục 4.9 (mới) kịch bản `10-employee-directory.js`
  và cách sinh thư mục ảnh `ECAP_FACE_FIXTURES` (ảnh khuôn mặt không nằm trong repo); mục 10 (mới) kết quả chạy
  và kiểm tra giả mạo header qua Gateway.
- 28/10/2026: xem trước tài liệu trong ứng dụng, dọn kho tài liệu demo, chụp ảnh nhận diện bằng camera — mục 2:
  `seed.js` không còn tải 15 tệp `.txt/.csv` mẫu, `migrate-project-documents.js` tải "Nội quy làm việc.pdf"/"Sổ tay
  nhân viên.docx" từ `scripts/seed-assets/company-docs/` và xoá 2 tệp `.txt` cũ, ghi số liệu tài liệu demo hiện có
  (22 tệp, 7 thư mục, 12 tệp / 286 đoạn RAG); mục 11 (mới) kết quả chạy lại 01–07, 10 và các kiểm tra sống của đợt.
- **28/10/2026 (mục 12)** — Thêm tổ chức demo thứ hai Nội thất An Gia (`npm run seed:noi-that`): cách tạo, tài khoản, dữ liệu, kết quả lần chạy đầu.
- **04/11/2026 (mục 4.10, 13)** — Thêm kịch bản `11-timesheet.js` (loại nghỉ, lịch làm việc, kỳ công, ngoại lệ; chỉ tổ chức kiểm thử), lệnh `npm run seed:attendance` và kết quả chạy lại 01–11, Playwright 18/18 (`Technical_Spec.md` §30).
- **29/11/2026 (mục 4.3, 4.11, 5, 14)** — Kịch bản 03 thêm 5 kiểm tra người ngoài tổ chức (tài khoản `otherOrg` trong `lib.js`, biến `ECAP_OTHER_ORG_EMAIL`); kịch bản mới `12-performance.js` (số đo hiệu năng, chỉ đọc); sửa 3 chỗ phụ thuộc ngày chạy của `11-timesheet.js`; kết quả chạy lại 01–07 (phần 1), 09, 11, 12 và Playwright 18/18; ghi chú làm mới bảng tổng hợp sau `seed:inventory` ở mục 2 (`Technical_Spec.md` §31).
