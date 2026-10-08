import 'package:flutter/material.dart';
import '../../../constants/permissions.dart';
import '../../../core/widgets/widgets.dart';
import '../../../services/admin_service.dart';
import '../../../services/permissions_service.dart';
import '../../../theme/app_theme.dart';
import '../admin_lookup.dart';
import '../dialogs/create_exam_dialog.dart';
import '../dialogs/proctoring_dialog.dart';
import '../exam_builder_page.dart';

/// Port of the 'exams' tab in AdminDashboard.tsx. Exam delete keeps a
/// confirmation (it cascades to questions and attempts) instead of
/// swipe-to-undo.
class ExamsTab extends StatelessWidget {
  final List<Map<String, dynamic>> exams;
  final List<Map<String, dynamic>> students;
  final Future<void> Function() onChanged;

  const ExamsTab({super.key, required this.exams, required this.students, required this.onChanged});

  void _snack(BuildContext context, String msg) {
    if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
  }

  Future<void> _createExam(BuildContext context) async {
    final created = await showDialog<bool>(context: context, builder: (_) => const CreateExamDialog());
    if (created != true) return;
    await onChanged();
    if (context.mounted) _snack(context, 'Exam created successfully');
  }

  Future<void> _setStatus(BuildContext context, String id, String status, String okMsg, String failMsg) async {
    try {
      await AdminService.instance.setExamStatus(id, status);
      await onChanged();
      if (context.mounted) _snack(context, okMsg);
    } catch (_) {
      if (context.mounted) _snack(context, failMsg);
    }
  }

  Future<void> _togglePublish(BuildContext context, String id, bool current) async {
    try {
      await AdminService.instance.togglePublishResults(id, !current);
      await onChanged();
      if (context.mounted) _snack(context, !current ? 'Results published' : 'Results unpublished');
    } catch (_) {
      if (context.mounted) _snack(context, 'Failed to update results status');
    }
  }

  Future<void> _deleteExam(BuildContext context, Map<String, dynamic> exam) async {
    final ok = await confirmDestructive(
      context,
      title: 'Delete exam?',
      message: '"${exam['title'] ?? ''}" and all its questions and student attempts will be removed. This cannot be undone.',
    );
    if (!ok || !context.mounted) return;
    try {
      await AdminService.instance.deleteExam(idOf(exam));
      await onChanged();
      if (context.mounted) _snack(context, 'Exam deleted');
    } catch (_) {
      if (context.mounted) _snack(context, 'Failed to delete exam');
    }
  }

  @override
  Widget build(BuildContext context) {
    final perms = PermissionsService.instance;
    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: perms.has(Permissions.examCreate)
          ? FloatingActionButton.extended(
              onPressed: () => _createExam(context),
              icon: const Icon(Icons.add),
              label: const Text('Create Exam'),
            )
          : null,
      body: RefreshIndicator(
        onRefresh: onChanged,
        child: exams.isEmpty
            ? ListView(children: const [
                EmptyState(icon: Icons.quiz_outlined, title: 'No exams yet', hint: 'Create an exam to get started.'),
              ])
            : ListView.builder(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 96),
                itemCount: exams.length,
                itemBuilder: (context, i) => _examCard(context, exams[i], perms),
              ),
      ),
    );
  }

  Widget _examCard(BuildContext context, Map<String, dynamic> exam, PermissionsService perms) {
    final theme = Theme.of(context);
    final id = idOf(exam);
    final status = exam['status']?.toString() ?? 'scheduled';
    final isCompleted = status == 'completed';
    final isActive = status == 'active';
    final published = exam['results_published'] == true;
    final canStatus = perms.has(Permissions.examUpdateStatus);

    final StatusChip chip = isActive
        ? const StatusChip('Active', tone: Tone.success, dot: true)
        : isCompleted
            ? const StatusChip('Completed')
            : const StatusChip('Scheduled', tone: Tone.warning);

    return AppCard(
      margin: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              chip,
              if (isCompleted && published) ...[const SizedBox(width: 6), const StatusChip('Published', tone: Tone.primary)],
              const Spacer(),
              if (perms.has(Permissions.proctoringViewConfig))
                IconButton(
                  tooltip: 'Proctoring settings',
                  icon: const Icon(Icons.videocam_outlined, size: 20),
                  onPressed: () => showDialog(
                    context: context,
                    builder: (_) => ProctoringDialog(examId: id, examTitle: exam['title']?.toString(), students: students),
                  ),
                ),
              if (perms.has(Permissions.examDelete))
                IconButton(
                  tooltip: 'Delete exam',
                  icon: Icon(Icons.delete_outline, size: 20, color: theme.colorScheme.error),
                  onPressed: () => _deleteExam(context, exam),
                ),
            ],
          ),
          const SizedBox(height: 4),
          Text(exam['title']?.toString() ?? '', style: theme.textTheme.titleMedium),
          if ((exam['subject']?.toString() ?? '').isNotEmpty)
            Text(exam['subject'].toString(), style: TextStyle(color: theme.colorScheme.onSurfaceVariant)),
          const SizedBox(height: 10),
          Wrap(spacing: 16, runSpacing: 6, children: [
            _meta(context, Icons.timer_outlined, '${exam['duration_minutes'] ?? 0} minutes'),
            _meta(context, Icons.star_outline, '${exam['total_marks'] ?? 0} marks'),
          ]),
          const SizedBox(height: 14),
          Row(
            children: [
              if (canStatus)
                Expanded(
                  child: isActive
                      ? OutlinedButton(
                          style: OutlinedButton.styleFrom(foregroundColor: theme.colorScheme.error),
                          onPressed: () => _setStatus(context, id, 'completed', 'Exam ended', 'Failed to end exam'),
                          child: const Text('End Exam'),
                        )
                      : FilledButton(
                          style: FilledButton.styleFrom(backgroundColor: AppColors.emerald600),
                          onPressed: () => _setStatus(
                            context,
                            id,
                            'active',
                            isCompleted ? 'Exam restarted' : 'Exam started',
                            isCompleted ? 'Failed to restart exam' : 'Failed to start exam',
                          ),
                          child: Text(isCompleted ? 'Restart' : 'Start Exam'),
                        ),
                ),
              if (canStatus) const SizedBox(width: 10),
              Expanded(
                child: FilledButton.tonal(
                  onPressed: () async {
                    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => ExamBuilderPage(examId: id)));
                    onChanged();
                  },
                  child: const Text('Manage'),
                ),
              ),
            ],
          ),
          if (isCompleted && canStatus) ...[
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              child: TextButton.icon(
                onPressed: () => _togglePublish(context, id, published),
                icon: Icon(published ? Icons.visibility_off_outlined : Icons.campaign_outlined),
                label: Text(published ? 'Unpublish results' : 'Publish results'),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _meta(BuildContext context, IconData icon, String text) {
    final muted = Theme.of(context).colorScheme.onSurfaceVariant;
    return Row(mainAxisSize: MainAxisSize.min, children: [
      Icon(icon, size: 16, color: muted),
      const SizedBox(width: 6),
      Text(text, style: TextStyle(color: muted, fontWeight: FontWeight.w600, fontSize: 13)),
    ]);
  }
}
