import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

/// Shared "score card + per-question breakdown" view, used by both
/// PublicResultsPage and the student dashboard's result modal - matches the
/// duplicated markup in PublicResults.tsx / StudentDashboard.tsx.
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
    final totalMarks = exam['total_marks'] ?? 0;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Container(
          padding: const EdgeInsets.all(24),
          decoration: BoxDecoration(color: AppColors.indigo600, borderRadius: BorderRadius.circular(20)),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Total Score', style: TextStyle(color: AppColors.indigo100, fontWeight: FontWeight.w600)),
              const SizedBox(height: 4),
              Row(
                crossAxisAlignment: CrossAxisAlignment.baseline,
                textBaseline: TextBaseline.alphabetic,
                children: [
                  Text('${attempt['score'] ?? 0}',
                      style: const TextStyle(fontSize: 40, fontWeight: FontWeight.w800, color: Colors.white)),
                  Text(' / $totalMarks',
                      style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w600, color: Colors.white70)),
                ],
              ),
              const SizedBox(height: 16),
              Row(
                children: [
                  _statChip('Correct', '${attempt['correct_count'] ?? 0}', AppColors.emerald300),
                  const SizedBox(width: 12),
                  _statChip('Wrong', '${attempt['wrong_count'] ?? 0}', AppColors.rose300),
                  const SizedBox(width: 12),
                  _statChip('Skipped', '${attempt['unattempted_count'] ?? 0}', AppColors.slate300),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 24),
        const Text('Questions Analysis',
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: AppColors.slate800)),
        const Divider(height: 24, color: AppColors.slate200),
        for (var i = 0; i < questions.length; i++) _questionCard(i),
      ],
    );
  }

  Widget _statChip(String label, String value, Color valueColor) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10),
        decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(12)),
        child: Column(
          children: [
            Text(label, style: const TextStyle(color: AppColors.indigo100, fontSize: 12, fontWeight: FontWeight.w600)),
            const SizedBox(height: 2),
            Text(value, style: TextStyle(color: valueColor, fontSize: 20, fontWeight: FontWeight.bold)),
          ],
        ),
      ),
    );
  }

  Widget _questionCard(int i) {
    final q = Map<String, dynamic>.from(questions[i]);
    final qId = (q['_id'] ?? q['id'])?.toString();
    final resp = responses.map((r) => Map<String, dynamic>.from(r)).cast<Map<String, dynamic>?>().firstWhere(
          (r) => r?['question_id']?.toString() == qId,
          orElse: () => null,
        );
    final selected = resp?['selected_option']?.toString();
    final correctOpt = q['correct_option']?.toString();
    final isCorrect = selected != null && selected == correctOpt;
    final isWrong = selected != null && selected.isNotEmpty && selected != correctOpt;
    final isSkipped = selected == null || selected.isEmpty;

    Color borderColor = AppColors.slate200;
    if (isCorrect) borderColor = AppColors.emerald200;
    if (isWrong) borderColor = AppColors.rose200;

    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: borderColor, width: 2),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Q${i + 1}.', style: const TextStyle(fontWeight: FontWeight.bold, color: AppColors.slate500)),
              const SizedBox(width: 8),
              Expanded(
                child: Text('${q['question_text'] ?? ''}',
                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: AppColors.slate900)),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Align(
            alignment: Alignment.centerRight,
            child: _statusBadge(isCorrect, isWrong, isSkipped, q['marks'], exam['negative_marking_value'] ?? 0),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: ['A', 'B', 'C', 'D'].where((opt) => q['option_${opt.toLowerCase()}'] != null).map((opt) {
              final isSelected = selected == opt;
              final isActualCorrect = correctOpt == opt;
              Color bg = AppColors.slate50;
              Color border = AppColors.slate200;
              if (isActualCorrect) {
                bg = AppColors.emerald100;
                border = AppColors.emerald500;
              } else if (isSelected && isWrong) {
                bg = AppColors.rose100;
                border = AppColors.rose500;
              }
              return Container(
                width: 260,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(8), border: Border.all(color: border)),
                child: Row(
                  children: [
                    Text('$opt  ', style: const TextStyle(fontWeight: FontWeight.bold)),
                    Expanded(child: Text('${q['option_${opt.toLowerCase()}']}')),
                    if (isActualCorrect) const Icon(Icons.check_circle, color: AppColors.emerald600, size: 18),
                    if (isSelected && !isActualCorrect) const Icon(Icons.cancel, color: AppColors.rose500, size: 18),
                  ],
                ),
              );
            }).toList(),
          ),
        ],
      ),
    );
  }

  Widget _statusBadge(bool isCorrect, bool isWrong, bool isSkipped, dynamic marks, dynamic negativeMarking) {
    if (isCorrect) return _badge('Correct (+$marks)', AppColors.emerald100, AppColors.emerald700, Icons.check_circle);
    if (isWrong) return _badge('Wrong (-$negativeMarking)', AppColors.rose100, AppColors.rose700, Icons.cancel);
    return _badge('Skipped', AppColors.slate100, AppColors.slate500, Icons.remove_circle_outline);
  }

  Widget _badge(String text, Color bg, Color fg, IconData icon) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(20)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: fg),
          const SizedBox(width: 4),
          Text(text, style: TextStyle(color: fg, fontWeight: FontWeight.bold, fontSize: 12)),
        ],
      ),
    );
  }
}
