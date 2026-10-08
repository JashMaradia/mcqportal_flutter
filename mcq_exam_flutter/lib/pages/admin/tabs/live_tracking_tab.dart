import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import '../../../config/app_config.dart';
import '../../../core/widgets/widgets.dart';
import '../../../services/admin_service.dart';
import '../../../theme/app_theme.dart';
import '../admin_lookup.dart';

/// Port of LiveTracking.tsx: pick an exam, then watch students enter/submit
/// in real time via the same 'examStatsUpdate'/'examStatsCleared' events.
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
  final Set<String> _hidden = {};
  bool _loading = false;
  io.Socket? _socket;

  Future<void> _selectExam(String? examId) async {
    _socket?.dispose();
    _socket = null;
    setState(() {
      _selectedExamId = examId;
      _departmentFilter = null;
      _records = [];
      _hidden.clear();
    });
    if (examId == null) return;
    await _load(examId);
    if (!mounted || _selectedExamId != examId) return;

    _socket = io.io(
      AppConfig.baseUrl,
      io.OptionBuilder()
          .setPath('/socket.io')
          .setTransports(['websocket'])
          .setExtraHeaders({'ngrok-skip-browser-warning': 'true'})
          .disableAutoConnect()
          .build(),
    );
    _socket!.onConnect((_) => _socket?.emit('joinRoom', 'exam:$examId'));
    _socket!.on('examStatsUpdate', (update) {
      if (!mounted || update is! Map || update['examId'] != examId) return;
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
      if (!mounted) return;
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

  Future<void> _load(String examId) async {
    setState(() => _loading = true);
    try {
      final records = await AdminService.instance.fetchExamStats(examId);
      if (mounted && _selectedExamId == examId) _records = records;
    } catch (_) {}
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _clearAll() async {
    final examId = _selectedExamId;
    if (examId == null) return;
    final ok = await confirmDestructive(
      context,
      title: 'Clear live data?',
      message: 'All live tracking records for this exam will be removed.',
      confirmLabel: 'Clear',
    );
    if (!ok) return;
    try {
      await AdminService.instance.deleteExamStat(examId);
      if (mounted) setState(() => _records = []);
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to clear records')));
    }
  }

  @override
  void dispose() {
    _socket?.dispose();
    super.dispose();
  }

  String _time(dynamic v, String pattern) {
    final d = DateTime.tryParse('${v ?? ''}');
    return d == null ? '' : DateFormat(pattern).format(d.toLocal());
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final visible = _records.where((r) => !_hidden.contains('${r['studentId']}')).toList();
    final departments = visible.map((r) => r['department']?.toString() ?? '').where((d) => d.isNotEmpty).toSet().toList()..sort();
    final filtered = _departmentFilter == null ? visible : visible.where((r) => r['department'] == _departmentFilter).toList();
    final submitted = filtered.where((r) => r['submittedAt'] != null).length;

    return RefreshIndicator(
      onRefresh: () => _selectedExamId == null ? Future.value() : _load(_selectedExamId!),
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
        children: [
          DropdownButtonFormField<String>(
            initialValue: _selectedExamId,
            isExpanded: true,
            decoration: const InputDecoration(labelText: 'Exam to monitor', prefixIcon: Icon(Icons.quiz_outlined)),
            items: [
              for (final e in widget.exams)
                DropdownMenuItem(value: idOf(e), child: Text(e['title']?.toString() ?? '', overflow: TextOverflow.ellipsis)),
            ],
            onChanged: _selectExam,
          ),
          if (_selectedExamId == null)
            const EmptyState(icon: Icons.sensors_outlined, title: 'Pick an exam', hint: 'Live entries and submissions will stream in here.')
          else ...[
            if (departments.isNotEmpty)
              SizedBox(
                height: 52,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(vertical: 8),
                  children: [
                    ChoiceChip(label: const Text('All'), selected: _departmentFilter == null, onSelected: (_) => setState(() => _departmentFilter = null)),
                    for (final d in departments) ...[
                      const SizedBox(width: 8),
                      ChoiceChip(label: Text(d), selected: _departmentFilter == d, onSelected: (_) => setState(() => _departmentFilter = d)),
                    ],
                  ],
                ),
              ),
            const SizedBox(height: 8),
            Row(children: [
              Expanded(child: _counter(theme, 'Logged in', filtered.length, Tone.primary, Icons.login)),
              const SizedBox(width: 10),
              Expanded(child: _counter(theme, 'Submitted', submitted, Tone.success, Icons.task_alt)),
            ]),
            SectionHeader('Students', actionLabel: visible.isNotEmpty ? 'Clear all' : null, onAction: _clearAll),
            if (_loading) const SkeletonList(count: 3, padding: EdgeInsets.zero),
            if (!_loading && filtered.isEmpty)
              const EmptyState(icon: Icons.person_search_outlined, title: 'No activity yet', hint: 'Students appear as soon as they enter the exam.'),
            for (final r in filtered) _recordTile(theme, r),
          ],
        ],
      ),
    );
  }

  Widget _counter(ThemeData theme, String label, int value, Tone tone, IconData icon) {
    final c = tone.colors;
    return AppCard(
      padding: const EdgeInsets.all(14),
      child: Row(children: [
        Container(
          padding: const EdgeInsets.all(8),
          decoration: BoxDecoration(color: c.background, borderRadius: BorderRadius.circular(AppRadius.field)),
          child: Icon(icon, color: c.foreground, size: 20),
        ),
        const SizedBox(width: 12),
        Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('$value', style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
          Text(label, style: theme.textTheme.labelMedium),
        ]),
      ]),
    );
  }

  Widget _recordTile(ThemeData theme, Map<String, dynamic> r) {
    final studentId = '${r['studentId']}';
    final examId = _selectedExamId!;
    final done = r['submittedAt'] != null;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: SwipeToDelete(
        itemId: studentId,
        enabled: true,
        undoMessage: 'Tracking record removed',
        onHide: () => setState(() => _hidden.add(studentId)),
        onRestore: () {
          if (mounted) setState(() => _hidden.remove(studentId));
        },
        onCommit: () async {
          await AdminService.instance.deleteExamStat(examId, studentId: studentId);
          if (mounted) {
            setState(() {
              _records.removeWhere((x) => '${x['studentId']}' == studentId);
              _hidden.remove(studentId);
            });
          }
        },
        child: AppCard(
          child: Row(children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${r['studentName'] ?? ''}', style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700)),
                Text(
                  [r['studentNumber'], r['department']].where((v) => (v ?? '').toString().isNotEmpty).join(' · '),
                  style: TextStyle(color: theme.colorScheme.onSurfaceVariant, fontSize: 13),
                ),
                if (r['enteredAt'] != null)
                  Text('Entered ${_time(r['enteredAt'], 'hh:mm:ss a')}', style: theme.textTheme.bodySmall),
              ]),
            ),
            done
                ? StatusChip('Submitted ${_time(r['submittedAt'], 'hh:mm a')}', tone: Tone.success)
                : const StatusChip('In progress', tone: Tone.primary, dot: true),
          ]),
        ),
      ),
    );
  }
}
