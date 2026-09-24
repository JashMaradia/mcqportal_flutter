import 'dart:async';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../models/exam.dart';
import '../models/user.dart';
import '../services/auth_service.dart';
import '../services/student_service.dart';
import '../services/public_results_service.dart';
import '../services/socket_service.dart';
import '../theme/app_theme.dart';
import '../widgets/result_analysis_view.dart';
import 'exam_room_page.dart';
import 'login_page.dart';

/// Direct port of StudentDashboard.tsx.
class StudentDashboardPage extends StatefulWidget {
  const StudentDashboardPage({super.key});

  @override
  State<StudentDashboardPage> createState() => _StudentDashboardPageState();
}

class _StudentDashboardPageState extends State<StudentDashboardPage> {
  AppUser? _user;
  List<StudentExam> _exams = [];
  String? _maintenanceMessage;
  Map<String, dynamic>? _detailedResult;
  String? _loadingResultAttemptId;

  Timer? _pollTimer;
  Timer? _maintenanceTimer;
  final _socket = SocketService();

  bool _showProfileModal = false;
  final _profileNameCtrl = TextEditingController();
  String? _profileDept;
  String? _profileDiv;
  bool _updatingProfile = false;

  static const _departments = ['MSC-IT Noon', 'MCA', 'IMCA', 'MSc-IT intigrated'];
  static const _divisions = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    _user = await AuthService.instance.getUser();
    _profileNameCtrl.text = (_user?.name == 'Demo Student') ? '' : (_user?.name ?? '');
    _profileDept = (_user?.department?.isNotEmpty ?? false) ? _user!.department : null;
    _profileDiv = (_user?.division?.isNotEmpty ?? false) ? _user!.division : null;

    if (_user != null && (_user!.name == 'Demo Student' || (_user!.department ?? '').isEmpty || (_user!.division ?? '').isEmpty)) {
      _showProfileModal = true;
    }
    if (mounted) setState(() {});

    await _fetchExams();
    _pollTimer = Timer.periodic(const Duration(seconds: 10), (_) => _fetchExams());
    _maintenanceTimer = Timer.periodic(const Duration(seconds: 20), (_) => _checkMaintenance());
    _checkMaintenance();
    _socket.connectStudentDashboard(onRefresh: _fetchExams);
  }

  Future<void> _checkMaintenance() async {
    try {
      final data = await StudentService.instance.fetchStatus();
      if (data['maintenanceMode'] == true && mounted) {
        setState(() => _maintenanceMessage = data['message']?.toString());
      }
    } catch (_) {}
  }

  Future<void> _fetchExams() async {
    try {
      final exams = await StudentService.instance.fetchExams();
      if (!mounted) return;
      setState(() => _exams = exams);
      for (final ex in exams) {
        if (ex.status == 'active' && ex.attemptStatus != 'submitted') {
          StudentService.instance.enterExam(ex.id);
        }
      }
    } catch (_) {
      // Ignore transient network errors, matching the web client.
    }
  }

  Future<void> _handleLogout() async {
    await AuthService.instance.clear();
    if (!mounted) return;
    Navigator.of(context).pushAndRemoveUntil(MaterialPageRoute(builder: (_) => const LoginPage()), (r) => false);
  }

  Future<void> _handleEnterExam(String examId) async {
    await Navigator.of(context).push(MaterialPageRoute(builder: (_) => ExamRoomPage(examId: examId)));
    _fetchExams();
  }

  Future<void> _handleViewResults(String? attemptId) async {
    if (attemptId == null) return;
    setState(() => _loadingResultAttemptId = attemptId);
    try {
      final data = await PublicResultsService.instance.details(attemptId, _user?.enrollmentNumber ?? '');
      if (mounted) setState(() => _detailedResult = data);
    } catch (_) {}
    if (mounted) setState(() => _loadingResultAttemptId = null);
  }

  Future<void> _handleUpdateProfile() async {
    if (_profileNameCtrl.text.trim().isEmpty || _profileDept == null || _profileDiv == null) {
      _showSnack('Please fill all fields');
      return;
    }
    setState(() => _updatingProfile = true);
    try {
      final updated = await StudentService.instance.updateProfile(
        name: _profileNameCtrl.text.trim(),
        department: _profileDept!,
        division: _profileDiv!,
      );
      await AuthService.instance.setUser(updated);
      _user = await AuthService.instance.getUser();
      if (mounted) {
        setState(() => _showProfileModal = false);
        _showSnack('Profile updated successfully');
      }
      _fetchExams();
    } catch (_) {
      _showSnack('Failed to update profile');
    } finally {
      if (mounted) setState(() => _updatingProfile = false);
    }
  }

  void _showSnack(String msg) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _maintenanceTimer?.cancel();
    _socket.disconnect();
    _profileNameCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_maintenanceMessage != null) {
      return Scaffold(
        backgroundColor: AppColors.slate50,
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Container(
              padding: const EdgeInsets.all(28),
              decoration: BoxDecoration(
                color: AppColors.white,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppColors.amber200),
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.error_outline, color: AppColors.amber500, size: 48),
                  const SizedBox(height: 16),
                  const Text('System Maintenance', style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold)),
                  const SizedBox(height: 8),
                  Text(_maintenanceMessage!, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.slate600)),
                ],
              ),
            ),
          ),
        ),
      );
    }

    return Scaffold(
      backgroundColor: AppColors.slate50,
      body: SafeArea(
        child: Column(
          children: [
            _buildHeader(),
            Expanded(
              child: RefreshIndicator(
                onRefresh: _fetchExams,
                child: _exams.isEmpty
                    ? ListView(
                        padding: const EdgeInsets.all(24),
                        children: const [
                          SizedBox(height: 80),
                          Center(
                            child: Text('No exams assigned to you yet.', style: TextStyle(color: AppColors.slate500)),
                          ),
                        ],
                      )
                    : ListView.builder(
                        padding: const EdgeInsets.all(16),
                        itemCount: _exams.length,
                        itemBuilder: (context, i) => _examCard(_exams[i]),
                      ),
              ),
            ),
          ],
        ),
      ),
      bottomSheet: _detailedResult != null ? _resultSheet() : (_showProfileModal ? _profileSheet() : null),
    );
  }

  Widget _buildHeader() {
    return Container(
      color: AppColors.white,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      child: Row(
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(color: AppColors.indigo600, borderRadius: BorderRadius.circular(10)),
            child: const Icon(Icons.menu_book, color: Colors.white, size: 20),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Exam Portal - Student',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontWeight: FontWeight.w600, fontSize: 16, color: AppColors.slate900)),
                Text(
                  '${_user?.name ?? ''} (${_user?.enrollmentNumber ?? ''})',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(color: AppColors.slate500, fontSize: 12, fontWeight: FontWeight.w500),
                ),
              ],
            ),
          ),
          IconButton(icon: const Icon(Icons.refresh, color: AppColors.slate500), onPressed: _fetchExams),
          IconButton(icon: const Icon(Icons.logout, color: AppColors.slate700), onPressed: _handleLogout),
        ],
      ),
    );
  }

  Widget _examCard(StudentExam exam) {
    return Container(
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: AppColors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.slate200),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(exam.title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold, color: AppColors.slate900)),
                    Text(exam.subject,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(color: AppColors.slate500, fontWeight: FontWeight.w500)),
                  ],
                ),
              ),
              _statusBadge(exam),
            ],
          ),
          const Divider(height: 24, color: AppColors.slate100),
          Row(
            children: [
              const Icon(Icons.access_time, size: 16, color: AppColors.slate500),
              const SizedBox(width: 8),
              Text('${exam.durationMinutes} mins duration',
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.slate600)),
            ],
          ),
          if (exam.startTime != null) ...[
            const SizedBox(height: 10),
            Row(
              children: [
                const Icon(Icons.calendar_today, size: 15, color: AppColors.indigo600),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('START TIME (IST)',
                          style: TextStyle(fontSize: 10, fontWeight: FontWeight.bold, color: AppColors.slate400)),
                      Text(
                        DateFormat('dd MMM yyyy, hh:mm a').format(exam.startTime!.toLocal()),
                        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.slate700),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ],
          const SizedBox(height: 16),
          SizedBox(width: double.infinity, child: _actionButton(exam)),
        ],
      ),
    );
  }

  Widget _statusBadge(StudentExam exam) {
    if (exam.isSubmitted) return _badge('Completed', AppColors.emerald100, AppColors.emerald700);
    if (exam.isAdminStarted) return _badge('Active Now', AppColors.emerald100, AppColors.emerald700, dot: true);
    if (exam.status == 'completed') return _badge('Ended', AppColors.slate100, AppColors.slate600);
    return _badge('Scheduled', AppColors.amber100, AppColors.amber700);
  }

  Widget _badge(String text, Color bg, Color fg, {bool dot = false}) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(20)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (dot) ...[
            Container(width: 6, height: 6, decoration: const BoxDecoration(color: AppColors.emerald500, shape: BoxShape.circle)),
            const SizedBox(width: 5),
          ],
          Text(text, style: TextStyle(color: fg, fontWeight: FontWeight.w800, fontSize: 11)),
        ],
      ),
    );
  }

  Widget _actionButton(StudentExam exam) {
    if (exam.isSubmitted) {
      if (exam.resultsPublished) {
        final loading = _loadingResultAttemptId == exam.attemptId;
        return OutlinedButton.icon(
          onPressed: loading ? null : () => _handleViewResults(exam.attemptId),
          icon: loading
              ? const SizedBox(height: 14, width: 14, child: CircularProgressIndicator(strokeWidth: 2))
              : const Icon(Icons.description_outlined, size: 18),
          label: const Text('View Results'),
          style: OutlinedButton.styleFrom(
            foregroundColor: AppColors.indigo700,
            backgroundColor: AppColors.indigo50,
            side: const BorderSide(color: AppColors.indigo200),
            padding: const EdgeInsets.symmetric(vertical: 14),
          ),
        );
      }
      return Container(
        padding: const EdgeInsets.symmetric(vertical: 14),
        alignment: Alignment.center,
        decoration: BoxDecoration(color: AppColors.emerald50, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.emerald100)),
        child: const Text('Exam Completed', style: TextStyle(color: AppColors.emerald700, fontWeight: FontWeight.bold)),
      );
    }
    if (!exam.departmentActive) {
      return Container(
        padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 12),
        alignment: Alignment.center,
        decoration: BoxDecoration(color: AppColors.rose50, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.rose200)),
        child: Text(exam.departmentMessage ?? 'Access Disabled by Admin',
            textAlign: TextAlign.center, style: const TextStyle(color: AppColors.rose700, fontWeight: FontWeight.bold, fontSize: 13)),
      );
    }
    if (exam.isAdminStarted) {
      return ElevatedButton.icon(
        onPressed: () => _handleEnterExam(exam.id),
        icon: const Icon(Icons.play_circle_fill, size: 18),
        label: Text(exam.attemptStatus == 'in_progress' ? 'Resume Exam' : 'Start Exam'),
      );
    }
    if (exam.status == 'completed') {
      return Container(
        padding: const EdgeInsets.symmetric(vertical: 14),
        alignment: Alignment.center,
        decoration: BoxDecoration(color: AppColors.slate50, borderRadius: BorderRadius.circular(12), border: Border.all(color: AppColors.slate100)),
        child: const Text('Exam Closed', style: TextStyle(color: AppColors.slate400, fontWeight: FontWeight.w600)),
      );
    }
    return OutlinedButton.icon(
      onPressed: () => _handleEnterExam(exam.id),
      icon: const Icon(Icons.access_time, size: 18),
      label: const Text('Enter Waiting Room'),
      style: OutlinedButton.styleFrom(
        foregroundColor: AppColors.indigo700,
        backgroundColor: AppColors.indigo50,
        side: const BorderSide(color: Colors.transparent),
        padding: const EdgeInsets.symmetric(vertical: 14),
      ),
    );
  }

  Widget _resultSheet() {
    final exam = Map<String, dynamic>.from(_detailedResult!['exam'] ?? {});
    return DraggableScrollableSheet(
      initialChildSize: 0.9,
      minChildSize: 0.5,
      maxChildSize: 0.95,
      builder: (context, controller) {
        return Container(
          decoration: const BoxDecoration(
            color: AppColors.slate50,
            borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
          ),
          child: Column(
            children: [
              Container(
                padding: const EdgeInsets.all(16),
                decoration: const BoxDecoration(
                  color: AppColors.white,
                  borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
                  border: Border(bottom: BorderSide(color: AppColors.slate200)),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(exam['title']?.toString() ?? '',
                              style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
                          Text(exam['subject']?.toString() ?? '',
                              style: const TextStyle(color: AppColors.slate500, fontSize: 13)),
                        ],
                      ),
                    ),
                    IconButton(icon: const Icon(Icons.close), onPressed: () => setState(() => _detailedResult = null)),
                  ],
                ),
              ),
              Expanded(
                child: SingleChildScrollView(
                  controller: controller,
                  child: ResultAnalysisView(
                    attempt: Map<String, dynamic>.from(_detailedResult!['attempt'] ?? {}),
                    exam: exam,
                    questions: (_detailedResult!['questions'] as List? ?? []),
                    responses: (_detailedResult!['responses'] as List? ?? []),
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _profileSheet() {
    return Container(
      padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewInsets.bottom),
      decoration: const BoxDecoration(color: AppColors.white, borderRadius: BorderRadius.vertical(top: Radius.circular(20))),
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('Complete Your Profile', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
            const SizedBox(height: 4),
            const Text('Please provide your details before taking an exam.', style: TextStyle(color: AppColors.slate500)),
            const SizedBox(height: 20),
            const Text('Full Name', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
            const SizedBox(height: 6),
            TextField(controller: _profileNameCtrl, decoration: const InputDecoration(hintText: 'Enter your full name')),
            const SizedBox(height: 16),
            const Text('Department', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
            const SizedBox(height: 6),
            DropdownButtonFormField<String>(
              initialValue: _profileDept,
              hint: const Text('Select Department'),
              items: _departments.map((d) => DropdownMenuItem(value: d, child: Text(d))).toList(),
              onChanged: (v) => setState(() => _profileDept = v),
            ),
            const SizedBox(height: 16),
            const Text('Division (Div)', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
            const SizedBox(height: 6),
            DropdownButtonFormField<String>(
              initialValue: _profileDiv,
              hint: const Text('Select Division'),
              items: _divisions.map((d) => DropdownMenuItem(value: d, child: Text(d))).toList(),
              onChanged: (v) => setState(() => _profileDiv = v),
            ),
            const SizedBox(height: 24),
            ElevatedButton(
              onPressed: _updatingProfile ? null : _handleUpdateProfile,
              child: _updatingProfile
                  ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                  : const Text('Save Profile'),
            ),
            const SizedBox(height: 12),
          ],
        ),
      ),
    );
  }
}
