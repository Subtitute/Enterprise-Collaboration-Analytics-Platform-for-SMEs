// 10/12/2026: he thong tai khoan nap san cho moi to chuc, theo Thong tu 133/2016/TT-BTC (che do ke toan doanh
// nghiep nho va vua, con hieu luc nam 2026; thong tu thay the dang o dang du thao). Day chi la du lieu mac dinh:
// ke toan them/sua/ngung dung tai khoan duoc, nen khi van ban moi ban hanh chi can cap nhat danh muc.
//
// balanceSide: ben so du thong thuong (DEBIT/CREDIT), BOTH = luong tinh (theo doi chi tiet), NONE = khong co so du
// cuoi ky (doanh thu, chi phi, 911). tracksPartner: bat buoc chon doi tuong cong no khi hach toan.

export type BalanceSide = 'DEBIT' | 'CREDIT' | 'BOTH' | 'NONE';

export interface CatalogAccount {
  code: string;
  name: string;
  balanceSide: BalanceSide;
  tracksPartner?: boolean;
}

const a = (code: string, name: string, balanceSide: BalanceSide, tracksPartner = false): CatalogAccount => ({
  code,
  name,
  balanceSide,
  tracksPartner,
});

export const TT133_ACCOUNTS: CatalogAccount[] = [
  a('111', 'Tiền mặt', 'DEBIT'),
  a('1111', 'Tiền Việt Nam', 'DEBIT'),
  a('1112', 'Ngoại tệ', 'DEBIT'),
  a('112', 'Tiền gửi ngân hàng', 'DEBIT'),
  a('1121', 'Tiền Việt Nam', 'DEBIT'),
  a('1122', 'Ngoại tệ', 'DEBIT'),
  a('121', 'Chứng khoán kinh doanh', 'DEBIT'),
  a('128', 'Đầu tư nắm giữ đến ngày đáo hạn', 'DEBIT'),
  a('1281', 'Tiền gửi có kỳ hạn', 'DEBIT'),
  a('1288', 'Các khoản đầu tư khác nắm giữ đến ngày đáo hạn', 'DEBIT'),
  a('131', 'Phải thu của khách hàng', 'BOTH', true),
  a('133', 'Thuế GTGT được khấu trừ', 'DEBIT'),
  a('1331', 'Thuế GTGT được khấu trừ của hàng hóa, dịch vụ', 'DEBIT'),
  a('1332', 'Thuế GTGT được khấu trừ của TSCĐ', 'DEBIT'),
  a('136', 'Phải thu nội bộ', 'DEBIT'),
  a('1361', 'Vốn kinh doanh ở đơn vị trực thuộc', 'DEBIT'),
  a('1368', 'Phải thu nội bộ khác', 'DEBIT'),
  a('138', 'Phải thu khác', 'DEBIT'),
  a('1381', 'Tài sản thiếu chờ xử lý', 'DEBIT'),
  a('1386', 'Cầm cố, thế chấp, ký quỹ, ký cược', 'DEBIT'),
  a('1388', 'Phải thu khác', 'BOTH'),
  a('141', 'Tạm ứng', 'DEBIT', true),
  a('151', 'Hàng mua đang đi đường', 'DEBIT'),
  a('152', 'Nguyên liệu, vật liệu', 'DEBIT'),
  a('153', 'Công cụ, dụng cụ', 'DEBIT'),
  a('154', 'Chi phí sản xuất, kinh doanh dở dang', 'DEBIT'),
  a('155', 'Thành phẩm', 'DEBIT'),
  a('156', 'Hàng hóa', 'DEBIT'),
  a('157', 'Hàng gửi đi bán', 'DEBIT'),
  a('211', 'Tài sản cố định', 'DEBIT'),
  a('2111', 'TSCĐ hữu hình', 'DEBIT'),
  a('2112', 'TSCĐ thuê tài chính', 'DEBIT'),
  a('2113', 'TSCĐ vô hình', 'DEBIT'),
  a('214', 'Hao mòn tài sản cố định', 'CREDIT'),
  a('2141', 'Hao mòn TSCĐ hữu hình', 'CREDIT'),
  a('2142', 'Hao mòn TSCĐ thuê tài chính', 'CREDIT'),
  a('2143', 'Hao mòn TSCĐ vô hình', 'CREDIT'),
  a('2147', 'Hao mòn bất động sản đầu tư', 'CREDIT'),
  a('217', 'Bất động sản đầu tư', 'DEBIT'),
  a('228', 'Đầu tư góp vốn vào đơn vị khác', 'DEBIT'),
  a('2281', 'Đầu tư vào công ty liên doanh, liên kết', 'DEBIT'),
  a('2288', 'Đầu tư khác', 'DEBIT'),
  a('229', 'Dự phòng tổn thất tài sản', 'CREDIT'),
  a('2291', 'Dự phòng giảm giá chứng khoán kinh doanh', 'CREDIT'),
  a('2292', 'Dự phòng tổn thất đầu tư vào đơn vị khác', 'CREDIT'),
  a('2293', 'Dự phòng phải thu khó đòi', 'CREDIT'),
  a('2294', 'Dự phòng giảm giá hàng tồn kho', 'CREDIT'),
  a('241', 'Xây dựng cơ bản dở dang', 'DEBIT'),
  a('2411', 'Mua sắm TSCĐ', 'DEBIT'),
  a('2412', 'Xây dựng cơ bản', 'DEBIT'),
  a('2413', 'Sửa chữa lớn TSCĐ', 'DEBIT'),
  a('242', 'Chi phí trả trước', 'DEBIT'),
  a('331', 'Phải trả cho người bán', 'BOTH', true),
  a('333', 'Thuế và các khoản phải nộp Nhà nước', 'CREDIT'),
  a('3331', 'Thuế giá trị gia tăng phải nộp', 'CREDIT'),
  a('33311', 'Thuế GTGT đầu ra', 'CREDIT'),
  a('33312', 'Thuế GTGT hàng nhập khẩu', 'CREDIT'),
  a('3332', 'Thuế tiêu thụ đặc biệt', 'CREDIT'),
  a('3333', 'Thuế xuất, nhập khẩu', 'CREDIT'),
  a('3334', 'Thuế thu nhập doanh nghiệp', 'BOTH'),
  a('3335', 'Thuế thu nhập cá nhân', 'BOTH'),
  a('3336', 'Thuế tài nguyên', 'CREDIT'),
  a('3337', 'Thuế nhà đất, tiền thuê đất', 'CREDIT'),
  a('3338', 'Thuế bảo vệ môi trường và các loại thuế khác', 'CREDIT'),
  a('3339', 'Phí, lệ phí và các khoản phải nộp khác', 'CREDIT'),
  a('334', 'Phải trả người lao động', 'BOTH'),
  a('335', 'Chi phí phải trả', 'CREDIT'),
  a('336', 'Phải trả nội bộ', 'CREDIT'),
  a('3361', 'Phải trả nội bộ về vốn kinh doanh', 'CREDIT'),
  a('3368', 'Phải trả nội bộ khác', 'CREDIT'),
  a('338', 'Phải trả, phải nộp khác', 'CREDIT'),
  a('3381', 'Tài sản thừa chờ giải quyết', 'CREDIT'),
  a('3382', 'Kinh phí công đoàn', 'BOTH'),
  a('3383', 'Bảo hiểm xã hội', 'BOTH'),
  a('3384', 'Bảo hiểm y tế', 'BOTH'),
  a('3385', 'Bảo hiểm thất nghiệp', 'BOTH'),
  a('3386', 'Nhận ký quỹ, ký cược', 'CREDIT'),
  a('3387', 'Doanh thu chưa thực hiện', 'CREDIT'),
  a('3388', 'Phải trả, phải nộp khác', 'BOTH'),
  a('341', 'Vay và nợ thuê tài chính', 'CREDIT'),
  a('3411', 'Các khoản đi vay', 'CREDIT'),
  a('3412', 'Nợ thuê tài chính', 'CREDIT'),
  a('352', 'Dự phòng phải trả', 'CREDIT'),
  a('353', 'Quỹ khen thưởng phúc lợi', 'CREDIT'),
  a('3531', 'Quỹ khen thưởng', 'CREDIT'),
  a('3532', 'Quỹ phúc lợi', 'CREDIT'),
  a('3533', 'Quỹ phúc lợi đã hình thành TSCĐ', 'CREDIT'),
  a('3534', 'Quỹ thưởng ban quản lý điều hành công ty', 'CREDIT'),
  a('356', 'Quỹ phát triển khoa học và công nghệ', 'CREDIT'),
  a('411', 'Vốn đầu tư của chủ sở hữu', 'CREDIT'),
  a('4111', 'Vốn góp của chủ sở hữu', 'CREDIT'),
  a('4112', 'Thặng dư vốn cổ phần', 'CREDIT'),
  a('4118', 'Vốn khác', 'CREDIT'),
  a('413', 'Chênh lệch tỷ giá hối đoái', 'BOTH'),
  a('418', 'Các quỹ thuộc vốn chủ sở hữu', 'CREDIT'),
  a('419', 'Cổ phiếu quỹ', 'DEBIT'),
  a('421', 'Lợi nhuận sau thuế chưa phân phối', 'BOTH'),
  a('4211', 'Lợi nhuận sau thuế chưa phân phối năm trước', 'BOTH'),
  a('4212', 'Lợi nhuận sau thuế chưa phân phối năm nay', 'BOTH'),
  a('511', 'Doanh thu bán hàng và cung cấp dịch vụ', 'NONE'),
  a('5111', 'Doanh thu bán hàng hóa', 'NONE'),
  a('5112', 'Doanh thu bán thành phẩm', 'NONE'),
  a('5113', 'Doanh thu cung cấp dịch vụ', 'NONE'),
  a('5118', 'Doanh thu khác', 'NONE'),
  a('515', 'Doanh thu hoạt động tài chính', 'NONE'),
  a('611', 'Mua hàng', 'NONE'),
  a('631', 'Giá thành sản xuất', 'NONE'),
  a('632', 'Giá vốn hàng bán', 'NONE'),
  a('635', 'Chi phí tài chính', 'NONE'),
  a('642', 'Chi phí quản lý kinh doanh', 'NONE'),
  a('6421', 'Chi phí bán hàng', 'NONE'),
  a('6422', 'Chi phí quản lý doanh nghiệp', 'NONE'),
  a('711', 'Thu nhập khác', 'NONE'),
  a('811', 'Chi phí khác', 'NONE'),
  a('821', 'Chi phí thuế thu nhập doanh nghiệp', 'NONE'),
  a('911', 'Xác định kết quả kinh doanh', 'NONE'),
];

/** Tai khoan cap tren: ma ngan nhat trong danh muc la tien to cua ma nay (vd 33311 -> 3331 -> 333). */
export function parentCodeOf(code: string, codes: Iterable<string>): string | null {
  let best: string | null = null;
  for (const candidate of codes) {
    if (candidate !== code && code.startsWith(candidate) && (!best || candidate.length > best.length)) best = candidate;
  }
  return best;
}

// Ket chuyen cuoi ky (TT133): doanh thu, thu nhap va chi phi ve 911; ket qua ve 4212; dau nam chuyen 4212 -> 4211.
export const CLOSING_REVENUE_PREFIXES = ['511', '515', '711'];
export const CLOSING_EXPENSE_PREFIXES = ['632', '635', '642', '811', '821'];
export const RESULT_ACCOUNT = '911';
export const PROFIT_CURRENT_YEAR = '4212';
export const PROFIT_PRIOR_YEARS = '4211';
