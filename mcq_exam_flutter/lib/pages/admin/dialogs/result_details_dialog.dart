import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../../constants/permissions.dart';
import '../../../core/widgets/widgets.dart';
import '../../../services/admin_service.dart';
import '../../../services/permissions_service.dart';
import '../../../theme/app_theme.dart';

/// Port of the result-details modal in AdminDashboard.tsx
/// (handleViewResultDetails), including the proctoring session log.
class ResultDetailsDialog extends StatefulWidget {
  final Map<String, dynamic> result;
  final String studentName;
  final String examTitle;
  const ResultDetailsDialog({super.key, required this.result, required this.studentName, required this.examTitle});

  @override
  State<ResultDetailsDialog> createState() => _ResultDetailsDialogState();
}

class _ResultDetailsDialogState extends State<ResultDetailsDialog> {
  Map<String, dynamic>? _session;
  bool _loading = true;
  bool _restoring = false;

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
        final s = await AdminService.instance.fetchProctoringSession(examId, studentId);
        // No session -> server sends `null`, which ApiClient wraps as {data: null}.
        if (s['_id'] != null || s['id'] != null) _session = s;
      } catch (_) {}
    }
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _restoreSession() async {
    final sessionId = (_session?['_id'] ?? _session?['id'])?.toString();
    if (sessionId == null) return;
    setState(() => _restoring = true);
    try {
      await AdminService.instance.restoreProctoringSession(sessionId);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Session restored. Student can resume.')));
      Navigator.of(context).pop();
    } catch (_) {
      if (!mounted) return;
      setState(() => _restoring = false);
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to restore session')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final r = widget.result;
    final violations = (_session?['violations'] as List?) ?? const [];
    final snapshots = (_session?['snapshots'] as List?) ?? const [];
    final canRestore = PermissionsService.instance.has(Permissions.proctoringRestoreSession);

    return Dialog(
      insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 520),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(24, 22, 12, 4),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(widget.studentName, style: theme.textTheme.titleLarge),
                        Text('${r['enrollment_number'] ?? '-'} · ${widget.examTitle}',
                            maxLines: 2, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodySmall),
                      ],
                    ),
                  ),
                  IconButton(tooltip: 'Close', icon: const Icon(Icons.close), onPressed: () => Navigator.of(context).pop()),
                ],
              ),
            ),
            Flexible(
              child: ListView(
                shrinkWrap: true,
                padding: const EdgeInsets.fromLTRB(24, 12, 24, 24),
                children: [
                  Row(children: [
                    Expanded(child: _stat('Score', r['score'], Tone.primary)),
                    const SizedBox(width: 8),
                    Expanded(child: _stat('Correct', r['correct_count'], Tone.success)),
                    const SizedBox(width: 8),
                    Expanded(child: _stat('Wrong', r['wrong_count'], Tone.danger)),
                    const SizedBox(width: 8),
                    Expanded(child: _stat('Skipped', r['unattempted_count'], Tone.neutral)),
                  ]),
                  const SizedBox(height: 12),
                  Wrap(spacing: 6, runSpacing: 6, children: [
                    StatusChip((r['status'] ?? '').toString().replaceAll('_', ' '),
                        tone: r['status'] == 'auto_submitted' ? Tone.warning : Tone.success),
                    if (r['submitted_at'] != null && DateTime.tryParse('${r['submitted_at']}') != null)
                      StatusChip(DateFormat('dd MMM, hh:mm a').format(DateTime.parse('${r['submitted_at']}').toLocal()),
                          icon: Icons.schedule),
                  ]),
                  if (_loading) const Padding(padding: EdgeInsets.symmetric(vertical: 24), child: Center(child: CircularProgressIndicator())),
                  if (!_loading && _session != null) ...[
                    const SizedBox(height: 8),
                    const SectionHeader('Proctoring log'),
                    AppCard(
                      color: theme.colorScheme.surfaceContainerLow,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          _kv('Total freeze time', '${((_session!['totalFrozenMs'] as num?) ?? 0) ~/ 1000}s'),
                          _kv('Session status', '${_session!['status'] ?? '-'}'),
                          _kv('Snapshots', '${snapshots.length}'),
                          if (_session!['autoSubmitted'] == true && canRestore) ...[
                            const SizedBox(height: 10),
                            WarningBanner(
                              title: 'Auto-submitted',
                              message: 'This attempt was ended by proctoring.',
                              action: TextButton(
                                onPressed: _restoring ? null : _restoreSession,
                                child: _restoring
                                    ? const SizedBox(height: 16, width: 16, child: CircularProgressIndicator(strokeWidth: 2))
                                    : const Text('Restore'),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    if (violations.isNotEmpty) ...[
                      SectionHeader('Violations (${violations.length})'),
                      for (final v in violations)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 6),
                          child: Row(children: [
                            Icon(Icons.report_outlined, size: 18, color: theme.colorScheme.error),
                            const SizedBox(width: 8),
                            Expanded(child: Text((v['type'] ?? '').toString().replaceAll('_', ' '))),
                            Text(
                              DateTime.tryParse('${v['timestamp']}') != null
                                  ? DateFormat('hh:mm:ss a').format(DateTime.parse('${v['timestamp']}').toLocal())
                                  : '',
                              style: theme.textTheme.bodySmall,
                            ),
                          ]),
                        ),
                    ],
                  ],
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _stat(String label, dynamic value, Tone tone) {
    final c = tone.colors;
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 10),
      decoration: BoxDecoration(color: c.background, borderRadius: BorderRadius.circular(AppRadius.field)),
      child: Column(children: [
        Text('${value ?? 0}', style: TextStyle(color: c.foreground, fontWeight: FontWeight.w800, fontSize: 18)),
        Text(label, style: TextStyle(color: c.foreground, fontSize: 11, fontWeight: FontWeight.w600)),
      ]),
    );
  }

  Widget _kv(String k, String v) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 3),
        child: Row(children: [
          Expanded(child: Text(k, style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant))),
          Text(v, style: const TextStyle(fontWeight: FontWeight.w700)),
        ]),
      );
}
