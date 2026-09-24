import 'dart:io';
import 'package:excel/excel.dart' as xls;
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import '../../services/admin_service.dart';
import '../../theme/app_theme.dart';

/// Direct port of ExamBuilder.tsx: manage one exam's questions, including
/// bulk import from a CSV or XLSX file (header-aware column detection,
/// same as the original's XLSX.js-based import).
class ExamBuilderPage extends StatefulWidget {
  final String examId;
  const ExamBuilderPage({super.key, required this.examId});

  @override
  State<ExamBuilderPage> createState() => _ExamBuilderPageState();
}

class _ExamBuilderPageState extends State<ExamBuilderPage> {
  Map<String, dynamic>? _exam;
  List<Map<String, dynamic>> _questions = [];
  bool _loading = true;
  bool _importing = false;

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
    } catch (_) {
      if (mounted) Navigator.of(context).pop();
    }
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _deleteQuestion(String id) async {
    try {
      await AdminService.instance.deleteQuestion(id);
      setState(() => _questions.removeWhere((q) => (q['id'] ?? q['_id']) == id));
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to delete question')));
    }
  }

  Future<void> _addQuestion() async {
    final result = await showDialog<Map<String, dynamic>>(context: context, builder: (_) => const _QuestionFormDialog());
    if (result == null) return;
    try {
      final saved = await AdminService.instance.addQuestion({...result, 'exam_id': widget.examId});
      setState(() => _questions.add(saved));
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to add question')));
    }
  }

  Future<void> _toggleStatus() async {
    final status = _exam?['status']?.toString();
    final endTime = DateTime.tryParse(_exam?['end_time']?.toString() ?? '');
    final isExpired = endTime != null && endTime.isBefore(DateTime.now());
    String newStatus = status == 'active' ? 'completed' : 'active';
    String? newEndTime;
    if (isExpired || status == 'expired') {
      newStatus = 'active';
      newEndTime = DateTime.now().add(const Duration(days: 7)).toIso8601String();
    }
    try {
      await AdminService.instance.setExamStatus(widget.examId, newStatus, endTime: newEndTime);
      setState(() {
        _exam = {..._exam!, 'status': newStatus, if (newEndTime != null) 'end_time': newEndTime};
      });
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to update exam status')));
    }
  }

  Future<void> _deleteExam() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Delete Exam'),
        content: Text('Delete "${_exam?['title']}"? This permanently removes all questions, assignments, and student attempts.'),
        actions: [
          TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Cancel')),
          ElevatedButton(style: ElevatedButton.styleFrom(backgroundColor: AppColors.rose600), onPressed: () => Navigator.of(context).pop(true), child: const Text('Delete Exam')),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await AdminService.instance.deleteExam(widget.examId);
      if (mounted) Navigator.of(context).pop();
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
      final rows = path.toLowerCase().endsWith('.csv') ? _parseCsv(File(path)) : _parseXlsx(File(path));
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
          SnackBar(content: Text(added > 0 ? 'Imported $added questions.' : 'No valid questions found in file.')),
        );
      }
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Failed to parse file.')));
    }
    if (mounted) setState(() => _importing = false);
  }

  List<List<String>> _parseCsv(File file) {
    final lines = file.readAsStringSync().split(RegExp(r'\r?\n')).where((l) => l.trim().isNotEmpty);
    return lines.map((line) => line.split(',').map((c) => c.trim().replaceAll(RegExp(r'^"|"$'), '')).toList()).toList();
  }

  List<List<String>> _parseXlsx(File file) {
    final book = xls.Excel.decodeBytes(file.readAsBytesSync());
    final sheet = book.tables[book.tables.keys.first]!;
    return sheet.rows.map((row) => row.map((cell) => cell?.value?.toString() ?? '').toList()).toList();
  }

  /// Header-aware column mapping, matching handleFileUpload's findIdx() logic in ExamBuilder.tsx.
  List<Map<String, dynamic>> _mapRowsToQuestions(List<List<String>> rows) {
    if (rows.isEmpty) return [];

    int textIdx = 0, aIdx = 1, bIdx = 2, cIdx = 3, dIdx = 4, corrIdx = 5, marksIdx = 6;
    var startRow = 0;

    String clean(String s) => s.toLowerCase().replaceAll(RegExp(r'[^a-z0-9]'), '');
    final firstRow = rows.first;
    final looksLikeHeader = firstRow.any((c) => [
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

      var correct = (corrIdx < row.length ? row[corrIdx].trim().toUpperCase() : 'A');
      if (correct.startsWith('OPTION')) correct = correct.replaceFirst('OPTION', '').trim();
      if (!['A', 'B', 'C', 'D'].contains(correct)) {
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
    if (_loading) return const Scaffold(body: Center(child: CircularProgressIndicator()));

    final status = _exam?['status']?.toString() ?? '';
    final endTime = DateTime.tryParse(_exam?['end_time']?.toString() ?? '');
    final isExpired = endTime != null && endTime.isBefore(DateTime.now());

    return Scaffold(
      backgroundColor: AppColors.slate50,
      appBar: AppBar(
        title: Text(_exam?['title']?.toString() ?? 'Manage Exam'),
        actions: [
          TextButton(onPressed: _deleteExam, child: const Text('Delete', style: TextStyle(color: AppColors.rose600))),
          TextButton(
            onPressed: _toggleStatus,
            child: Text(isExpired ? 'Enable' : (status == 'active' ? 'End Exam' : 'Start Exam')),
          ),
          const SizedBox(width: 8),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(12),
            child: Row(children: [
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: _importing ? null : _importFile,
                  icon: _importing ? const SizedBox(height: 14, width: 14, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.upload_file, size: 18),
                  label: Text(_importing ? 'Importing...' : 'Import CSV/XLSX'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: ElevatedButton.icon(onPressed: _addQuestion, icon: const Icon(Icons.add, size: 18), label: const Text('Add Question')),
              ),
            ]),
          ),
          Expanded(
            child: _questions.isEmpty
                ? const Center(child: Text('No questions added yet.', style: TextStyle(color: AppColors.slate500)))
                : ListView.builder(
                    padding: const EdgeInsets.fromLTRB(12, 0, 12, 16),
                    itemCount: _questions.length,
                    itemBuilder: (context, i) => _questionCard(i),
                  ),
          ),
        ],
      ),
    );
  }

  Widget _questionCard(int i) {
    final q = _questions[i];
    final correct = q['correct_option']?.toString();
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: AppColors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.slate200)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(children: [
            Expanded(child: Text('Q${i + 1}. ${q['question_text'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w600))),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
              decoration: BoxDecoration(color: AppColors.slate100, borderRadius: BorderRadius.circular(6)),
              child: Text('${q['marks'] ?? 1} marks', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
            ),
            IconButton(
              icon: const Icon(Icons.delete_outline, size: 18, color: AppColors.rose500),
              onPressed: () => _deleteQuestion((q['id'] ?? q['_id']).toString()),
            ),
          ]),
          const SizedBox(height: 8),
          for (final opt in ['A', 'B', 'C', 'D'])
            Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: Container(
                width: double.infinity,
                padding: const EdgeInsets.all(8),
                decoration: BoxDecoration(
                  color: correct == opt ? AppColors.emerald50 : AppColors.slate50,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: correct == opt ? AppColors.emerald200 : AppColors.slate200),
                ),
                child: Text('$opt) ${q['option_${opt.toLowerCase()}'] ?? ''}', style: TextStyle(color: correct == opt ? AppColors.emerald800 : AppColors.slate600)),
              ),
            ),
        ],
      ),
    );
  }
}

class _QuestionFormDialog extends StatefulWidget {
  const _QuestionFormDialog();

  @override
  State<_QuestionFormDialog> createState() => _QuestionFormDialogState();
}

class _QuestionFormDialogState extends State<_QuestionFormDialog> {
  final _formKey = GlobalKey<FormState>();
  final _text = TextEditingController();
  final _a = TextEditingController();
  final _b = TextEditingController();
  final _c = TextEditingController();
  final _d = TextEditingController();
  final _marks = TextEditingController(text: '1');
  String _correct = 'A';

  @override
  Widget build(BuildContext context) {
    return Dialog(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 480, maxHeight: 620),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Padding(padding: EdgeInsets.all(16), child: Text('Add Question', style: TextStyle(fontSize: 17, fontWeight: FontWeight.bold))),
            const Divider(height: 1),
            Expanded(
              child: Form(
                key: _formKey,
                child: ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    TextFormField(
                      controller: _text,
                      maxLines: 3,
                      decoration: const InputDecoration(labelText: 'Question Text'),
                      validator: (v) => v!.trim().isEmpty ? 'Required' : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(controller: _a, decoration: const InputDecoration(labelText: 'Option A'), validator: (v) => v!.trim().isEmpty ? 'Required' : null),
                    const SizedBox(height: 8),
                    TextFormField(controller: _b, decoration: const InputDecoration(labelText: 'Option B'), validator: (v) => v!.trim().isEmpty ? 'Required' : null),
                    const SizedBox(height: 8),
                    TextFormField(controller: _c, decoration: const InputDecoration(labelText: 'Option C'), validator: (v) => v!.trim().isEmpty ? 'Required' : null),
                    const SizedBox(height: 8),
                    TextFormField(controller: _d, decoration: const InputDecoration(labelText: 'Option D'), validator: (v) => v!.trim().isEmpty ? 'Required' : null),
                    const SizedBox(height: 12),
                    Row(children: [
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          initialValue: _correct,
                          decoration: const InputDecoration(labelText: 'Correct Option'),
                          items: const [
                            DropdownMenuItem(value: 'A', child: Text('Option A')),
                            DropdownMenuItem(value: 'B', child: Text('Option B')),
                            DropdownMenuItem(value: 'C', child: Text('Option C')),
                            DropdownMenuItem(value: 'D', child: Text('Option D')),
                          ],
                          onChanged: (v) => setState(() => _correct = v ?? 'A'),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: TextFormField(controller: _marks, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Marks')),
                      ),
                    ]),
                  ],
                ),
              ),
            ),
            const Divider(height: 1),
            Padding(
              padding: const EdgeInsets.all(12),
              child: Row(children: [
                Expanded(child: TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel'))),
                const SizedBox(width: 8),
                Expanded(
                  child: ElevatedButton(
                    onPressed: () {
                      if (!_formKey.currentState!.validate()) return;
                      Navigator.of(context).pop({
                        'question_text': _text.text.trim(),
                        'option_a': _a.text.trim(),
                        'option_b': _b.text.trim(),
                        'option_c': _c.text.trim(),
                        'option_d': _d.text.trim(),
                        'correct_option': _correct,
                        'marks': int.tryParse(_marks.text) ?? 1,
                      });
                    },
                    child: const Text('Save Question'),
                  ),
                ),
              ]),
            ),
          ],
        ),
      ),
    );
  }
}
