import 'package:flutter/material.dart';
import '../../../constants/permissions.dart';
import '../../../services/admin_service.dart';
import '../../../services/permissions_service.dart';
import '../../../theme/app_theme.dart';
import '../dialogs/create_exam_dialog.dart';
import '../dialogs/proctoring_dialog.dart';
import '../exam_builder_page.dart';

/// Direct port of the 'exams' tab in AdminDashboard.tsx.
class ExamsTab extends StatelessWidget {
  final List<Map<String, dynamic>> exams;
  final List<Map<String, dynamic>> students;
  final Future<void> Function() onChanged;

  const ExamsTab({super.key, required this.exams, required this.students, required this.onChanged});

  bool get _canCreate => PermissionsService.instance.has(Permissions.examCreate);

  void _showSnack(BuildContext context, String msg) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
  }

  Future<void> _createExam(BuildContext context) async {
    final result = await showDialog<Map<String, dynamic>>(context: context, builder: (_) => const CreateExamDialog());
    if (result == null) return;
    try {
      await AdminService.instance.createExam(result);
      await onChanged();
      if (context.mounted) _showSnack(context, 'Exam created successfully');
    } catch (_) {
      if (context.mounted) _showSnack(context, 'Failed to create exam');
    }
  }

  Future<void> _startExam(BuildContext context, String id, {bool isRestart = false}) async {
    try {
      await AdminService.instance.setExamStatus(id, 'active');
      await onChanged();
      if (context.mounted) _showSnack(context, isRestart ? 'Exam restarted' : 'Exam started');
    } catch (_) {
      if (context.mounted) _showSnack(context, isRestart ? 'Failed to restart exam' : 'Failed to start exam');
    }
  }

  Future<void> _endExam(BuildContext context, String id) async {
    try {
      await AdminService.instance.setExamStatus(id, 'completed');
      await onChanged();
      if (context.mounted) _showSnack(context, 'Exam ended');
    } catch (_) {
      if (context.mounted) _showSnack(context, 'Failed to end exam');
    }
  }

  Future<void> _togglePublish(BuildContext context, String id, bool current) async {
    try {
      await AdminService.instance.togglePublishResults(id, !current);
      await onChanged();
      if (context.mounted) _showSnack(context, !current ? 'Results published' : 'Results unpublished');
    } catch (_) {
      if (context.mounted) _showSnack(context, 'Failed to update results status');
    }
  }

  Future<void> _deleteExam(BuildContext context, String id) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Delete Exam'),
        content: const Text('Are you sure you want to delete this exam? This action cannot be undone.'),
        actions: [
          TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Cancel')),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AppColors.rose600),
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await AdminService.instance.deleteExam(id);
      await onChanged();
      if (context.mounted) _showSnack(context, 'Exam deleted');
    } catch (_) {
      if (context.mounted) _showSnack(context, 'Failed to delete exam');
    }
  }

  Future<void> _openProctoring(BuildContext context, String examId) async {
    await showDialog(
      context: context,
      builder: (_) => ProctoringDialog(examId: examId, students: students),
    );
  }

  @override
  Widget build(BuildContext context) {
    final perms = PermissionsService.instance;
    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: _canCreate
          ? FloatingActionButton.extended(
              onPressed: () => _createExam(context),
              icon: const Icon(Icons.add),
              label: const Text('Create Exam'),
              backgroundColor: AppColors.indigo600,
            )
          : null,
      body: exams.isEmpty
          ? const Center(child: Text('No exams yet.', style: TextStyle(color: AppColors.slate500)))
          : ListView.builder(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
              itemCount: exams.length,
              itemBuilder: (context, i) => _examCard(context, exams[i], perms),
            ),
    );
  }

  Widget _examCard(BuildContext context, Map<String, dynamic> exam, PermissionsService perms) {
    final id = (exam['id'] ?? exam['_id'] ?? '').toString();
    final status = exam['status']?.toString() ?? 'scheduled';
    final isCompleted = status == 'completed';
    final isActive = status == 'active';
    final published = exam['results_published'] == true;

    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: AppColors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppColors.slate200)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              _statusChip(status),
              const Spacer(),
              if (isCompleted && perms.has(Permissions.examUpdateStatus))
                TextButton(
                  onPressed: () => _togglePublish(context, id, published),
                  child: Text(published ? 'Published' : 'Publish'),
                ),
              if (perms.has(Permissions.proctoringViewConfig))
                IconButton(icon: const Icon(Icons.camera_alt_outlined, size: 20), onPressed: () => _openProctoring(context, id)),
              if (perms.has(Permissions.examDelete))
                IconButton(icon: const Icon(Icons.delete_outline, size: 20, color: AppColors.rose500), onPressed: () => _deleteExam(context, id)),
            ],
          ),
          Text(exam['title']?.toString() ?? '', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold)),
          Text(exam['subject']?.toString() ?? '', style: const TextStyle(color: AppColors.slate500)),
          const SizedBox(height: 10),
          Row(children: [
            const Icon(Icons.access_time, size: 15, color: AppColors.slate400),
            const SizedBox(width: 6),
            Text('${exam['duration_minutes'] ?? 0} minutes', style: const TextStyle(fontSize: 13, color: AppColors.slate600)),
            const SizedBox(width: 16),
            const Icon(Icons.description_outlined, size: 15, color: AppColors.slate400),
            const SizedBox(width: 6),
            Text('${exam['total_marks'] ?? 0} marks', style: const TextStyle(fontSize: 13, color: AppColors.slate600)),
          ]),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: isCompleted
                    ? OutlinedButton(onPressed: () => _startExam(context, id, isRestart: true), child: const Text('Restart'))
                    : isActive
                        ? OutlinedButton(
                            style: OutlinedButton.styleFrom(foregroundColor: AppColors.rose600),
                            onPressed: () => _endExam(context, id),
                            child: const Text('End Exam'))
                        : ElevatedButton(
                            style: ElevatedButton.styleFrom(backgroundColor: AppColors.emerald600),
                            onPressed: () => _startExam(context, id),
                            child: const Text('Start Exam')),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: OutlinedButton(
                  onPressed: () async {
                    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => ExamBuilderPage(examId: id)));
                    onChanged();
                  },
                  child: const Text('Manage'),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _statusChip(String status) {
    Color bg = AppColors.amber100, fg = AppColors.amber700;
    String label = 'SCHEDULED';
    if (status == 'active') {
      bg = AppColors.emerald100;
      fg = AppColors.emerald700;
      label = 'ACTIVE';
    } else if (status == 'completed') {
      bg = AppColors.slate100;
      fg = AppColors.slate600;
      label = 'COMPLETED';
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(20)),
      child: Text(label, style: TextStyle(color: fg, fontWeight: FontWeight.bold, fontSize: 11)),
    );
  }
}
