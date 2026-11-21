# Đề cương sửa Báo cáo tốt nghiệp (GraduationReport.tex)

> Trạng thái: **ĐÃ THỰC HIỆN 29/10/2026** (báo cáo viết lại theo đề cương; mục 2.1 đang để bản ngắn, chờ chốt giữ hay bỏ) · Lập ngày 28/10/2026 · Áp dụng cho `Doc/GraduationReport.tex`
> (bản chốt 25/08/2026, 986 dòng) · Tài liệu cá nhân, không đẩy lên GitHub (khớp quy tắc
> `Doc/GraduationReport.*` trong `.gitignore`).

## 1. Căn cứ sửa

Nhận xét của giảng viên ngày 28/10/2026:

1. Trình bày **thiếu nhất quán và khó hiểu**.
2. Chưa trả lời được: *"Ứng dụng sẽ được kiểu doanh nghiệp nào sử dụng? Nếu hiện tại là công ty
   công nghệ, phần mềm, sản phẩm điện tử thì có đổi sang loại công ty khác được không?"*

Nguyên nhân kiểm tra được trên bản hiện tại:

| # | Nguyên nhân | Bằng chứng |
|---|---|---|
| N1 | Báo cáo dừng ở 25/08/2026, hệ thống phát triển thêm 2 tháng nên mâu thuẫn trực tiếp với sản phẩm | Xem mục 4 (bảng mâu thuẫn theo dòng) |
| N2 | Trình bày theo công nghệ trước: Tóm tắt và từ khoá toàn Kafka/Outbox; Chương 3 "Phân tích và Thiết kế" vào thẳng kiến trúc, không có tác nhân, use case, quy trình nghiệp vụ | Dòng 166–189, 395–471 |
| N3 | Không có hình nào (sơ đồ kiến trúc, use case, luồng, ảnh giao diện) | Không có `\includegraphics`/TikZ trong toàn file |
| N4 | Đối tượng sử dụng chỉ ghi "SME 10–200 nhân sự", không nói ngành; trong khi dữ liệu demo là công ty bán máy tính, linh kiện nên người đọc suy ra sản phẩm dành cho công ty công nghệ | Dòng 249–252; `so-tay-nhan-vien.docx`, `seed-inventory.js` |
| N5 | Số liệu mơ hồ ("hàng trăm test", "hơn 20 container") và lời tự đánh giá ("vượt xa", "trọn vẹn", "không né tránh") | Dòng 255, 890, 895, 901, 912–914 |
| N6 | Lạm dụng thuật ngữ tiếng Anh (stretch goal, Non-goals, Definition of Done…) | Dòng 256, 288, 299 |

## 2. Nguyên tắc trình bày (áp dụng cho mọi chương)

1. **Một mạch kể duy nhất:** vấn đề nghiệp vụ → doanh nghiệp và người dùng mục tiêu → yêu cầu →
   giải pháp → triển khai → kiểm chứng → kết quả. Nghiệp vụ trước, công nghệ sau.
2. **Một nguồn số liệu:** mọi con số lấy từ Bảng số liệu chốt (mục 6), đo cùng một ngày; không viết
   "hàng trăm", "khoảng".
3. **Một tên gọi cho mỗi thứ:** ECAP, ứng dụng di động (tên chốt ở mục 8), "Trợ lý ECAP" (chatbot),
   tên service theo bảng 4.2. Dùng đúng một cách viết từ đầu đến cuối.
4. **Thuật ngữ:** viết tiếng Việt, ghi tiếng Anh trong ngoặc ở lần xuất hiện đầu; gom vào Phụ lục C.
5. **Mỗi chương** mở bằng một đoạn "chương này trả lời câu hỏi gì" và kết bằng một đoạn tóm tắt.
6. **Mỗi hình/bảng** phải được dẫn chiếu trong văn bản (`Hình~\ref{...}`) và có chú thích.
7. **Giọng khách quan:** nêu kết quả đo được, bỏ tính từ tự đánh giá; giới hạn ghi thẳng, không bình luận.
8. Ngày dạng dd/mm/yyyy; mã, tên tệp, lệnh đặt trong `\texttt{}`; mỗi chương một tiêu đề cấp 1.

## 3. Khung báo cáo mới (8 chương)

Ký hiệu: **[GIỮ]** giữ và chỉnh câu chữ · **[SỬA]** sửa nội dung · **[MỚI]** viết mới · **[CHUYỂN]** dời từ chỗ khác.

### Phần đầu
- Tóm tắt **[SỬA]**: đoạn 1 nêu bài toán và doanh nghiệp mục tiêu; đoạn 2 giải pháp và các nhóm
  chức năng (cộng tác, nhân sự, bán hàng, kho, phân tích, trợ lý AI); đoạn 3 điểm kỹ thuật cốt lõi;
  đoạn 4 kết quả đo được. Từ khoá thêm: RAG, nhận diện khuôn mặt, phát hiện bất thường.
- Danh mục từ viết tắt **[GIỮ]** · Danh mục hình, Danh mục bảng **[MỚI]** (`\listoffigures`, `\listoftables`).

### Chương 1. Mở đầu
- 1.1 Đặt vấn đề **[GIỮ]**: bổ sung 1–2 số liệu về SME Việt Nam, có trích nguồn.
- 1.2 Doanh nghiệp mục tiêu và người dùng **[MỚI]**: trả lời câu hỏi 1 của giảng viên (nội dung ở mục 5).
- 1.3 Mục tiêu **[SỬA]**: tách mục tiêu nghiệp vụ và mục tiêu kỹ thuật.
- 1.4 Phạm vi **[SỬA]**: cập nhật bảng phạm vi theo bảng 4.2; đổi "Non-goals" thành "Ngoài phạm vi";
  bỏ các dòng đã làm (nhận diện khuôn mặt, ML, CDC).
- 1.5 Tiêu chí hoàn thành **[SỬA]**: thêm tiêu chí cho tính năng AI (chatbot không bịa, có nguồn;
  nhận diện chỉ cảnh báo mềm, cần đồng ý).
- 1.6 Cấu trúc báo cáo **[SỬA]** theo khung mới.

### Chương 2. Khảo sát và cơ sở lý thuyết
- 2.1 Hiện trạng và các cách tiếp cận hiện có **[MỚI — bản ngắn, chờ chốt]**: khoảng 1 trang, so
  sánh theo nhóm cách làm chứ không phân tích thị trường:
  - công cụ rời rạc (Excel, Zalo, Drive);
  - bộ phần mềm thuê bao trong nước;
  - ERP mã nguồn mở.
  Mục đích là trả lời "vì sao cần ECAP, vì sao không dùng sẵn", đồng thời làm nền cho mục 1.2. Có thể
  bỏ nếu không cần. *(Chỉ ghi số liệu có nguồn.)*
- 2.2 Microservices, kiến trúc hướng sự kiện, Outbox, JWT/RBAC, đa người thuê **[GIỮ, rút gọn]**.
- 2.3 Cơ sở lý thuyết cho thành phần AI **[MỚI]**:
  - RAG: chia đoạn, nhúng vector (embedding), độ tương đồng cosine, gọi công cụ (tool-calling).
  - Nhận diện khuôn mặt: phát hiện (YuNet) → căn chỉnh 5 điểm mốc → vector 512 chiều (ArcFace) → so cosine với ngưỡng.
  - Phát hiện bất thường trong số liệu (theo Technical_Spec §19.3).
- 2.4 Công nghệ sử dụng **[SỬA]**: thêm Python/FastAPI, ONNX Runtime + OpenCV, scikit-learn,
  Gemini embedding (dự phòng Groq cho hội thoại), lưu vector bằng `real[]` của PostgreSQL (nêu lý do
  không dùng pgvector), Flutter, Debezium (tuỳ chọn).

### Chương 3. Phân tích yêu cầu **[MỚI — tách khỏi chương thiết kế cũ]**
- 3.1 Tác nhân và vai trò: Quản trị viên, Quản lý, Nhân viên; ánh xạ sang nhóm quyền RBAC.
- 3.2 Biểu đồ use case tổng quát và bảng use case theo module.
- 3.3 Quy trình nghiệp vụ chính (có sơ đồ):
  - chấm công kèm nhận diện;
  - xin nghỉ và duyệt nghỉ;
  - dự án, công việc rồi tới KPI trên dashboard;
  - hỏi Trợ lý ECAP.
- 3.4 Yêu cầu chức năng theo module (bảng).
- 3.5 Yêu cầu phi chức năng **[CHUYỂN]** phần yêu cầu từ mục "Đánh giá yêu cầu phi chức năng" cũ;
  phần đánh giá giữ ở Chương 7.

### Chương 4. Thiết kế hệ thống *(chương 3 cũ)*
- 4.1 Kiến trúc tổng thể **[SỬA]** + Hình kiến trúc.
- 4.2 Danh sách service **[SỬA]**: bảng đủ 9 service nghiệp vụ NestJS (IAM, Project-Task, Document,
  Notification, Analytics, CRM, HRM, Messaging, Inventory) + API Gateway + ml-service (Python).
- 4.3 Kiến trúc hướng sự kiện **[GIỮ]** + Outbox, chuẩn topic, DLQ; thêm CDC Debezium dạng profile tuỳ chọn.
- 4.4 Thiết kế CSDL **[SỬA]** + sơ đồ thực thể rút gọn theo service.
- 4.5 Xác thực, phân quyền, cách ly tổ chức **[GIỮ]** + hình mô hình RBAC.
- 4.6 Thiết kế thành phần AI **[MỚI]**: luồng RAG (index → truy hồi → gọi công cụ → trích nguồn), luồng
  nhận diện (đồng ý → đăng ký → xác minh → cảnh báo mềm), phát hiện bất thường.
- 4.7 Quy ước API **[GIỮ]**.

### Chương 5. Triển khai *(chương 4 cũ)*
- Mỗi module một mục với cùng khung: chức năng → điểm kỹ thuật đáng chú ý → ảnh giao diện.
- **[MỚI]** Messaging, Inventory, ml-service, Trợ lý ECAP, nhận diện khuôn mặt và kho ảnh nhận diện,
  xem trước tài liệu trong ứng dụng, giảm tải RAM Docker.
- **[SỬA]** HRM (dòng 712–721): bỏ câu "không chạy mô hình nhận diện".
- **[SỬA]** Ứng dụng di động: thống nhất tên (mục 8).

### Chương 6. Bảo mật *(chương 5 cũ)*
- **[GIỮ]** biện pháp nền tảng và đợt rà soát OWASP.
- **[MỚI]** Dữ liệu sinh trắc học: đồng ý bằng văn bản, nơi lưu, quyền xoá.
- **[MỚI]** Chatbot: chống prompt injection, chỉ đọc, đi qua RBAC của người hỏi.
- **[MỚI]** Xem trước tệp Office trong iframe sandbox có CSP; vá stored-XSS tệp văn bản.
- **[SỬA]** Mục "phát hiện cố ý chưa khắc phục": kiểm tra lại còn đúng không; thêm điểm khuôn mặt do
  client gửi lên (hoặc ghi đã khắc phục, theo quyết định ở mục 8).

### Chương 7. Kiểm thử và đánh giá *(chương 6 cũ)*
- **[SỬA]** Bảng số lượng test thật theo workspace (từ mục 6).
- **[MỚI]** Đánh giá AI:
  - Chatbot: bộ N câu hỏi, đo tỉ lệ trả lời đúng, tỉ lệ có nguồn, và số lần bịa khi không có dữ liệu.
  - Nhận diện: hiệu chỉnh ngưỡng 0,35 trên bộ ảnh công khai (ví dụ LFW). Không dùng ảnh người thật của tài khoản demo.

### Chương 8. Kết quả, khả năng áp dụng và hướng phát triển *(gộp chương 7 + 8 cũ)*
- 8.1 Đối chiếu tiêu chí hoàn thành **[SỬA]**.
- 8.2 Số liệu tổng hợp **[SỬA]** (từ mục 6).
- 8.3 Khả năng áp dụng cho các loại doanh nghiệp **[MỚI]**: trả lời câu hỏi 2 của giảng viên (mục 5).
- 8.4 Giới hạn còn tồn tại **[SỬA]**: kiểm tra lại từng mục ở dòng 902–905.
- 8.5 Hướng phát triển **[SỬA]**:
  - Bỏ các mục đã làm: CDC, dự báo/ML.
  - Thêm: mẫu ngành khi đăng ký tổ chức; bật/tắt module theo tổ chức; cấu hình giai đoạn CRM; RAG đọc
    xlsx/pptx; push notification cho ứng dụng di động; Kubernetes.

### Phụ lục
- A. Cấu trúc mã nguồn **[SỬA]**.
- B. Hướng dẫn chạy demo và tài khoản demo **[MỚI]**.
- C. Bảng thuật ngữ Anh–Việt **[MỚI]**.

## 4. Mâu thuẫn cần sửa theo dòng (bản 25/08/2026)

| Dòng | Đang ghi | Thực tế 28/10/2026 | Việc cần làm |
|---|---|---|---|
| 174, 640, 884, 894, 913 | "8 service" | 9 service NestJS + Gateway + ml-service | Thống nhất theo bảng 4.2 |
| 188 | Từ khoá chỉ có hạ tầng | Có RAG, nhận diện, phát hiện bất thường | Bổ sung |
| 279, 732 | "CollabNAnalytic (CNA)" | Tài liệu dự án gọi "ECAP Mobile" | Chốt một tên (mục 8) |
| 282, 922–923 | CDC Debezium chưa làm | Có profile tuỳ chọn `cdc` (25/10/2026) | Chuyển sang "đã làm (tuỳ chọn)" |
| 283, 931–932 | Dự báo/ML chưa làm | ml-service phát hiện bất thường (24/09/2026) | Cập nhật |
| 295–296 | "Không nhận diện khuôn mặt" | Có, xác minh 1:1, cảnh báo mềm (24/10/2026) | Xoá khỏi "Ngoài phạm vi", viết mục mới |
| 446–470 | Bảng service thiếu Messaging, Inventory, ml-service; Document thiếu RAG, xem trước; HRM thiếu nhận diện | — | Viết lại bảng |
| 686 | Notification tiêu thụ từ "5 service" | Đã thêm Messaging, Inventory | Đếm lại |
| 714–715 | "Không chạy mô hình nhận diện" | Đã có | Sửa |
| 723 | "khoảng 101 file" i18n | — | Đo lại (mục 6) |
| 890, 895–898 | "hàng trăm test", "hơn 20 container", "82 mã lỗi" | — | Thay bằng số đo (mục 6) |
| 902–905 | Danh sách giới hạn | Có mục có thể đã khác | Kiểm tra từng mục |
| 255, 901, 912–914 | "vượt xa", "không né tránh", "trọn vẹn" | — | Viết lại khách quan |
| Không có | Chatbot không được nhắc lần nào | Trợ lý ECAP (24/10/2026) | Viết mục ở chương 2, 4, 5, 6, 7 |

## 5. Trả lời câu hỏi của giảng viên (khung nội dung cho 1.2 và 8.3)

**Câu trả lời ngắn (dùng khi bảo vệ):**
ECAP là nền tảng dùng chung cho mọi ngành (horizontal), không phải phần mềm riêng cho một ngành.
Công ty bán thiết bị máy tính chỉ là kịch bản demo. Mã nguồn không chứa trường "ngành nghề" hay
danh mục nào gắn cứng với ngành: phòng ban, vai trò, danh mục sản phẩm, thư mục tài liệu đều do
từng tổ chức tự tạo. Vì vậy đổi sang ngành khác chỉ cần cấu hình và nhập dữ liệu, không sửa code.
Minh chứng: tổ chức demo thứ hai thuộc ngành khác chạy trên cùng hệ thống.

**Nội dung chi tiết cho 8.3:**

1. Phần trung lập với ngành: dự án và công việc, tài liệu, chấm công và nghỉ phép, nhắn tin, dashboard
   KPI, Trợ lý ECAP.
2. Phần cấu hình được theo từng tổ chức: phòng ban, vai trò và quyền (ẩn module không dùng qua RBAC),
   danh mục sản phẩm, kho, thư mục tài liệu.
3. Phần còn cố định (nêu thẳng là giới hạn): CRM 6 giai đoạn bán hàng; chưa có bật/tắt module theo tổ
   chức; chấm công theo GPS và ảnh, chưa hỗ trợ ca kíp.
4. Bảng mức độ phù hợp:

| Mức độ | Loại doanh nghiệp | Lý do |
|---|---|---|
| Phù hợp tốt | Thương mại, phân phối | Dùng đủ CRM, kho, dự án |
| Phù hợp tốt | Dịch vụ CNTT, agency, tư vấn | Làm theo dự án, nhiều tài liệu |
| Phù hợp tốt | Xây dựng, nội thất | Dự án và chấm công GPS tại công trình |
| Phù hợp tốt | Trung tâm đào tạo | Nhân sự, tài liệu, công việc |
| Cần thêm module | Sản xuất | Thiếu định mức nguyên vật liệu, lệnh sản xuất |
| Cần thêm module | F&B, bán lẻ chuỗi | Thiếu POS, xếp ca |
| Cần thêm module | Y tế | Thiếu hồ sơ bệnh án, yêu cầu tuân thủ riêng |

5. Minh chứng: tổ chức demo thứ hai thuộc ngành nội thất/xây dựng, tạo bằng script seed, không sửa
   code; có ảnh chụp hai tổ chức đặt cạnh nhau.
6. Định hướng tương lai (theo ghi chú của Tiến): doanh nghiệp thương mại, dịch vụ, văn phòng dùng được
   ngay. Doanh nghiệp có nghiệp vụ đặc thù cao (sản xuất quy mô lớn, chuỗi bán lẻ phức tạp) cần thêm
   module và quy trình riêng cho ngành. Trong phạm vi đồ án, nhóm ưu tiên hoàn thiện và giữ ổn định các
   luồng nghiệp vụ chung.

## 6. Bảng số liệu chốt (đo một lần, cùng ngày, dùng cho mọi chương)

| Chỉ số | Cách đo | Giá trị tham khảo hiện có |
|---|---|---|
| Số service | `apps/` | 9 NestJS nghiệp vụ + Gateway + ml-service + web |
| Số test backend | `npm run test:coverage` (Jest) | 1.186 (cổng kiểm tra 28/10/2026) |
| Số test web | Vitest | 194 test / 35 tệp (sau merge 28/10/2026) |
| Số container | `docker compose ps` | Đo lại |
| Số mã lỗi backend | `error-codes.constant.ts` | Đo lại (bản cũ ghi 82) |
| Số tệp có i18n, số ngôn ngữ | `apps/web/src/i18n/locales` | 3 ngôn ngữ; số tệp đo lại |
| Số đoạn RAG đã index | DB `document_chunks` | 300 (28/10/2026) |
| Kết quả đánh giá chatbot, nhận diện | Mục Chương 7 | Chưa đo |

## 7. Danh mục hình cần bổ sung

Vẽ bằng draw.io hoặc PlantUML, xuất PDF/PNG vào `Doc/GraduationReport.figures/` (cũng nằm trong quy
tắc gitignore). Ảnh giao diện chụp từ tổ chức demo.

1. Kiến trúc tổng thể (service, Gateway, Kafka, CSDL theo service, MinIO).
2. Luồng Outbox → Kafka → Analytics → Dashboard.
3. Use case tổng quát; use case theo vai trò.
4. Tuần tự: chấm công kèm nhận diện khuôn mặt.
5. Tuần tự: hỏi Trợ lý ECAP (RAG + gọi công cụ + trích nguồn).
6. Sơ đồ thực thể rút gọn; mô hình RBAC.
7. Ảnh giao diện: dashboard KPI, Kanban, chấm công có badge nhận diện, chatbot trả lời có nguồn, xem
   trước tài liệu, ứng dụng di động, hai tổ chức demo khác ngành.

## 8. Quyết định đã chốt (28/10/2026)

1. Tên ứng dụng di động: **ECAP Mobile** — thay mọi chỗ ghi "CollabNAnalytic (CNA)".
2. Tái cấu trúc theo **khung 8 chương** ở mục 3.
3. Tổ chức demo thứ hai: **nội thất/xây dựng**.
4. Điểm khuôn mặt do client gửi lên: **sửa trước**, rồi ghi "đã khắc phục" ở Chương 6.
5. Mục 2.1: chuyển thành bản ngắn "Hiện trạng và các cách tiếp cận hiện có", **chờ chốt giữ hay bỏ**.
6. Khoa không có mẫu, không giới hạn trang: ưu tiên trình bày **đủ**, viết bằng LaTeX.

## 9. Thứ tự thực hiện sau khi duyệt

1. Sửa các mâu thuẫn ở mục 4 (nhanh, ít rủi ro).
2. Viết 1.2 và 8.3: trả lời câu hỏi của giảng viên (ưu tiên cao nhất).
3. Viết Chương 3 Phân tích yêu cầu và vẽ use case.
4. Cập nhật Chương 2, 4, 5, 6 cho các tính năng mới.
5. Vẽ hình, chụp ảnh giao diện, tạo tổ chức demo thứ hai.
6. Đo Bảng số liệu chốt, viết Chương 7–8, biên dịch LaTeX, đọc soát nhất quán theo mục 2.

## Lịch sử thay đổi tài liệu

- **28/10/2026** — Lập đề cương sửa báo cáo theo nhận xét của giảng viên cùng ngày: phân tích nguyên
  nhân, khung 8 chương, bảng mâu thuẫn theo dòng, khung trả lời câu hỏi về doanh nghiệp mục tiêu, danh
  mục hình, các quyết định cần chốt.
- **29/10/2026** — Thực hiện: `GraduationReport.tex` (gốc) + 9 tệp trong `GraduationReport.chapters/`, 9 sơ đồ
  TikZ, 11 ảnh giao diện trong `GraduationReport.figures/`; số liệu mục 6 đo cùng ngày (1.457 kiểm thử, 26
  container, 143 mã lỗi, 304 đoạn RAG). Chưa làm: đánh giá định lượng chatbot, hiệu chỉnh ngưỡng khuôn mặt (ghi
  là giới hạn ở Chương 7, 8). Bản cũ: `GraduationReport.v1-25-08-2026.tex/.pdf`.
