import 'package:flutter/material.dart';
import '../core/widgets/widgets.dart';
import '../services/public_results_service.dart';
import '../widgets/result_analysis_view.dart';

/// Port of PublicResults.tsx: search published results by enrollment number.
class PublicResultsPage extends StatefulWidget {
  const PublicResultsPage({super.key});

  @override
  State<PublicResultsPage> createState() => _PublicResultsPageState();
}

class _PublicResultsPageState extends State<PublicResultsPage> {
  final _enrollmentCtrl = TextEditingController();
  bool _loading = false;
  bool _hasSearched = false;
  String? _error;
  String? _openingAttemptId;
  List<Map<String, dynamic>> _results = [];

  Future<void> _search() async {
    final enrollment = _enrollmentCtrl.text.trim();
    if (enrollment.isEmpty) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      _results = await PublicResultsService.instance.search(enrollment);
    } catch (e) {
      _results = [];
      // A 404 just means "no such student" - show it as an empty result, not an error.
      final msg = e.toString();
      if (!msg.toLowerCase().contains('not found')) _error = 'Could not load results. Check your connection.';
    }
    if (mounted) {
      setState(() {
        _hasSearched = true;
        _loading = false;
      });
    }
  }

  Future<void> _viewDetails(String attemptId) async {
    setState(() => _openingAttemptId = attemptId);
    try {
      final data = await PublicResultsService.instance.details(attemptId, _enrollmentCtrl.text.trim());
      if (!mounted) return;
      await Navigator.of(context).push(MaterialPageRoute(builder: (_) => ResultDetailPage(data: data)));
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Could not load this result')));
    }
    if (mounted) setState(() => _openingAttemptId = null);
  }

  @override
  void dispose() {
    _enrollmentCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(title: const Text('Exam Results')),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: ListView(
              padding: const EdgeInsets.all(20),
              children: [
                Text('Check Exam Results', style: theme.textTheme.headlineSmall),
                const SizedBox(height: 4),
                Text(
                  'Enter your enrollment number to view published results.',
                  style: TextStyle(color: theme.colorScheme.onSurfaceVariant),
                ),
                const SizedBox(height: 20),
                TextField(
                  controller: _enrollmentCtrl,
                  textInputAction: TextInputAction.search,
                  onSubmitted: (_) => _search(),
                  decoration: const InputDecoration(
                    labelText: 'Enrollment Number',
                    hintText: 'e.g. STU12345',
                    prefixIcon: Icon(Icons.badge_outlined),
                  ),
                ),
                const SizedBox(height: 12),
                FilledButton.icon(
                  onPressed: _loading ? null : _search,
                  icon: _loading
                      ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                      : const Icon(Icons.search),
                  label: const Text('Search'),
                ),
                const SizedBox(height: 20),
                if (_error != null) ErrorView(message: _error!, onRetry: _search),
                if (_hasSearched && !_loading && _error == null) ...[
                  if (_results.isEmpty)
                    const EmptyState(
                      icon: Icons.inventory_2_outlined,
                      title: 'No published results',
                      hint: 'Nothing has been published for this enrollment number yet.',
                    )
                  else ...[
                    SectionHeader('Found ${_results.length} result${_results.length == 1 ? '' : 's'}'),
                    for (final res in _results) _resultCard(res),
                  ],
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _resultCard(Map<String, dynamic> res) {
    final theme = Theme.of(context);
    final attemptId = res['attempt_id'].toString();
    final opening = _openingAttemptId == attemptId;
    return AppCard(
      margin: const EdgeInsets.only(bottom: 12),
      onTap: _openingAttemptId == null ? () => _viewDetails(attemptId) : null,
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('${res['exam_title'] ?? ''}', style: theme.textTheme.titleMedium),
                const SizedBox(height: 2),
                Text('${res['exam_subject'] ?? ''}', style: TextStyle(color: theme.colorScheme.onSurfaceVariant)),
              ],
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(
                '${res['score'] ?? 0}${res['total_marks'] != null ? ' / ${res['total_marks']}' : ''}',
                style: theme.textTheme.titleMedium?.copyWith(color: theme.colorScheme.primary),
              ),
              Text('Score', style: theme.textTheme.labelSmall),
            ],
          ),
          const SizedBox(width: 8),
          opening
              ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2))
              : Icon(Icons.chevron_right, color: theme.colorScheme.outline),
        ],
      ),
    );
  }
}
