import 'package:flutter/material.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import '../../../config/app_config.dart';
import '../../../services/admin_service.dart';
import '../../../theme/app_theme.dart';

/// Port of LiveTracking.tsx: pick an exam, then watch students enter/submit
/// in real time via the same 'examStatsUpdate'/'examStatsCleared' socket events.
class LiveTrackingTab extends StatefulWidget {
  final List<Map<String, dynamic>> exams;
  const LiveTrackingTab({super.key, required this.exams});

  @override
  State<LiveTrackingTab> createState() => _LiveTrackingTabState();
}

class _LiveTrackingTabState extends State<LiveTrackingTab> {
  String? _selectedExamId;
  String? _departmentFilter;
  List<Map<String, dynamic>> _records = [];
  bool _loading = false;
  io.Socket? _socket;

  Future<void> _selectExam(String? examId) async {
    _socket?.dispose();
    _socket = null;
    setState(() {
      _selectedExamId = examId;
      _departmentFilter = null;
      _records = [];
    });
    if (examId == null) return;

    setState(() => _loading = true);
    try {
      _records = await AdminService.instance.fetchExamStats(examId);
    } catch (_) {}
    if (mounted) setState(() => _loading = false);

    if (!AppConfig.isConfigured) return;
    _socket = io.io(
      AppConfig.baseUrl,
      io.OptionBuilder()
          .setPath('/socket.io')
          .setTransports(['websocket'])
          .setExtraHeaders({'ngrok-skip-browser-warning': 'true'})
          .disableAutoConnect()
          .build(),
    );
    _socket!.onConnect((_) => _socket!.emit('joinRoom', 'exam:$examId'));
    _socket!.on('examStatsUpdate', (update) {
      if (update is! Map || update['examId'] != examId) return;
      final student = Map<String, dynamic>.from(update['student'] ?? {});
      final idx = _records.indexWhere((r) => r['studentId'] == student['studentId']);
      final merged = <String, dynamic>{
        ...idx != -1 ? _records[idx] : <String, dynamic>{},
        ...student,
        'department': update['department'],
      };
      setState(() {
        if (idx != -1) {
          _records[idx] = merged;
        } else {
          _records.add(merged);
        }
      });
    });
    _socket!.on('examStatsCleared', (data) {
      setState(() {
        if (data is Map && data['studentId'] != null) {
          _records.removeWhere((r) => r['studentId'] == data['studentId']);
        } else {
          _records = [];
        }
      });
    });
    _socket!.connect();
  }

  Future<void> _deleteRecord(String studentId) async {
    if (_selectedExamId == null) return;
    try {
      await AdminService.instance.deleteExamStat(_selectedExamId!, studentId: studentId);
      setState(() => _records.removeWhere((r) => r['studentId'] == studentId));
    } catch (_) {}
  }

  Future<void> _clearAll() async {
    if (_selectedExamId == null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Clear All Data'),
        content: const Text('Clear ALL live tracking data for this exam?'),
        actions: [
          TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Cancel')),
          ElevatedButton(style: ElevatedButton.styleFrom(backgroundColor: AppColors.rose600), onPressed: () => Navigator.of(context).pop(true), child: const Text('Clear')),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await AdminService.instance.deleteExamStat(_selectedExamId!);
      setState(() => _records = []);
    } catch (_) {}
  }

  @override
  void dispose() {
    _socket?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final departments = _records.map((r) => r['department']?.toString() ?? '').where((d) => d.isNotEmpty).toSet().toList()..sort();
    final filtered = _departmentFilter == null ? _records : _records.where((r) => r['department'] == _departmentFilter).toList();
    final submitted = filtered.where((r) => r['submittedAt'] != null).length;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        DropdownButtonFormField<String>(
          initialValue: _selectedExamId,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'Select Exam to Monitor'),
          items: widget.exams.map((e) {
            final id = (e['id'] ?? e['_id']).toString();
            return DropdownMenuItem(value: id, child: Text(e['title']?.toString() ?? '', overflow: TextOverflow.ellipsis));
          }).toList(),
          onChanged: _selectExam,
        ),
        if (_selectedExamId != null) ...[
          const SizedBox(height: 12),
          DropdownButtonFormField<String?>(
            initialValue: _departmentFilter,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'Filter by Department'),
            items: [
              const DropdownMenuItem(value: null, child: Text('All Departments')),
              ...departments.map((d) => DropdownMenuItem(value: d, child: Text(d))),
            ],
            onChanged: (v) => setState(() => _departmentFilter = v),
          ),
          const SizedBox(height: 16),
          Row(children: [
            Expanded(child: Text('Logged In: ${filtered.length}   Submitted: $submitted', style: const TextStyle(fontWeight: FontWeight.bold))),
            if (_records.isNotEmpty)
              TextButton.icon(onPressed: _clearAll, icon: const Icon(Icons.delete_sweep, size: 18, color: AppColors.rose600), label: const Text('Clear All')),
          ]),
          if (_loading) const Padding(padding: EdgeInsets.symmetric(vertical: 24), child: Center(child: CircularProgressIndicator())),
          if (!_loading && filtered.isEmpty)
            const Padding(padding: EdgeInsets.symmetric(vertical: 24), child: Center(child: Text('No student activity recorded yet.', style: TextStyle(color: AppColors.slate500)))),
          ...filtered.map((r) => Container(
                margin: const EdgeInsets.only(bottom: 8),
                decoration: BoxDecoration(color: AppColors.white, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.slate200)),
                child: ListTile(
                  title: Text(r['studentName']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.bold)),
                  subtitle: Text('${r['studentNumber'] ?? ''} • ${r['department'] ?? ''}'),
                  trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: r['submittedAt'] != null ? AppColors.emerald100 : AppColors.indigo100,
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Text(
                        r['submittedAt'] != null ? 'Submitted' : 'In Progress',
                        style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: r['submittedAt'] != null ? AppColors.emerald700 : AppColors.indigo700),
                      ),
                    ),
                    IconButton(icon: const Icon(Icons.delete_outline, size: 18, color: AppColors.rose500), onPressed: () => _deleteRecord(r['studentId'].toString())),
                  ]),
                ),
              )),
        ] else
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 40),
            child: Center(child: Text('Select an exam to monitor live stats.', style: TextStyle(color: AppColors.slate500))),
          ),
      ],
    );
  }
}
