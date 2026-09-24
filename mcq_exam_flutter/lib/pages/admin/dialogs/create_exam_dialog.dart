import 'package:flutter/material.dart';

/// Port of the "Create New Exam" modal in AdminDashboard.tsx.
/// Returns the exam payload (matching handleCreateExam's body) via pop(result), or null if cancelled.
class CreateExamDialog extends StatefulWidget {
  const CreateExamDialog({super.key});

  @override
  State<CreateExamDialog> createState() => _CreateExamDialogState();
}

class _CreateExamDialogState extends State<CreateExamDialog> {
  final _formKey = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _subject = TextEditingController();
  final _faculty = TextEditingController();
  final _duration = TextEditingController(text: '60');
  final _totalMarks = TextEditingController(text: '100');
  bool _negativeMarking = false;
  DateTime? _start;
  DateTime? _end;

  Future<void> _pickDateTime(bool isStart) async {
    final now = DateTime.now();
    final date = await showDatePicker(context: context, initialDate: now, firstDate: now.subtract(const Duration(days: 1)), lastDate: DateTime(now.year + 2));
    if (date == null || !mounted) return;
    final time = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(now));
    if (time == null) return;
    final combined = DateTime(date.year, date.month, date.day, time.hour, time.minute);
    setState(() => isStart ? _start = combined : _end = combined);
  }

  void _submit() {
    if (!_formKey.currentState!.validate() || _start == null || _end == null) return;
    Navigator.of(context).pop({
      'title': _title.text.trim(),
      'subject': _subject.text.trim(),
      'faculty_name': _faculty.text.trim(),
      'description': '${_title.text.trim()} for ${_subject.text.trim()}',
      'duration_minutes': int.tryParse(_duration.text) ?? 60,
      'total_marks': int.tryParse(_totalMarks.text) ?? 100,
      'negative_marking_value': _negativeMarking ? 0.25 : 0,
      'start_time': _start!.toIso8601String(),
      'end_time': _end!.toIso8601String(),
    });
  }

  @override
  void dispose() {
    _title.dispose();
    _subject.dispose();
    _faculty.dispose();
    _duration.dispose();
    _totalMarks.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Dialog(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 420, maxHeight: 640),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Padding(
              padding: EdgeInsets.all(16),
              child: Text('Create New Exam', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
            ),
            const Divider(height: 1),
            Expanded(
              child: Form(
                key: _formKey,
                child: ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    TextFormField(
                      controller: _title,
                      decoration: const InputDecoration(labelText: 'Exam Title'),
                      validator: (v) => (v == null || v.trim().isEmpty) ? 'Required' : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      controller: _subject,
                      decoration: const InputDecoration(labelText: 'Subject'),
                      validator: (v) => (v == null || v.trim().isEmpty) ? 'Required' : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(controller: _faculty, decoration: const InputDecoration(labelText: 'Faculty Name')),
                    const SizedBox(height: 12),
                    Row(children: [
                      Expanded(
                        child: TextFormField(
                          controller: _duration,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(labelText: 'Duration (mins)'),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: TextFormField(
                          controller: _totalMarks,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(labelText: 'Total Marks'),
                        ),
                      ),
                    ]),
                    CheckboxListTile(
                      contentPadding: EdgeInsets.zero,
                      value: _negativeMarking,
                      onChanged: (v) => setState(() => _negativeMarking = v ?? false),
                      title: const Text('Enable Negative Marking', style: TextStyle(fontSize: 14)),
                      controlAffinity: ListTileControlAffinity.leading,
                    ),
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('Start Date & Time'),
                      subtitle: Text(_start?.toString() ?? 'Not set'),
                      trailing: const Icon(Icons.calendar_today, size: 18),
                      onTap: () => _pickDateTime(true),
                    ),
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: const Text('End Date & Time'),
                      subtitle: Text(_end?.toString() ?? 'Not set'),
                      trailing: const Icon(Icons.calendar_today, size: 18),
                      onTap: () => _pickDateTime(false),
                    ),
                  ],
                ),
              ),
            ),
            const Divider(height: 1),
            Padding(
              padding: const EdgeInsets.all(12),
              child: Row(
                children: [
                  Expanded(child: TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel'))),
                  const SizedBox(width: 8),
                  Expanded(child: ElevatedButton(onPressed: _submit, child: const Text('Create Exam'))),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
