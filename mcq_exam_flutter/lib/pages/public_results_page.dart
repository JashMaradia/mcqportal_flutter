import 'package:flutter/material.dart';
import '../services/public_results_service.dart';
import '../theme/app_theme.dart';
import '../widgets/result_analysis_view.dart';

/// Direct port of PublicResults.tsx.
class PublicResultsPage extends StatefulWidget {
  const PublicResultsPage({super.key});

  @override
  State<PublicResultsPage> createState() => _PublicResultsPageState();
}

class _PublicResultsPageState extends State<PublicResultsPage> {
  final _enrollmentCtrl = TextEditingController();
  bool _loading = false;
  bool _hasSearched = false;
  List<Map<String, dynamic>> _results = [];
  Map<String, dynamic>? _detailedData;

  Future<void> _search() async {
    final enrollment = _enrollmentCtrl.text.trim();
    if (enrollment.isEmpty) return;
    setState(() => _loading = true);
    try {
      _results = await PublicResultsService.instance.search(enrollment);
    } catch (_) {
      _results = [];
    }
    if (mounted) {
      setState(() {
        _hasSearched = true;
        _loading = false;
      });
    }
  }

  Future<void> _viewDetails(String attemptId) async {
    setState(() => _loading = true);
    try {
      final data = await PublicResultsService.instance.details(attemptId, _enrollmentCtrl.text.trim());
      if (mounted) setState(() => _detailedData = data);
    } catch (_) {}
    if (mounted) setState(() => _loading = false);
  }

  @override
  void dispose() {
    _enrollmentCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_detailedData != null) {
      final exam = Map<String, dynamic>.from(_detailedData!['exam'] ?? {});
      return Scaffold(
        backgroundColor: AppColors.slate50,
        appBar: AppBar(
          leading: IconButton(icon: const Icon(Icons.arrow_back), onPressed: () => setState(() => _detailedData = null)),
          title: Text(exam['title']?.toString() ?? 'Result'),
        ),
        body: ResultAnalysisView(
          attempt: Map<String, dynamic>.from(_detailedData!['attempt'] ?? {}),
          exam: exam,
          questions: (_detailedData!['questions'] as List? ?? []),
          responses: (_detailedData!['responses'] as List? ?? []),
        ),
      );
    }

    return Scaffold(
      backgroundColor: AppColors.slate50,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(16),
            child: Container(
              constraints: const BoxConstraints(maxWidth: 420),
              padding: const EdgeInsets.all(28),
              decoration: BoxDecoration(
                color: AppColors.white,
                borderRadius: BorderRadius.circular(24),
                border: Border.all(color: AppColors.slate100),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Container(
                    width: 64,
                    height: 64,
                    margin: const EdgeInsets.only(bottom: 16),
                    alignment: Alignment.center,
                    decoration: const BoxDecoration(color: AppColors.indigo100, shape: BoxShape.circle),
                    child: const Icon(Icons.description_outlined, color: AppColors.indigo600, size: 30),
                  ),
                  const Text('Check Exam Results',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: AppColors.slate900)),
                  const SizedBox(height: 6),
                  const Text('Enter your enrollment number to view published results',
                      textAlign: TextAlign.center, style: TextStyle(color: AppColors.slate500)),
                  const SizedBox(height: 24),
                  const Text('ENROLLMENT NUMBER',
                      style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppColors.slate700, letterSpacing: 0.5)),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _enrollmentCtrl,
                    decoration: InputDecoration(
                      hintText: 'e.g. STU12345',
                      suffixIcon: IconButton(
                        icon: _loading
                            ? const Padding(
                                padding: EdgeInsets.all(12),
                                child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.indigo600))
                            : const Icon(Icons.search, color: AppColors.indigo600),
                        onPressed: _loading ? null : _search,
                      ),
                    ),
                    onSubmitted: (_) => _search(),
                  ),
                  if (_hasSearched && !_loading) ...[
                    const SizedBox(height: 24),
                    const Text('FOUND RESULTS',
                        style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: AppColors.slate500, letterSpacing: 0.5)),
                    const Divider(height: 20),
                    if (_results.isEmpty)
                      Container(
                        padding: const EdgeInsets.symmetric(vertical: 20),
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: AppColors.slate50,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: AppColors.slate200, style: BorderStyle.solid),
                        ),
                        child: const Text('No published results found for this enrollment number.',
                            style: TextStyle(color: AppColors.slate500)),
                      )
                    else
                      ..._results.map((res) => Padding(
                            padding: const EdgeInsets.only(bottom: 10),
                            child: InkWell(
                              borderRadius: BorderRadius.circular(12),
                              onTap: () => _viewDetails(res['attempt_id'].toString()),
                              child: Container(
                                padding: const EdgeInsets.all(14),
                                decoration: BoxDecoration(
                                  color: AppColors.slate50,
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(color: AppColors.slate200),
                                ),
                                child: Row(
                                  children: [
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text('${res['exam_title'] ?? ''}',
                                              style: const TextStyle(fontWeight: FontWeight.bold, color: AppColors.slate900)),
                                          Text('${res['exam_subject'] ?? ''}',
                                              style: const TextStyle(color: AppColors.slate500, fontSize: 13)),
                                        ],
                                      ),
                                    ),
                                    Column(
                                      crossAxisAlignment: CrossAxisAlignment.end,
                                      children: [
                                        Text('${res['score'] ?? 0}',
                                            style: const TextStyle(
                                                color: AppColors.indigo600, fontWeight: FontWeight.w900, fontSize: 18)),
                                        const Text('SCORE', style: TextStyle(color: AppColors.slate400, fontSize: 10)),
                                      ],
                                    ),
                                    const Icon(Icons.chevron_right, color: AppColors.slate300),
                                  ],
                                ),
                              ),
                            ),
                          )),
                  ],
                  const SizedBox(height: 20),
                  Center(
                    child: TextButton(
                      onPressed: () => Navigator.of(context).pop(),
                      child: const Text('Back to Login'),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
