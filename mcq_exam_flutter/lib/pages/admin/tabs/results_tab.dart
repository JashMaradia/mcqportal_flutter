import 'package:flutter/material.dart';
import '../../../constants/permissions.dart';
import '../../../services/admin_service.dart';
import '../../../services/permissions_service.dart';
import '../../../theme/app_theme.dart';
import '../dialogs/result_details_dialog.dart';
import '../export_csv.dart';

/// Port of the 'results' tab in AdminDashboard.tsx. Excel/PDF export in the
/// original become a single CSV export here (shared via the OS share sheet)
/// - same underlying data, without pulling in binary xlsx/pdf generators.
class ResultsTab extends StatefulWidget {
  final List<Map<String, dynamic>> results;
  final List<Map<String, dynamic>> exams;
  final List<Map<String, dynamic>> students;
  final Future<void> Function() onChanged;

  const ResultsTab({super.key, required this.results, required this.exams, required this.students, required this.onChanged});

  @override
  State<ResultsTab> createState() => _ResultsTabState();
}

class _ResultsTabState extends State<ResultsTab> {
  String _search = '';
  String _examFilter = 'All';
  final Set<String> _selected = {};

  String _studentName(Map<String, dynamic> r) {
    final direct = r['studentName'] ?? r['student_name'];
    if (direct != null && direct != 'Unknown') return direct.toString();
    final match = widget.students.firstWhere(
      (s) => s['id'] == r['student_id'] || s['enrollment_number'] == r['enrollment_number'],
      orElse: () => const {},
    );
    return match['name']?.toString() ?? 'Unknown';
  }

  String _examTitle(Map<String, dynamic> r) {
    final direct = r['examTitle'] ?? r['exam_title'];
    if (direct != null) return direct.toString();
    final match = widget.exams.firstWhere(
      (e) => (e['id'] ?? e['_id'])?.toString() == (r['exam_id'] ?? r['examId'])?.toString(),
      orElse: () => const {},
    );
    return match['title']?.toString() ?? 'Unknown Exam';
  }

  List<Map<String, dynamic>> get _filtered {
    return widget.results.where((r) {
      if (_examFilter != 'All' && (r['exam_id'] ?? r['examId'])?.toString() != _examFilter) return false;
      if (_search.isNotEmpty && !(r['enrollment_number'] ?? '').toString().toLowerCase().contains(_search.toLowerCase())) return false;
      return true;
    }).toList();
  }

  Future<void> _exportCsv() async {
    final rows = _filtered
        .map((r) => [
              _studentName(r),
              r['enrollment_number']?.toString() ?? '',
              r['studentDepartment']?.toString() ?? '',
              r['studentDivision']?.toString() ?? '',
              _examTitle(r),
              '${r['score'] ?? ''}',
              r['status']?.toString() ?? '',
            ])
        .toList();
    await exportCsvAndShare(
      filename: 'student_results.csv',
      headers: const ['Student', 'Enrollment No', 'Department', 'Division', 'Exam', 'Score', 'Status'],
      rows: rows,
    );
  }

  Future<void> _deleteResult(String id) async {
    try {
      await AdminService.instance.deleteResult(id);
      await widget.onChanged();
    } catch (_) {}
  }

  Future<void> _bulkDelete() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Delete Results'),
        content: Text('Delete ${_selected.length} result(s)? This cannot be undone.'),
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
      await AdminService.instance.bulkDeleteResults(_selected.toList());
      setState(() => _selected.clear());
      await widget.onChanged();
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final perms = PermissionsService.instance;
    final filtered = _filtered;
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            children: [
              Row(children: [
                Expanded(
                  child: TextField(
                    decoration: const InputDecoration(hintText: 'Search enrollment no.', isDense: true),
                    onChanged: (v) => setState(() => _search = v),
                  ),
                ),
                const SizedBox(width: 8),
                IconButton(icon: const Icon(Icons.ios_share), tooltip: 'Export CSV', onPressed: _exportCsv),
              ]),
              const SizedBox(height: 8),
              SizedBox(
                width: double.infinity,
                child: DropdownButtonFormField<String>(
                  initialValue: _examFilter,
                  isExpanded: true,
                  decoration: const InputDecoration(isDense: true, labelText: 'Exam'),
                  items: [
                    const DropdownMenuItem(value: 'All', child: Text('All Exams')),
                    ...widget.exams.map((e) => DropdownMenuItem(
                          value: (e['id'] ?? e['_id']).toString(),
                          child: Text(e['title']?.toString() ?? '', overflow: TextOverflow.ellipsis),
                        )),
                  ],
                  onChanged: (v) => setState(() => _examFilter = v ?? 'All'),
                ),
              ),
            ],
          ),
        ),
        if (_selected.isNotEmpty)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Align(
              alignment: Alignment.centerRight,
              child: ElevatedButton.icon(
                style: ElevatedButton.styleFrom(backgroundColor: AppColors.rose600),
                onPressed: _bulkDelete,
                icon: const Icon(Icons.delete),
                label: Text('Delete Selected (${_selected.length})'),
              ),
            ),
          ),
        Expanded(
          child: filtered.isEmpty
              ? const Center(child: Text('No results available yet.', style: TextStyle(color: AppColors.slate500)))
              : ListView.builder(
                  padding: const EdgeInsets.all(12),
                  itemCount: filtered.length,
                  itemBuilder: (context, i) {
                    final r = filtered[i];
                    final id = (r['id'] ?? r['_id']).toString();
                    return Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      decoration: BoxDecoration(color: AppColors.white, borderRadius: BorderRadius.circular(14), border: Border.all(color: AppColors.slate200)),
                      child: CheckboxListTile(
                        value: _selected.contains(id),
                        onChanged: (v) => setState(() => v == true ? _selected.add(id) : _selected.remove(id)),
                        controlAffinity: ListTileControlAffinity.leading,
                        title: Text(_studentName(r), style: const TextStyle(fontWeight: FontWeight.bold)),
                        subtitle: Text('${r['enrollment_number'] ?? '-'} • ${_examTitle(r)} • Score: ${r['score'] ?? 0}'),
                        secondary: Row(mainAxisSize: MainAxisSize.min, children: [
                          IconButton(
                            icon: const Icon(Icons.visibility_outlined, size: 20),
                            onPressed: () => showDialog(context: context, builder: (_) => ResultDetailsDialog(result: r)),
                          ),
                          if (perms.has(Permissions.resultDelete))
                            IconButton(icon: const Icon(Icons.delete_outline, size: 20, color: AppColors.rose500), onPressed: () => _deleteResult(id)),
                        ]),
                      ),
                    );
                  },
                ),
        ),
      ],
    );
  }
}
