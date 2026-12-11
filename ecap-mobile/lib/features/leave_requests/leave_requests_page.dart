import 'package:flutter/material.dart';

import '../../core/api_client.dart';
import '../../core/date_format.dart';
import '../../models/leave_request.dart';
import '../../models/paginated_response.dart';

class LeaveRequestsPage extends StatefulWidget {
  final ApiClient apiClient;

  const LeaveRequestsPage({super.key, required this.apiClient});

  @override
  State<LeaveRequestsPage> createState() => _LeaveRequestsPageState();
}

class _LeaveRequestsPageState extends State<LeaveRequestsPage> {
  List<LeaveRequest> _requests = [];
  bool _loading = true;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _errorMessage = null;
    });
    try {
      final json = await widget.apiClient.get('/leave-requests/me', query: {'limit': 50});
      final page = PaginatedResponse.fromJson(json, LeaveRequest.fromJson);
      setState(() => _requests = page.data);
    } on ApiException catch (e) {
      setState(() => _errorMessage = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _openCreateDialog() async {
    final created = await showDialog<bool>(
      context: context,
      builder: (context) => _NewLeaveRequestDialog(apiClient: widget.apiClient),
    );
    // 25/08/2026: fix code review Minor (phat hien qua dot ra soat toan du an lan 3) - _load() goi
    // setState() NGAY dong dau tien, khong tu kiem tra mounted - can kiem tra o day truoc vi widget
    // co the da bi dispose trong luc showDialog() dang mo (vd nguoi dung dang xuat tu 1 tab khac).
    if (created == true && mounted) _load();
  }

  /// 10/12/2026: khoang nghi kem nua ngay, vd "Chiều 14/12/2026 → Sáng 16/12/2026".
  String _rangeLabel(LeaveRequest r) {
    if (r.startDate == r.endDate) {
      if (r.endMorning) return 'Sáng ${formatDateVi(r.startDate)}';
      if (r.startAfternoon) return 'Chiều ${formatDateVi(r.startDate)}';
      return formatDateVi(r.startDate);
    }
    final from = '${r.startAfternoon ? 'Chiều ' : ''}${formatDateVi(r.startDate)}';
    final to = '${r.endMorning ? 'Sáng ' : ''}${formatDateVi(r.endDate)}';
    return '$from → $to';
  }

  Color _statusColor(LeaveRequestStatus status) {
    switch (status) {
      case LeaveRequestStatus.approved:
        return Colors.green;
      case LeaveRequestStatus.rejected:
        return Colors.red;
      case LeaveRequestStatus.cancelled:
        return Colors.grey;
      case LeaveRequestStatus.pending:
        return Colors.orange;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Nghỉ phép')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _openCreateDialog,
        icon: const Icon(Icons.add),
        label: const Text('Tạo yêu cầu'),
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (_errorMessage != null) Text(_errorMessage!, style: const TextStyle(color: Colors.red)),
                  if (_requests.isEmpty) const Text('Chưa có yêu cầu nghỉ phép nào'),
                  ..._requests.map(
                    (r) => Card(
                      child: ListTile(
                        title: Text(_rangeLabel(r)),
                        subtitle: Text('${leaveTypeLabelVi(r.leaveType)}\n${r.reason}'),
                        isThreeLine: true,
                        trailing: Chip(
                          label: Text(leaveRequestStatusLabelVi(r.status)),
                          backgroundColor: _statusColor(r.status).withValues(alpha: 0.15),
                          labelStyle: TextStyle(color: _statusColor(r.status)),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}

class _NewLeaveRequestDialog extends StatefulWidget {
  final ApiClient apiClient;

  const _NewLeaveRequestDialog({required this.apiClient});

  @override
  State<_NewLeaveRequestDialog> createState() => _NewLeaveRequestDialogState();
}

class _NewLeaveRequestDialogState extends State<_NewLeaveRequestDialog> {
  DateTime? _startDate;
  DateTime? _endDate;
  final _reasonController = TextEditingController();
  String _leaveType = leaveTypeDefault;
  // 10/12/2026: nghi nua ngay.
  bool _startAfternoon = false;
  bool _endMorning = false;
  bool _submitting = false;
  String? _errorMessage;

  Future<void> _pickDate({required bool isStart}) async {
    final picked = await showDatePicker(
      context: context,
      initialDate: DateTime.now(),
      firstDate: DateTime.now().subtract(const Duration(days: 1)),
      lastDate: DateTime.now().add(const Duration(days: 365)),
    );
    if (picked == null) return;
    setState(() {
      isStart ? _startDate = picked : _endDate = picked;
      _startAfternoon = false;
      _endMorning = false;
    });
  }

  Future<void> _submit() async {
    if (_startDate == null || _endDate == null || _reasonController.text.trim().isEmpty) {
      setState(() => _errorMessage = 'Vui lòng nhập đầy đủ ngày bắt đầu, ngày kết thúc và lý do');
      return;
    }
    // 07/08/2026: backend (CreateLeaveRequestDto) khong kiem tra thu tu 2 ngay - chan ngay o
    // phia client de tranh gui len 1 yeu cau vo ly (ket thuc truoc khi bat dau).
    if (_endDate!.isBefore(_startDate!)) {
      setState(() => _errorMessage = 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu');
      return;
    }
    setState(() {
      _submitting = true;
      _errorMessage = null;
    });
    try {
      await widget.apiClient.postJson('/leave-requests', {
        'startDate': _startDate!.toIso8601String().split('T').first,
        'endDate': _endDate!.toIso8601String().split('T').first,
        'reason': _reasonController.text.trim(),
        'leaveType': _leaveType,
        'startAfternoon': _startAfternoon,
        'endMorning': _endMorning,
      });
      if (mounted) Navigator.of(context).pop(true);
    } on ApiException catch (e) {
      setState(() => _errorMessage = e.message);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  void dispose() {
    _reasonController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Tạo yêu cầu nghỉ phép'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(_startDate == null ? 'Chọn ngày bắt đầu' : formatDateVi(_startDate!.toIso8601String())),
            trailing: const Icon(Icons.calendar_today),
            onTap: () => _pickDate(isStart: true),
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(_endDate == null ? 'Chọn ngày kết thúc' : formatDateVi(_endDate!.toIso8601String())),
            trailing: const Icon(Icons.calendar_today),
            onTap: () => _pickDate(isStart: false),
          ),
          // 10/12/2026: don 1 ngay chon ca ngay/sang/chieu; don nhieu ngay chon nua ngay o ngay dau/cuoi.
          if (_startDate != null && _endDate != null && _startDate == _endDate)
            DropdownButtonFormField<String>(
              initialValue: _startAfternoon ? 'AFTERNOON' : (_endMorning ? 'MORNING' : 'FULL'),
              decoration: const InputDecoration(labelText: 'Thời lượng nghỉ'),
              items: const [
                DropdownMenuItem(value: 'FULL', child: Text('Cả ngày')),
                DropdownMenuItem(value: 'MORNING', child: Text('Buổi sáng')),
                DropdownMenuItem(value: 'AFTERNOON', child: Text('Buổi chiều')),
              ],
              onChanged: (v) => setState(() {
                _startAfternoon = v == 'AFTERNOON';
                _endMorning = v == 'MORNING';
              }),
            ),
          if (_startDate != null && _endDate != null && _startDate!.isBefore(_endDate!)) ...[
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: _startAfternoon,
              title: const Text('Ngày đầu chỉ nghỉ buổi chiều'),
              onChanged: (v) => setState(() => _startAfternoon = v ?? false),
            ),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: _endMorning,
              title: const Text('Ngày cuối chỉ nghỉ buổi sáng'),
              onChanged: (v) => setState(() => _endMorning = v ?? false),
            ),
          ],
          // 04/11/2026: chon loai nghi (mac dinh phep nam) - server dung de tinh so du / kiem tra trung ngay.
          DropdownButtonFormField<String>(
            initialValue: _leaveType,
            decoration: const InputDecoration(labelText: 'Loại nghỉ'),
            items: [
              for (final e in leaveTypeLabelsVi.entries) DropdownMenuItem(value: e.key, child: Text(e.value)),
            ],
            onChanged: (v) => setState(() => _leaveType = v ?? leaveTypeDefault),
          ),
          TextField(
            controller: _reasonController,
            decoration: const InputDecoration(labelText: 'Lý do'),
            maxLines: 3,
          ),
          if (_errorMessage != null) ...[
            const SizedBox(height: 8),
            Text(_errorMessage!, style: const TextStyle(color: Colors.red)),
          ],
        ],
      ),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Hủy')),
        FilledButton(
          onPressed: _submitting ? null : _submit,
          child: _submitting
              ? const SizedBox(height: 16, width: 16, child: CircularProgressIndicator(strokeWidth: 2))
              : const Text('Gửi'),
        ),
      ],
    );
  }
}
