import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../../constants/permissions.dart';
import '../../../core/widgets/widgets.dart';
import '../../../services/permissions_service.dart';
import '../../../theme/app_theme.dart';
import '../admin_lookup.dart';

/// Dashboard landing: stat cards, submissions trend (line), results per exam
/// (bar), result status split (pie) and recent activity. Built purely from
/// data the dashboard already loads - no extra backend calls.
class OverviewTab extends StatelessWidget {
  final List<Map<String, dynamic>> exams;
  final List<Map<String, dynamic>> students;
  final List<Map<String, dynamic>> results;
  final List<Map<String, dynamic>> departments;
  final Future<void> Function() onRefresh;
  final void Function(String sectionId) onOpen;

  const OverviewTab({
    super.key,
    required this.exams,
    required this.students,
    required this.results,
    required this.departments,
    required this.onRefresh,
    required this.onOpen,
  });

  DateTime? _submittedAt(Map<String, dynamic> r) => DateTime.tryParse((r['submitted_at'] ?? '').toString())?.toLocal();

  @override
  Widget build(BuildContext context) {
    final perms = PermissionsService.instance;
    final canResults = perms.has(Permissions.resultView);
    final canStudents = perms.has(Permissions.studentView);
    final canExams = perms.has(Permissions.examView);

    final activeExams = exams.where((e) => e['status'] == 'active').length;
    final scores = results.map((r) => r['score']).whereType<num>().toList();
    final avgScore = scores.isEmpty ? 0.0 : scores.reduce((a, b) => a + b) / scores.length;

    return RefreshIndicator(
      onRefresh: onRefresh,
      child: LayoutBuilder(builder: (context, constraints) {
        final wide = constraints.maxWidth >= 720;
        final stats = <Widget>[
          if (canExams) _StatCard('Exams', '${exams.length}', '$activeExams active now', Icons.quiz_outlined, Tone.primary, () => onOpen('exams')),
          if (canStudents) _StatCard('Students', '${students.length}', 'registered', Icons.school_outlined, Tone.success, () => onOpen('students')),
          if (canResults) _StatCard('Results', '${results.length}', 'submissions', Icons.assignment_turned_in_outlined, Tone.warning, () => onOpen('results')),
          if (canResults) _StatCard('Avg score', avgScore.toStringAsFixed(1), 'across all results', Icons.insights_outlined, Tone.neutral, () => onOpen('results')),
        ];

        return ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
          children: [
            GridView.count(
              crossAxisCount: wide ? 4 : 2,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: 12,
              crossAxisSpacing: 12,
              // Taller cells when the system font is scaled up, so text never clips.
              childAspectRatio: (wide ? 1.9 : 1.6) / MediaQuery.textScalerOf(context).scale(1),
              children: stats,
            ),
            if (canResults) ...[
              const SizedBox(height: 8),
              const SectionHeader('Submissions · last 7 days'),
              AppCard(child: LineChart(data: _lastSevenDays())),
              const SizedBox(height: 8),
              if (wide)
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(child: _perExamCard(context)),
                    const SizedBox(width: 12),
                    Expanded(child: _statusCard(context)),
                  ],
                )
              else ...[
                _perExamCard(context),
                _statusCard(context),
              ],
              SectionHeader('Recent activity', actionLabel: 'View all', onAction: () => onOpen('results')),
              ..._recentActivity(context),
            ],
            if (!canResults && departments.isNotEmpty) ...[
              const SizedBox(height: 8),
              SectionHeader('Departments', actionLabel: 'Manage', onAction: () => onOpen('departments')),
              AppCard(
                child: Text(
                  '${departments.where((d) => (d['isCurrentlyActive'] ?? d['isActive']) == true).length} of ${departments.length} departments have exam access enabled.',
                ),
              ),
            ],
          ],
        );
      }),
    );
  }

  List<ChartPoint> _lastSevenDays() {
    final today = DateTime.now();
    final start = DateTime(today.year, today.month, today.day).subtract(const Duration(days: 6));
    final counts = List<int>.filled(7, 0);
    for (final r in results) {
      final at = _submittedAt(r);
      if (at == null) continue;
      final day = DateTime(at.year, at.month, at.day).difference(start).inDays;
      if (day >= 0 && day < 7) counts[day]++;
    }
    return [
      for (var i = 0; i < 7; i++) ChartPoint(DateFormat('EEE').format(start.add(Duration(days: i))), counts[i].toDouble()),
    ];
  }

  Widget _perExamCard(BuildContext context) {
    final counts = <String, int>{};
    for (final r in results) {
      final title = resultExamTitle(r, exams);
      counts[title] = (counts[title] ?? 0) + 1;
    }
    final top = counts.entries.toList()..sort((a, b) => b.value.compareTo(a.value));
    final data = top.take(5).map((e) => ChartPoint(e.key, e.value.toDouble())).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionHeader('Results per exam'),
        AppCard(
          margin: const EdgeInsets.only(bottom: 8),
          child: data.isEmpty
              ? const EmptyState(icon: Icons.bar_chart_outlined, title: 'No results yet')
              : BarChart(data: data),
        ),
      ],
    );
  }

  Widget _statusCard(BuildContext context) {
    final submitted = results.where((r) => r['status'] == 'submitted').length;
    final auto = results.where((r) => r['status'] == 'auto_submitted').length;
    final other = results.length - submitted - auto;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SectionHeader('Result status'),
        AppCard(
          margin: const EdgeInsets.only(bottom: 8),
          child: results.isEmpty
              ? const EmptyState(icon: Icons.pie_chart_outline, title: 'No results yet')
              : Center(
                  child: PieChart(
                    segments: [
                      ChartSegment('Submitted', submitted.toDouble(), AppColors.emerald500),
                      ChartSegment('Auto', auto.toDouble(), AppColors.amber500),
                      if (other > 0) ChartSegment('Other', other.toDouble(), AppColors.slate400),
                    ],
                    center: Text('${results.length}', style: Theme.of(context).textTheme.titleLarge),
                  ),
                ),
        ),
      ],
    );
  }

  List<Widget> _recentActivity(BuildContext context) {
    final theme = Theme.of(context);
    final sorted = [...results]..sort((a, b) {
        final ta = _submittedAt(a) ?? DateTime.fromMillisecondsSinceEpoch(0);
        final tb = _submittedAt(b) ?? DateTime.fromMillisecondsSinceEpoch(0);
        return tb.compareTo(ta);
      });
    if (sorted.isEmpty) {
      return const [EmptyState(icon: Icons.history, title: 'No activity yet', hint: 'Submitted exams will show up here.')];
    }
    return [
      AppCard(
        padding: EdgeInsets.zero,
        child: Column(
          children: [
            for (var i = 0; i < sorted.length && i < 5; i++) ...[
              if (i > 0) const Divider(indent: 16, endIndent: 16),
              ListTile(
                leading: CircleAvatar(
                  backgroundColor: theme.colorScheme.primaryContainer,
                  child: Icon(Icons.assignment_turned_in_outlined, color: theme.colorScheme.onPrimaryContainer, size: 20),
                ),
                title: Text(resultStudentName(sorted[i], students), maxLines: 1, overflow: TextOverflow.ellipsis),
                subtitle: Text(
                  '${resultExamTitle(sorted[i], exams)}'
                  '${_submittedAt(sorted[i]) != null ? ' · ${DateFormat('dd MMM, hh:mm a').format(_submittedAt(sorted[i])!)}' : ''}',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                trailing: Text('${sorted[i]['score'] ?? 0}', style: theme.textTheme.titleMedium?.copyWith(color: theme.colorScheme.primary)),
              ),
            ],
          ],
        ),
      ),
    ];
  }
}

class _StatCard extends StatelessWidget {
  final String label;
  final String value;
  final String caption;
  final IconData icon;
  final Tone tone;
  final VoidCallback onTap;

  const _StatCard(this.label, this.value, this.caption, this.icon, this.tone, this.onTap);

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = tone.colors;
    return AppCard(
      onTap: onTap,
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(label, style: theme.textTheme.labelLarge?.copyWith(color: theme.colorScheme.onSurfaceVariant))),
              Container(
                padding: const EdgeInsets.all(6),
                decoration: BoxDecoration(color: c.background, borderRadius: BorderRadius.circular(10)),
                child: Icon(icon, size: 18, color: c.foreground),
              ),
            ],
          ),
          const Spacer(),
          FittedBox(
            fit: BoxFit.scaleDown,
            alignment: Alignment.centerLeft,
            child: Text(value, style: theme.textTheme.headlineSmall),
          ),
          Text(caption, maxLines: 1, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodySmall),
        ],
      ),
    );
  }
}
