import 'package:flutter/material.dart';
import '../../../services/admin_service.dart';
import '../../../theme/app_theme.dart';

/// Port of the result-details modal in AdminDashboard.tsx (handleViewResultDetails),
/// including the proctoring session log (violations + snapshots) when available.
class ResultDetailsDialog extends StatefulWidget {
  final Map<String, dynamic> result;
  const ResultDetailsDialog({super.key, required this.result});

  @override
  State<ResultDetailsDialog> createState() => _ResultDetailsDialogState();
}

class _ResultDetailsDialogState extends State<ResultDetailsDialog> {
  Map<String, dynamic>? _session;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final examId = (widget.result['exam_id'] ?? widget.result['examId'])?.toString();
    final studentId = (widget.result['student_id'] ?? widget.result['studentId'])?.toString();
    if (examId != null && studentId != null) {
      try {
        _session = await AdminService.instance.fetchProctoringSession(examId, studentId);
      } catch (_) {}
    }
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _restoreSession() async {
    final sessionId = (_session?['_id'] ?? _session?['id'])?.toString();
    if (sessionId == null) return;
    try {
      await AdminService.instance.restoreProctoringSession(sessionId);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Session restored. Student can resume.')));
        Navigator.of(context).pop();
      }
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final r = widget.result;
    final violations = (_session?['violations'] as List?) ?? [];
    final snapshots = (_session?['snapshots'] as List?) ?? [];

    return Dialog(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 520, maxHeight: 640),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Padding(padding: EdgeInsets.all(16), child: Text('Result Details', style: TextStyle(fontSize: 17, fontWeight: FontWeight.bold))),
            const Divider(height: 1),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Row(children: [
                    Expanded(child: _statBox('Score', '${r['score'] ?? 0}', AppColors.indigo600)),
                    const SizedBox(width: 8),
                    Expanded(child: _statBox('Correct', '${r['correct_count'] ?? 0}', AppColors.emerald600)),
                    const SizedBox(width: 8),
                    Expanded(child: _statBox('Wrong', '${r['wrong_count'] ?? 0}', AppColors.rose600)),
                    const SizedBox(width: 8),
                    Expanded(child: _statBox('Skipped', '${r['unattempted_count'] ?? 0}', AppColors.slate600)),
                  ]),
                  const SizedBox(height: 16),
                  Text('Status: ${(r['status'] ?? '').toString().replaceAll('_', ' ').toUpperCase()}'),
                  if (_loading) const Padding(padding: EdgeInsets.symmetric(vertical: 20), child: Center(child: CircularProgressIndicator())),
                  if (!_loading && _session != null) ...[
                    const Divider(height: 24),
                    const Text('Proctoring Log', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15)),
                    const SizedBox(height: 8),
                    Text('Total freeze time: ${((_session!['totalFrozenMs'] as num?) ?? 0) ~/ 1000}s'),
                    Text('Session status: ${_session!['status'] ?? '-'}'),
                    if (_session!['autoSubmitted'] == true) ...[
                      const SizedBox(height: 8),
                      ElevatedButton(
                        style: ElevatedButton.styleFrom(backgroundColor: AppColors.rose100, foregroundColor: AppColors.rose700),
                        onPressed: _restoreSession,
                        child: const Text('Restore Attempt'),
                      ),
                    ],
                    if (violations.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      Text('Violations (${violations.length})', style: const TextStyle(fontWeight: FontWeight.bold, color: AppColors.rose600)),
                      ...violations.map((v) => Padding(
                            padding: const EdgeInsets.symmetric(vertical: 4),
                            child: Text('${(v['type'] ?? '').toString().replaceAll('_', ' ')} — ${v['timestamp'] ?? ''}'),
                          )),
                    ],
                    const SizedBox(height: 12),
                    Text('Snapshots: ${snapshots.length}'),
                  ],
                ],
              ),
            ),
            const Divider(height: 1),
            Padding(
              padding: const EdgeInsets.all(12),
              child: SizedBox(
                width: double.infinity,
                child: ElevatedButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Close')),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _statBox(String label, String value, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 10),
      decoration: BoxDecoration(color: color.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(10)),
      child: Column(children: [
        Text(value, style: TextStyle(color: color, fontWeight: FontWeight.bold, fontSize: 18)),
        Text(label, style: TextStyle(color: color, fontSize: 11)),
      ]),
    );
  }
}
