import 'package:flutter/material.dart';
import '../../../core/widgets/widgets.dart';
import '../../../services/admin_service.dart';
import '../../../theme/app_theme.dart';

/// Port of the "Proctoring Configuration" modal in AdminDashboard.tsx.
class ProctoringDialog extends StatefulWidget {
  final String examId;
  final String? examTitle;
  final List<Map<String, dynamic>> students;
  const ProctoringDialog({super.key, required this.examId, required this.students, this.examTitle});

  @override
  State<ProctoringDialog> createState() => _ProctoringDialogState();
}

class _ProctoringDialogState extends State<ProctoringDialog> {
  final List<String> _enrollments = [];
  final _enrollmentCtrl = TextEditingController();
  final _snapshotCtrl = TextEditingController(text: '60');
  final _obstructionCtrl = TextEditingController(text: '2');
  bool _loading = true;
  bool _saving = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final config = await AdminService.instance.fetchProctoringConfig(widget.examId);
      _enrollments.addAll(((config['enrollmentNumbers'] as List?) ?? []).map((e) => e.toString()));
      _snapshotCtrl.text = '${(config['snapshotIntervalSec'] as num?)?.toInt() ?? 60}';
      _obstructionCtrl.text = '${(config['obstructionThresholdSec'] as num?)?.toInt() ?? 2}';
    } catch (_) {}
    if (mounted) setState(() => _loading = false);
  }

  void _addTokens(String raw) {
    final tokens = raw.split(RegExp(r'[\s,;]+')).map((t) => t.trim().toUpperCase()).where((t) => t.isNotEmpty);
    setState(() {
      for (final t in tokens) {
        if (!_enrollments.contains(t)) _enrollments.add(t);
      }
      _enrollmentCtrl.clear();
    });
  }

  void _addAllStudents() {
    setState(() {
      for (final s in widget.students) {
        final enr = (s['enrollment_number'] ?? '').toString().trim().toUpperCase();
        if (enr.isNotEmpty && !_enrollments.contains(enr)) _enrollments.add(enr);
      }
    });
  }

  Future<void> _save() async {
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await AdminService.instance.saveProctoringConfig({
        'examId': widget.examId,
        'enrollmentNumbers': _enrollments,
        'snapshotIntervalSec': int.tryParse(_snapshotCtrl.text.trim()) ?? 60,
        'obstructionThresholdSec': int.tryParse(_obstructionCtrl.text.trim()) ?? 2,
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Proctoring configuration saved')));
      Navigator.of(context).pop();
    } catch (_) {
      if (mounted) {
        setState(() {
          _saving = false;
          _error = 'Failed to save configuration';
        });
      }
    }
  }

  @override
  void dispose() {
    _enrollmentCtrl.dispose();
    _snapshotCtrl.dispose();
    _obstructionCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Dialog(
      insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 520),
        child: _loading
            ? const Padding(padding: EdgeInsets.all(48), child: Center(child: CircularProgressIndicator()))
            : Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Padding(
                    padding: const EdgeInsets.fromLTRB(24, 22, 12, 4),
                    child: Row(
                      children: [
                        Icon(Icons.videocam_outlined, color: theme.colorScheme.primary),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('Proctoring', style: theme.textTheme.titleLarge),
                              if (widget.examTitle != null)
                                Text(widget.examTitle!, maxLines: 1, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodySmall),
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
                      padding: const EdgeInsets.fromLTRB(24, 12, 24, 8),
                      children: [
                        WarningBanner(
                          tone: _enrollments.isEmpty ? Tone.warning : Tone.primary,
                          icon: _enrollments.isEmpty ? Icons.videocam_off_outlined : Icons.gps_fixed,
                          message: _enrollments.isEmpty
                              ? 'No students selected — camera proctoring is off for everyone on this exam.'
                              : 'Targeted proctoring for ${_enrollments.length} student(s). Everyone else takes the exam without a camera.',
                        ),
                        const SizedBox(height: 16),
                        TextField(
                          controller: _enrollmentCtrl,
                          textCapitalization: TextCapitalization.characters,
                          onSubmitted: _addTokens,
                          decoration: InputDecoration(
                            labelText: 'Add enrollment numbers',
                            hintText: 'STU001, STU002 or paste a list',
                            prefixIcon: const Icon(Icons.badge_outlined),
                            suffixIcon: IconButton(
                              tooltip: 'Add',
                              icon: const Icon(Icons.add_circle_outline),
                              onPressed: () => _addTokens(_enrollmentCtrl.text),
                            ),
                          ),
                        ),
                        const SizedBox(height: 10),
                        Wrap(spacing: 8, runSpacing: 8, children: [
                          if (widget.students.isNotEmpty)
                            ActionChip(
                              avatar: const Icon(Icons.group_add_outlined, size: 18),
                              label: Text('Add all students (${widget.students.length})'),
                              onPressed: _addAllStudents,
                            ),
                          if (_enrollments.isNotEmpty)
                            ActionChip(
                              avatar: const Icon(Icons.clear_all, size: 18),
                              label: const Text('Clear list'),
                              onPressed: () => setState(_enrollments.clear),
                            ),
                        ]),
                        const SizedBox(height: 10),
                        if (_enrollments.isNotEmpty)
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              for (final enr in _enrollments)
                                InputChip(label: Text(enr), onDeleted: () => setState(() => _enrollments.remove(enr))),
                            ],
                          ),
                        const SizedBox(height: 16),
                        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Expanded(
                            child: TextField(
                              controller: _snapshotCtrl,
                              keyboardType: TextInputType.number,
                              decoration: const InputDecoration(labelText: 'Snapshot every', suffixText: 'sec'),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: TextField(
                              controller: _obstructionCtrl,
                              keyboardType: TextInputType.number,
                              decoration: const InputDecoration(labelText: 'Freeze after', suffixText: 'sec'),
                            ),
                          ),
                        ]),
                        if (_error != null) ...[
                          const SizedBox(height: 12),
                          WarningBanner(message: _error!, icon: Icons.error_outline),
                        ],
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(24, 12, 24, 20),
                    child: FilledButton(
                      onPressed: _saving ? null : _save,
                      child: _saving
                          ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                          : const Text('Save Configuration'),
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}
