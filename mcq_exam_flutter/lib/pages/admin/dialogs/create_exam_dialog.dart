import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../../core/widgets/widgets.dart';
import '../../../services/admin_service.dart';

/// Port of the "Create New Exam" modal in AdminDashboard.tsx. Saves inside
/// the dialog and pops `true` once the exam exists.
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
  final _startText = TextEditingController();
  final _endText = TextEditingController();
  bool _negativeMarking = false;
  DateTime? _start;
  DateTime? _end;

  static final _fmt = DateFormat('dd MMM yyyy, hh:mm a');

  Future<void> _pickDateTime(bool isStart) async {
    final now = DateTime.now();
    final initial = (isStart ? _start : _end) ?? now;
    final date = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: now.subtract(const Duration(days: 1)),
      lastDate: DateTime(now.year + 2),
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(initial));
    if (time == null || !mounted) return;
    final combined = DateTime(date.year, date.month, date.day, time.hour, time.minute);
    setState(() {
      if (isStart) {
        _start = combined;
        _startText.text = _fmt.format(combined);
      } else {
        _end = combined;
        _endText.text = _fmt.format(combined);
      }
    });
  }

  String? _positiveInt(String? v) {
    final n = int.tryParse(v?.trim() ?? '');
    return (n == null || n < 1) ? 'Enter a number ≥ 1' : null;
  }

  Future<void> _submit() {
    return AdminService.instance.createExam({
      'title': _title.text.trim(),
      'subject': _subject.text.trim(),
      'faculty_name': _faculty.text.trim(),
      'description': '${_title.text.trim()} for ${_subject.text.trim()}',
      'duration_minutes': int.parse(_duration.text.trim()),
      'total_marks': int.parse(_totalMarks.text.trim()),
      'negative_marking_value': _negativeMarking ? 0.25 : 0,
      'start_time': _start!.toUtc().toIso8601String(),
      'end_time': _end!.toUtc().toIso8601String(),
    });
  }

  @override
  void dispose() {
    for (final c in [_title, _subject, _faculty, _duration, _totalMarks, _startText, _endText]) {
      c.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AppFormDialog(
      title: 'Create New Exam',
      icon: Icons.quiz_outlined,
      formKey: _formKey,
      submitLabel: 'Create Exam',
      onSubmit: _submit,
      children: [
        TextFormField(
          controller: _title,
          decoration: const InputDecoration(labelText: 'Exam Title', prefixIcon: Icon(Icons.title)),
          validator: (v) => (v == null || v.trim().isEmpty) ? 'Required' : null,
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _subject,
          decoration: const InputDecoration(labelText: 'Subject', prefixIcon: Icon(Icons.menu_book_outlined)),
          validator: (v) => (v == null || v.trim().isEmpty) ? 'Required' : null,
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _faculty,
          decoration: const InputDecoration(labelText: 'Faculty Name (optional)', prefixIcon: Icon(Icons.person_outline)),
        ),
        const SizedBox(height: 12),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: TextFormField(
                controller: _duration,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Minutes', prefixIcon: Icon(Icons.timer_outlined)),
                validator: _positiveInt,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: TextFormField(
                controller: _totalMarks,
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(labelText: 'Total marks', prefixIcon: Icon(Icons.star_outline)),
                validator: _positiveInt,
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _startText,
          readOnly: true,
          onTap: () => _pickDateTime(true),
          decoration: const InputDecoration(labelText: 'Start date & time', prefixIcon: Icon(Icons.event_outlined)),
          validator: (_) => _start == null ? 'Pick a start time' : null,
        ),
        const SizedBox(height: 12),
        TextFormField(
          controller: _endText,
          readOnly: true,
          onTap: () => _pickDateTime(false),
          decoration: const InputDecoration(labelText: 'End date & time', prefixIcon: Icon(Icons.event_available_outlined)),
          validator: (_) {
            if (_end == null) return 'Pick an end time';
            if (_start != null && !_end!.isAfter(_start!)) return 'End must be after start';
            return null;
          },
        ),
        const SizedBox(height: 4),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          value: _negativeMarking,
          onChanged: (v) => setState(() => _negativeMarking = v),
          title: const Text('Negative marking'),
          subtitle: const Text('Deduct 0.25 per wrong answer'),
        ),
      ],
    );
  }
}
