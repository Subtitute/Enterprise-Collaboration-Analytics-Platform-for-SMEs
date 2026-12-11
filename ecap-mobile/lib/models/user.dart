/// Khop voi toPublicUser() cua AuthService (apps/iam-service) - khong bao gio co passwordHash.
class AppUser {
  final String id;
  final String email;
  final String fullName;
  final String organizationId;
  final String? departmentId;
  final List<String> roleNames;
  // 08/12/2026: chuc danh + pham vi du lieu rong nhat trong cac vai tro ('organization'|'department'|'self').
  final String? jobTitle;
  final String dataScope;

  AppUser({
    required this.id,
    required this.email,
    required this.fullName,
    required this.organizationId,
    required this.departmentId,
    required this.roleNames,
    this.jobTitle,
    this.dataScope = 'self',
  });

  /// 08/12/2026: ten hien thi cua 4 vai tro he thong (ten co dinh), vai tro tu tao giu nguyen ten.
  static const Map<String, String> _systemRoleLabels = {
    'Org Admin': 'Quản trị viên tổ chức',
    'Director': 'Giám đốc',
    'Manager': 'Trưởng phòng',
    'Employee': 'Nhân viên',
  };

  List<String> get roleLabels => roleNames.map((name) => _systemRoleLabels[name] ?? name).toList();

  String get dataScopeLabel => switch (dataScope) {
        'organization' => 'Toàn doanh nghiệp',
        'department' => 'Phòng ban phụ trách',
        _ => 'Cá nhân',
      };

  factory AppUser.fromJson(Map<String, dynamic> json) {
    final roles = (json['roles'] as List<dynamic>? ?? [])
        .map((r) => (r as Map<String, dynamic>)['name'] as String)
        .toList();
    return AppUser(
      id: json['id'] as String,
      email: json['email'] as String,
      fullName: json['fullName'] as String,
      organizationId: json['organizationId'] as String,
      departmentId: json['departmentId'] as String?,
      roleNames: roles,
      jobTitle: json['jobTitle'] as String?,
      dataScope: (json['dataScope'] as String?) ?? 'self',
    );
  }
}
