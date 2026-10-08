import 'dart:io';
import 'package:excel/excel.dart' as xls;
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import '../../constants/permissions.dart';
import '../../core/widgets/widgets.dart';
import '../../services/admin_service.dart';
import '../../services/permissions_service.dart';
import '../../theme/app_theme.dart';
import 'admin_lookup.dart';

/// Direct port of ExamBuilder.tsx: manage one exam's questions, including
/// bulk import from a CSV or XLSX file (header-aware column detection, same
/// as the original's XLSX.js-based import).
class ExamBuilderPage extends StatefulWidget {
  final String examId;
  const ExamBuilderPage({super.key, required this.examId});

  @override
  State<ExamBuilderPage> createState() => _ExamBuilderPageState();
}

class _ExamBuilderPageState extends State<ExamBuilderPage> {
  Map<String, dynamic>? _exam;
  List<Map<String, dynamic>> _questions = [];
  final Set<String> _hidden = {};
  bool _loading = true;
  bool _importing = false;
  bool _statusBusy = false;

  @override
  void initState() {
    super.initState();
    _fetchExam();
  }

  Future<void> _fetchExam() async {
    try {
      final data = await AdminService.instance.fetchExamDetails(widget.examId);
      _exam = data;
      _questions = ((data['questions'] as List?) ?? []).map((e) => Map<String, dynamic>.from(e)).toList();
      if (mounted) setState(() => _loading = false);
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Could not load this exam')));
      Navigator.of(context).pop();
    }
  }

  Future<void> _addQuestion() async {
    final saved = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (_) => _QuestionFormDialog(examId: widget.examId),
    );
    if (saved == null || !mounted) return;
    setState(() => _questions.add(saved));
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Question added')));
  }

  Future<void> _toggleStatus() async {
    final status = _exam?['status']?.toString();
    final endTime = DateTime.tryParse(_exam?['end_time']?.toString() ?? '');
    final isExpired = endTime != null && endTime.isBefore(DateTime.now());
    String newStatus = status == 'active' ? 'completed' : 'active';
    String? newEndTime;
    if (isExpired || status == 'expired') {
      newStatus = 'active';
      newEndTime = DateTime.now().add(const Duration(days: 7)).toUtc().toIso8601String();
    }
    setState(() => _statusBusy = true);
    try {
      await AdminService.instance.setExamStatus(widget.examId, newStatus, endTime: newEndTime);
      if (!mounted) return;
      setState(() => _exam = {..._exam!, 'status': newStatus, 'end_time': ?newEndTime});
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(newStatus == 'active' ? 'Exam started' : 'Exam ended')));
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to update exam status')));
    }
    if (mounted) setState(() => _statusBusy = false);
  }

  Future<void> _deleteExam() async {
    final ok = await confirmDestructive(
      context,
      title: 'Delete exam?',
      message: '"${_exam?['title'] ?? ''}" and all its questions, assignments and student attempts will be removed permanently.',
    );
    if (!ok) return;
    try {
      await AdminService.instance.deleteExam(widget.examId);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Exam deleted')));
      Navigator.of(context).pop();
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to delete exam')));
    }
  }

  Future<void> _importFile() async {
    final result = await FilePicker.platform.pickFiles(type: FileType.custom, allowedExtensions: ['csv', 'xlsx', 'xls']);
    final path = result?.files.single.path;
    if (path == null) return;

    setState(() => _importing = true);
    try {
      final rows = path.toLowerCase().endsWith('.csv') ? _parseCsv(await File(path).readAsString()) : _parseXlsx(File(path));
      final parsed = _mapRowsToQuestions(rows);
      var added = 0;
      for (final q in parsed) {
        try {
          await AdminService.instance.addQuestion({...q, 'exam_id': widget.examId});
          added++;
        } catch (_) {}
      }
      await _fetchExam();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(added > 0 ? 'Imported $added question${added == 1 ? '' : 's'}' : 'No valid questions found in file')),
        );
      }
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to read that file')));
    }
    if (mounted) setState(() => _importing = false);
  }

  /// RFC 4180-style CSV: quoted fields may contain commas, newlines and "" escapes.
  List<List<String>> _parseCsv(String input) {
    final rows = <List<String>>[];
    var row = <String>[];
    final field = StringBuffer();
    var inQuotes = false;
    final text = input.startsWith('﻿') ? input.substring(1) : input;

    for (var i = 0; i < text.length; i++) {
      final ch = text[i];
      if (inQuotes) {
        if (ch == '"') {
          if (i + 1 < text.length && text[i + 1] == '"') {
            field.write('"');
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field.write(ch);
        }
      } else if (ch == '"') {
        inQuotes = true;
      } else if (ch == ',') {
        row.add(field.toString().trim());
        field.clear();
      } else if (ch == '\n' || ch == '\r') {
        if (ch == '\r' && i + 1 < text.length && text[i + 1] == '\n') i++;
        row.add(field.toString().trim());
        field.clear();
        if (row.any((c) => c.isNotEmpty)) rows.add(row);
        row = <String>[];
      } else {
        field.write(ch);
      }
    }
    row.add(field.toString().trim());
    if (row.any((c) => c.isNotEmpty)) rows.add(row);
    return rows;
  }

  List<List<String>> _parseXlsx(File file) {
    final book = xls.Excel.decodeBytes(file.readAsBytesSync());
    if (book.tables.isEmpty) return [];
    final sheet = book.tables[book.tables.keys.first]!;
    return sheet.rows.map((row) => row.map((cell) => cell?.value?.toString() ?? '').toList()).toList();
  }

  /// Header-aware column mapping, matching handleFileUpload's findIdx() in ExamBuilder.tsx.
  List<Map<String, dynamic>> _mapRowsToQuestions(List<List<String>> rows) {
    if (rows.isEmpty) return [];

    int textIdx = 0, aIdx = 1, bIdx = 2, cIdx = 3, dIdx = 4, corrIdx = 5, marksIdx = 6;
    var startRow = 0;

    String clean(String s) => s.toLowerCase().replaceAll(RegExp(r'[^a-z0-9]'), '');
    final firstRow = rows.first;
    final looksLikeHeader = firstRow.any((c) => const [
          'question', 'questions', 'questiontext', 'text', 'q', 'optiona', 'a', 'correctanswer', 'correctoption', 'answer', 'ans', 'marks', 'score'
        ].contains(clean(c)));

    if (looksLikeHeader) {
      startRow = 1;
      int findIdx(List<String> options) => firstRow.indexWhere((c) => options.contains(clean(c)));
      final t = findIdx(['question', 'questions', 'questiontext', 'text', 'q', 'qn', 'qns']);
      final a = findIdx(['optiona', 'a', 'opta', 'opa', 'opt1', 'option1', 'choicea', 'choice1', '1', 'ans1', 'answera']);
      final b = findIdx(['optionb', 'b', 'optb', 'opb', 'opt2', 'option2', 'choiceb', 'choice2', '2', 'ans2', 'answerb']);
      final c = findIdx(['optionc', 'c', 'optc', 'opc', 'opt3', 'option3', 'choicec', 'choice3', '3', 'ans3', 'answerc']);
      final d = findIdx(['optiond', 'd', 'optd', 'opd', 'opt4', 'option4', 'choiced', 'choice4', '4', 'ans4', 'answerd']);
      final corr = findIdx(['correctoption', 'correctanswer', 'answer', 'correct', 'ans', 'correctopt']);
      final marks = findIdx(['marks', 'mark', 'score', 'points']);

      textIdx = t != -1 ? t : 0;
      aIdx = a != -1 ? a : textIdx + 1;
      bIdx = b != -1 ? b : aIdx + 1;
      cIdx = c != -1 ? c : bIdx + 1;
      dIdx = d != -1 ? d : cIdx + 1;
      corrIdx = corr != -1 ? corr : dIdx + 1;
      marksIdx = marks != -1 ? marks : corrIdx + 1;
    }

    String cell(List<String> row, int idx, String fallback) => (idx < row.length && row[idx].trim().isNotEmpty) ? row[idx].trim() : fallback;

    final questions = <Map<String, dynamic>>[];
    for (var i = startRow; i < rows.length; i++) {
      final row = rows[i];
      if (row.isEmpty) continue;
      final text = textIdx < row.length ? row[textIdx].trim() : '';
      if (text.isEmpty) continue;

      var correct = corrIdx < row.length ? row[corrIdx].trim().toUpperCase() : 'A';
      if (correct.startsWith('OPTION')) correct = correct.replaceFirst('OPTION', '').trim();
      if (!const ['A', 'B', 'C', 'D'].contains(correct)) {
        correct = const {'1': 'A', '2': 'B', '3': 'C', '4': 'D'}[correct] ?? 'A';
      }
      final marks = marksIdx < row.length ? (int.tryParse(row[marksIdx].trim()) ?? 1) : 1;

      questions.add({
        'question_text': text,
        'option_a': cell(row, aIdx, 'Option A'),
        'option_b': cell(row, bIdx, 'Option B'),
        'option_c': cell(row, cIdx, 'Option C'),
        'option_d': cell(row, dIdx, 'Option D'),
        'correct_option': correct,
        'marks': marks,
      });
    }
    return questions;
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return Scaffold(appBar: AppBar(title: const Text('Manage Exam')), body: const SkeletonList());
    }

    final theme = Theme.of(context);
    final perms = PermissionsService.instance;
    final status = _exam?['status']?.toString() ?? '';
    final endTime = DateTime.tryParse(_exam?['end_time']?.toString() ?? '');
    final isExpired = endTime != null && endTime.isBefore(DateTime.now());
    final visible = _questions.where((q) => !_hidden.contains(idOf(q))).toList();
    final totalMarks = visible.fold<num>(0, (sum, q) => sum + ((q['marks'] as num?) ?? 0));

    final StatusChip statusChip = isExpired
        ? const StatusChip('Expired', tone: Tone.danger)
        : status == 'active'
            ? const StatusChip('Active', tone: Tone.success, dot: true)
            : status == 'completed'
                ? const StatusChip('Completed')
                : const StatusChip('Scheduled', tone: Tone.warning);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Manage Exam'),
        actions: [
          if (perms.has(Permissions.examDelete))
            IconButton(tooltip: 'Delete exam', icon: Icon(Icons.delete_outline, color: theme.colorScheme.error), onPressed: _deleteExam),
        ],
      ),
      floatingActionButton: perms.has(Permissions.questionCreate)
          ? FloatingActionButton.extended(onPressed: _addQuestion, icon: const Icon(Icons.add), label: const Text('Add Question'))
          : null,
      body: RefreshIndicator(
        onRefresh: _fetchExam,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 96),
          children: [
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(children: [
                    Expanded(child: Text(_exam?['title']?.toString() ?? '', style: theme.textTheme.titleLarge)),
                    statusChip,
                  ]),
                  if ((_exam?['subject']?.toString() ?? '').isNotEmpty)
                    Text(_exam!['subject'].toString(), style: TextStyle(color: theme.colorScheme.onSurfaceVariant)),
                  const SizedBox(height: 10),
                  Wrap(spacing: 8, runSpacing: 6, children: [
                    StatusChip('${visible.length} questions', tone: Tone.primary, icon: Icons.quiz_outlined),
                    StatusChip('$totalMarks / ${_exam?['total_marks'] ?? 0} marks', icon: Icons.star_outline),
                  ]),
                  const SizedBox(height: 14),
                  Row(children: [
                    if (perms.has(Permissions.examUpdateStatus))
                      Expanded(
                        child: (!isExpired && status == 'active')
                            ? OutlinedButton(
                                style: OutlinedButton.styleFrom(foregroundColor: theme.colorScheme.error),
                                onPressed: _statusBusy ? null : _toggleStatus,
                                child: const Text('End Exam'),
                              )
                            : FilledButton(
                                style: FilledButton.styleFrom(backgroundColor: AppColors.emerald600),
                                onPressed: _statusBusy ? null : _toggleStatus,
                                child: Text(isExpired ? 'Re-enable (7 days)' : 'Start Exam'),
                              ),
                      ),
                    if (perms.has(Permissions.examUpdateStatus) && perms.has(Permissions.questionCreate)) const SizedBox(width: 10),
                    if (perms.has(Permissions.questionCreate))
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: _importing ? null : _importFile,
                          icon: _importing
                              ? const SizedBox(height: 16, width: 16, child: CircularProgressIndicator(strokeWidth: 2))
                              : const Icon(Icons.upload_file_outlined),
                          label: Text(_importing ? 'Importing...' : 'Import'),
                        ),
                      ),
                  ]),
                ],
              ),
            ),
            const SizedBox(height: 8),
            const SectionHeader('Questions'),
            if (visible.isEmpty)
              const EmptyState(
                icon: Icons.quiz_outlined,
                title: 'No questions yet',
                hint: 'Add questions one by one or import a CSV / XLSX file.',
              ),
            for (var i = 0; i < visible.length; i++) _questionCard(theme, i, visible[i], perms.has(Permissions.questionDelete)),
          ],
        ),
      ),
    );
  }

  Widget _questionCard(ThemeData theme, int i, Map<String, dynamic> q, bool canDelete) {
    final id = idOf(q);
    final correct = q['correct_option']?.toString();
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: SwipeToDelete(
        itemId: id,
        enabled: canDelete,
        undoMessage: 'Question deleted',
        onHide: () => setState(() => _hidden.add(id)),
        onRestore: () {
          if (mounted) setState(() => _hidden.remove(id));
        },
        onCommit: () async {
          await AdminService.instance.deleteQuestion(id);
          if (mounted) {
            setState(() {
              _questions.removeWhere((x) => idOf(x) == id);
              _hidden.remove(id);
            });
          }
        },
        child: AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(children: [
                Text('Q${i + 1}', style: theme.textTheme.labelLarge?.copyWith(color: theme.colorScheme.primary)),
                const Spacer(),
                StatusChip('${q['marks'] ?? 1} ${(q['marks'] ?? 1) == 1 ? 'mark' : 'marks'}'),
              ]),
              const SizedBox(height: 6),
              Text('${q['question_text'] ?? ''}', style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700, height: 1.4)),
              const SizedBox(height: 10),
              for (final opt in const ['A', 'B', 'C', 'D'])
                Container(
                  width: double.infinity,
                  margin: const EdgeInsets.only(bottom: 6),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                  decoration: BoxDecoration(
                    color: correct == opt ? AppColors.emerald50 : theme.colorScheme.surfaceContainerLow,
                    borderRadius: BorderRadius.circular(AppRadius.field),
                    border: Border.all(color: correct == opt ? AppColors.emerald200 : theme.colorScheme.outlineVariant),
                  ),
                  child: Row(children: [
                    Text(opt, style: TextStyle(fontWeight: FontWeight.w800, color: theme.colorScheme.onSurfaceVariant)),
                    const SizedBox(width: 10),
                    Expanded(child: Text('${q['option_${opt.toLowerCase()}'] ?? ''}')),
                    if (correct == opt) const Icon(Icons.check_circle, size: 18, color: AppColors.emerald600),
                  ]),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Add-question form. Saves inside the dialog and pops the created question.
class _QuestionFormDialog extends StatefulWidget {
  final String examId;
  const _QuestionFormDialog({required this.examId});

  @override
  State<_QuestionFormDialog> createState() => _QuestionFormDialogState();
}

class _QuestionFormDialogState extends State<_QuestionFormDialog> {
  final _formKey = GlobalKey<FormState>();
  final _text = TextEditingController();
  final _options = {for (final o in const ['A', 'B', 'C', 'D']) o: TextEditingController()};
  final _marks = TextEditingController(text: '1');
  String _correct = 'A';
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _text.dispose();
    _marks.dispose();
    for (final c in _options.values) {
      c.dispose();
    }
    super.dispose();
  }

  String? _required(String? v) => (v == null || v.trim().isEmpty) ? 'Required' : null;

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final saved = await AdminService.instance.addQuestion({
        'exam_id': widget.examId,
        'question_text': _text.text.trim(),
        'option_a': _options['A']!.text.trim(),
        'option_b': _options['B']!.text.trim(),
        'option_c': _options['C']!.text.trim(),
        'option_d': _options['D']!.text.trim(),
        'correct_option': _correct,
        'marks': int.parse(_marks.text.trim()),
      });
      if (mounted) Navigator.of(context).pop(saved);
    } catch (e) {
      if (mounted) {
        setState(() {
          _saving = false;
          _error = e.toString().replaceFirst('ApiException: ', '');
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return PopScope(
      canPop: !_saving,
      child: Dialog(
        insetPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 520),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 22, 12, 4),
                child: Row(children: [
                  Icon(Icons.quiz_outlined, color: theme.colorScheme.primary),
                  const SizedBox(width: 10),
                  Expanded(child: Text('Add Question', style: theme.textTheme.titleLarge)),
                  IconButton(tooltip: 'Close', icon: const Icon(Icons.close), onPressed: _saving ? null : () => Navigator.of(context).pop()),
                ]),
              ),
              Flexible(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(24, 12, 24, 8),
                  child: Form(
                    key: _formKey,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        TextFormField(
                          controller: _text,
                          minLines: 2,
                          maxLines: 5,
                          decoration: const InputDecoration(labelText: 'Question', alignLabelWithHint: true),
                          validator: _required,
                        ),
                        const SizedBox(height: 12),
                        for (final o in const ['A', 'B', 'C', 'D']) ...[
                          TextFormField(
                            controller: _options[o],
                            decoration: InputDecoration(
                              labelText: 'Option $o',
                              prefixIcon: Padding(
                                padding: const EdgeInsets.all(12),
                                child: Text(o, style: TextStyle(fontWeight: FontWeight.w800, color: theme.colorScheme.primary)),
                              ),
                              prefixIconConstraints: const BoxConstraints(minWidth: 44),
                            ),
                            validator: _required,
                          ),
                          const SizedBox(height: 10),
                        ],
                        Text('Correct answer', style: theme.textTheme.labelLarge),
                        const SizedBox(height: 6),
                        SegmentedButton<String>(
                          showSelectedIcon: false,
                          segments: const [
                            ButtonSegment(value: 'A', label: Text('A')),
                            ButtonSegment(value: 'B', label: Text('B')),
                            ButtonSegment(value: 'C', label: Text('C')),
                            ButtonSegment(value: 'D', label: Text('D')),
                          ],
                          selected: {_correct},
                          onSelectionChanged: (s) => setState(() => _correct = s.first),
                        ),
                        const SizedBox(height: 12),
                        TextFormField(
                          controller: _marks,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(labelText: 'Marks', prefixIcon: Icon(Icons.star_outline)),
                          validator: (v) {
                            final n = int.tryParse(v?.trim() ?? '');
                            return (n == null || n < 1) ? 'Enter a number ≥ 1' : null;
                          },
                        ),
                        if (_error != null) ...[
                          const SizedBox(height: 12),
                          WarningBanner(message: _error!, icon: Icons.error_outline),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 12, 24, 20),
                child: FilledButton(
                  onPressed: _saving ? null : _save,
                  child: _saving
                      ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                      : const Text('Save Question'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
