import 'package:flutter/material.dart';
import '../core/widgets/widgets.dart';
import '../theme/app_theme.dart';

/// Score ring + per-question breakdown, shared by the public results page and
/// the student's own results (same data as PublicResults.tsx /
/// StudentDashboard.tsx). It is a scrollable list - use it as a page body.
class ResultAnalysisView extends StatelessWidget {
  final Map<String, dynamic> attempt;
  final Map<String, dynamic> exam;
  final List<dynamic> questions;
  final List<dynamic> responses;

  const ResultAnalysisView({
    super.key,
    required this.attempt,
    required this.exam,
    required this.questions,
    required this.responses,
  });

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      children: [
        _scoreHero(context),
        const SizedBox(height: 12),
        Row(children: [
          Expanded(child: _statTile(context, 'Correct', attempt['correct_count'], Tone.success, Icons.check_circle_outline)),
          const SizedBox(width: 10),
          Expanded(child: _statTile(context, 'Wrong', attempt['wrong_count'], Tone.danger, Icons.cancel_outlined)),
          const SizedBox(width: 10),
          Expanded(child: _statTile(context, 'Skipped', attempt['unattempted_count'], Tone.neutral, Icons.remove_circle_outline)),
        ]),
        const SizedBox(height: 12),
        const SectionHeader('Questions Analysis'),
        for (var i = 0; i < questions.length; i++)
          Padding(padding: const EdgeInsets.only(bottom: 12), child: _questionCard(context, i)),
      ],
    );
  }

  Widget _scoreHero(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final score = (attempt['score'] as num?) ?? 0;
    final total = (exam['total_marks'] as num?) ?? 0;
    final pct = total > 0 ? (score / total).clamp(0.0, 1.0).toDouble() : 0.0;

    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(AppRadius.card),
        gradient: const LinearGradient(colors: [AppColors.indigo600, AppColors.indigo700]),
      ),
      child: Row(
        children: [
          RingChart(
            value: pct,
            size: 96,
            strokeWidth: 10,
            color: Colors.white,
            trackColor: Colors.white.withValues(alpha: 0.2),
            center: Text(
              '${(pct * 100).round()}%',
              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 18),
            ),
          ),
          const SizedBox(width: 20),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Total Score', style: TextStyle(color: scheme.onPrimary.withValues(alpha: 0.8), fontWeight: FontWeight.w600)),
                const SizedBox(height: 4),
                Text.rich(
                  TextSpan(children: [
                    TextSpan(text: '$score', style: const TextStyle(fontSize: 34, fontWeight: FontWeight.w800)),
                    TextSpan(text: ' / $total', style: TextStyle(fontSize: 18, color: scheme.onPrimary.withValues(alpha: 0.75))),
                  ]),
                  style: TextStyle(color: scheme.onPrimary),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _statTile(BuildContext context, String label, dynamic value, Tone tone, IconData icon) {
    final c = tone.colors;
    return AppCard(
      padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 8),
      child: Column(
        children: [
          Icon(icon, color: c.foreground, size: 20),
          const SizedBox(height: 4),
          Text('${value ?? 0}', style: TextStyle(color: c.foreground, fontWeight: FontWeight.w800, fontSize: 20)),
          Text(label, style: Theme.of(context).textTheme.labelMedium),
        ],
      ),
    );
  }

  Widget _questionCard(BuildContext context, int i) {
    final theme = Theme.of(context);
    final q = Map<String, dynamic>.from(questions[i]);
    final qId = (q['_id'] ?? q['id'])?.toString();
    Map<String, dynamic>? resp;
    for (final r in responses) {
      final m = Map<String, dynamic>.from(r);
      if (m['question_id']?.toString() == qId) {
        resp = m;
        break;
      }
    }
    final selected = resp?['selected_option']?.toString();
    final correctOpt = q['correct_option']?.toString();
    final isSkipped = selected == null || selected.isEmpty;
    final isCorrect = !isSkipped && selected == correctOpt;
    final isWrong = !isSkipped && selected != correctOpt;

    final Widget chip;
    if (isCorrect) {
      chip = StatusChip('Correct +${q['marks'] ?? 0}', tone: Tone.success, icon: Icons.check_circle);
    } else if (isWrong) {
      chip = StatusChip('Wrong -${exam['negative_marking_value'] ?? 0}', tone: Tone.danger, icon: Icons.cancel);
    } else {
      chip = const StatusChip('Skipped', icon: Icons.remove_circle_outline);
    }

    return AppCard(
      borderColor: isCorrect ? AppColors.emerald200 : (isWrong ? AppColors.rose200 : null),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text('Q${i + 1}', style: theme.textTheme.labelLarge?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
              const Spacer(),
              chip,
            ],
          ),
          const SizedBox(height: 8),
          Text('${q['question_text'] ?? ''}', style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w700, height: 1.4)),
          const SizedBox(height: 12),
          for (final opt in const ['A', 'B', 'C', 'D'])
            if (q['option_${opt.toLowerCase()}'] != null) _option(context, opt, '${q['option_${opt.toLowerCase()}']}', selected, correctOpt),
        ],
      ),
    );
  }

  Widget _option(BuildContext context, String opt, String text, String? selected, String? correct) {
    final scheme = Theme.of(context).colorScheme;
    final isCorrect = correct == opt;
    final isPickedWrong = selected == opt && !isCorrect;
    final Color bg = isCorrect ? AppColors.emerald50 : (isPickedWrong ? AppColors.rose50 : scheme.surfaceContainerLow);
    final Color border = isCorrect ? AppColors.emerald500 : (isPickedWrong ? AppColors.rose500 : scheme.outlineVariant);

    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(AppRadius.field), border: Border.all(color: border)),
      child: Row(
        children: [
          Text(opt, style: TextStyle(fontWeight: FontWeight.w800, color: scheme.onSurfaceVariant)),
          const SizedBox(width: 12),
          Expanded(child: Text(text)),
          if (isCorrect) const Icon(Icons.check_circle, color: AppColors.emerald600, size: 20),
          if (isPickedWrong) const Icon(Icons.cancel, color: AppColors.rose500, size: 20),
        ],
      ),
    );
  }
}

/// Full-screen wrapper around [ResultAnalysisView] for a result payload
/// from `/api/public/results/:attemptId`.
class ResultDetailPage extends StatelessWidget {
  final Map<String, dynamic> data;
  const ResultDetailPage({super.key, required this.data});

  @override
  Widget build(BuildContext context) {
    final exam = Map<String, dynamic>.from(data['exam'] ?? {});
    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(exam['title']?.toString() ?? 'Result', maxLines: 1, overflow: TextOverflow.ellipsis),
            if ((exam['subject']?.toString() ?? '').isNotEmpty)
              Text(exam['subject'].toString(), style: Theme.of(context).textTheme.bodySmall),
          ],
        ),
      ),
      body: SafeArea(
        child: ResultAnalysisView(
          attempt: Map<String, dynamic>.from(data['attempt'] ?? {}),
          exam: exam,
          questions: (data['questions'] as List?) ?? const [],
          responses: (data['responses'] as List?) ?? const [],
        ),
      ),
    );
  }
}
