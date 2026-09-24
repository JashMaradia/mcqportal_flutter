import 'package:flutter/material.dart';
import '../../../services/admin_service.dart';
import '../../../theme/app_theme.dart';

/// Port of the "Proctoring Configuration" modal in AdminDashboard.tsx.
class ProctoringDialog extends StatefulWidget {
  final String examId;
  final List<Map<String, dynamic>> students;
  const ProctoringDialog({super.key, required this.examId, required this.students});

  @override
  State<ProctoringDialog> createState() => _ProctoringDialogState();
}

class _ProctoringDialogState extends State<ProctoringDialog> {
  List<String> _enrollments = [];
  int _snapshotIntervalSec = 60;
  int _obstructionThresholdSec = 2;
  final _enrollmentCtrl = TextEditingController();
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final config = await AdminService.instance.fetchProctoringConfig(widget.examId);
      _enrollments = ((config['enrollmentNumbers'] as List?) ?? []).map((e) => e.toString()).toList();
      _snapshotIntervalSec = (config['snapshotIntervalSec'] as num?)?.toInt() ?? 60;
      _obstructionThresholdSec = (config['obstructionThresholdSec'] as num?)?.toInt() ?? 2;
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
    try {
      await AdminService.instance.saveProctoringConfig({
        'examId': widget.examId,
        'enrollmentNumbers': _enrollments,
        'snapshotIntervalSec': _snapshotIntervalSec,
        'obstructionThresholdSec': _obstructionThresholdSec,
      });
      if (mounted) Navigator.of(context).pop();
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to save configuration')));
    }
  }

  @override
  void dispose() {
    _enrollmentCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Dialog(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 480, maxHeight: 640),
        child: _loading
            ? const Padding(padding: EdgeInsets.all(40), child: CircularProgressIndicator())
            : Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Padding(
                    padding: EdgeInsets.all(16),
                    child: Row(children: [
                      Icon(Icons.camera_alt, color: AppColors.indigo600),
                      SizedBox(width: 8),
                      Text('Proctoring Configuration', style: TextStyle(fontSize: 17, fontWeight: FontWeight.bold)),
                    ]),
                  ),
                  const Divider(height: 1),
                  Expanded(
                    child: ListView(
                      padding: const EdgeInsets.all(16),
                      children: [
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: _enrollments.isEmpty ? AppColors.amber100 : AppColors.indigo50,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Text(
                            _enrollments.isEmpty
                                ? 'No students selected — proctoring is disabled for everyone on this exam until you add enrollment numbers below.'
                                : 'Targeted proctoring active for ${_enrollments.length} student(s). Everyone else takes this exam unproctored.',
                            style: const TextStyle(fontSize: 12.5),
                          ),
                        ),
                        const SizedBox(height: 16),
                        Row(children: [
                          Expanded(
                            child: TextField(
                              controller: _enrollmentCtrl,
                              decoration: const InputDecoration(hintText: 'e.g. STU001, STU002 or paste list...'),
                              onSubmitted: _addTokens,
                            ),
                          ),
                          const SizedBox(width: 8),
                          ElevatedButton(onPressed: () => _addTokens(_enrollmentCtrl.text), child: const Text('Add')),
                        ]),
                        const SizedBox(height: 10),
                        Wrap(spacing: 8, runSpacing: 8, children: [
                          if (widget.students.isNotEmpty)
                            ActionChip(label: Text('+ Add All Students (${widget.students.length})'), onPressed: _addAllStudents),
                          if (_enrollments.isNotEmpty)
                            ActionChip(label: const Text('Clear List'), onPressed: () => setState(() => _enrollments.clear())),
                        ]),
                        const SizedBox(height: 10),
                        Container(
                          padding: const EdgeInsets.all(10),
                          constraints: const BoxConstraints(minHeight: 60),
                          decoration: BoxDecoration(color: AppColors.slate50, borderRadius: BorderRadius.circular(10), border: Border.all(color: AppColors.slate200)),
                          child: Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: _enrollments.map((enr) {
                              return Chip(
                                label: Text(enr, style: const TextStyle(fontSize: 12)),
                                onDeleted: () => setState(() => _enrollments.remove(enr)),
                              );
                            }).toList(),
                          ),
                        ),
                        const SizedBox(height: 20),
                        Row(children: [
                          Expanded(
                            child: TextFormField(
                              initialValue: '$_snapshotIntervalSec',
                              keyboardType: TextInputType.number,
                              decoration: const InputDecoration(labelText: 'Snapshot Interval (sec)'),
                              onChanged: (v) => _snapshotIntervalSec = int.tryParse(v) ?? _snapshotIntervalSec,
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: TextFormField(
                              initialValue: '$_obstructionThresholdSec',
                              keyboardType: TextInputType.number,
                              decoration: const InputDecoration(labelText: 'Obstruction Delay (sec)'),
                              onChanged: (v) => _obstructionThresholdSec = int.tryParse(v) ?? _obstructionThresholdSec,
                            ),
                          ),
                        ]),
                      ],
                    ),
                  ),
                  const Divider(height: 1),
                  Padding(
                    padding: const EdgeInsets.all(12),
                    child: Row(children: [
                      Expanded(child: TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel'))),
                      const SizedBox(width: 8),
                      Expanded(child: ElevatedButton(onPressed: _save, child: const Text('Save Configuration'))),
                    ]),
                  ),
                ],
              ),
      ),
    );
  }
}
