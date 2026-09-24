import 'package:flutter/material.dart';
import '../../constants/permissions.dart';
import '../../services/admin_service.dart';
import '../../services/auth_service.dart';
import '../../services/permissions_service.dart';
import '../../theme/app_theme.dart';
import '../login_page.dart';
import 'tabs/admins_tab.dart';
import 'tabs/blocked_tab.dart';
import 'tabs/departments_tab.dart';
import 'tabs/exams_tab.dart';
import 'tabs/live_tracking_tab.dart';
import 'tabs/maintenance_tab.dart';
import 'tabs/results_tab.dart';
import 'tabs/roles_tab.dart';
import 'tabs/students_tab.dart';

/// Direct port of AdminDashboard.tsx: a permission-gated tab shell. Each tab
/// is its own widget (tabs/*.dart); this page owns the shared data (exams,
/// students, admins, roles, results, departments, blocked students) and the
/// handlers that mutate it, passed down to the tabs - same shape as the
/// original's single-component state, just split across files for size.
class AdminDashboardPage extends StatefulWidget {
  const AdminDashboardPage({super.key});

  @override
  State<AdminDashboardPage> createState() => _AdminDashboardPageState();
}

class _AdminTab {
  final String id;
  final String label;
  final String permission;
  const _AdminTab(this.id, this.label, this.permission);
}

class _AdminDashboardPageState extends State<AdminDashboardPage> {
  static const _allTabs = [
    _AdminTab('exams', 'Exams', Permissions.examView),
    _AdminTab('results', 'Results', Permissions.resultView),
    _AdminTab('students', 'Students', Permissions.studentView),
    _AdminTab('admins', 'Admins', Permissions.adminView),
    _AdminTab('roles', 'Roles', Permissions.roleView),
    _AdminTab('departments', 'Departments', Permissions.departmentView),
    _AdminTab('live', 'Live Tracking', Permissions.proctoringViewSession),
    _AdminTab('blocked', 'Blocked', Permissions.studentViewBlocked),
    _AdminTab('maintenance', 'Maintenance', Permissions.systemViewMaintenance),
  ];

  final _admin = AdminService.instance;
  final _perms = PermissionsService.instance;

  String _activeTab = 'exams';
  bool _loading = true;

  List<Map<String, dynamic>> exams = [];
  List<Map<String, dynamic>> students = [];
  List<Map<String, dynamic>> admins = [];
  List<Map<String, dynamic>> roles = [];
  List<Map<String, dynamic>> results = [];
  List<Map<String, dynamic>> departments = [];
  List<Map<String, dynamic>> blockedStudents = [];

  List<_AdminTab> get _availableTabs => _allTabs.where((t) => _perms.has(t.permission)).toList();

  @override
  void initState() {
    super.initState();
    _perms.addListener(_onPermissionsChanged);
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    await _perms.load();
    await fetchData();
  }

  void _onPermissionsChanged() {
    if (!mounted) return;
    final available = _availableTabs;
    if (available.isNotEmpty && !available.any((t) => t.id == _activeTab)) {
      setState(() => _activeTab = available.first.id);
    } else {
      setState(() {});
    }
  }

  Future<void> fetchData() async {
    setState(() => _loading = true);
    await Future.wait([
      fetchExams(),
      if (_perms.has(Permissions.studentView)) fetchStudents(),
      if (_perms.has(Permissions.adminView) || _perms.has(Permissions.roleView)) fetchAdmins(),
      if (_perms.has(Permissions.resultView)) fetchResults(),
      if (_perms.has(Permissions.studentViewBlocked)) fetchBlockedStudents(),
      if (_perms.has(Permissions.departmentView)) fetchDepartments(),
    ]);
    if (mounted) setState(() => _loading = false);
  }

  Future<void> fetchExams() async {
    try {
      exams = await _admin.fetchExams();
      if (mounted) setState(() {});
    } catch (_) {}
  }

  Future<void> fetchStudents() async {
    try {
      students = await _admin.fetchStudents();
      if (mounted) setState(() {});
    } catch (_) {}
  }

  Future<void> fetchAdmins() async {
    try {
      roles = await _admin.fetchRoles();
      admins = await _admin.fetchAdmins();
      if (mounted) setState(() {});
    } catch (_) {}
  }

  Future<void> fetchResults() async {
    try {
      results = await _admin.fetchResults();
      if (mounted) setState(() {});
    } catch (_) {}
  }

  Future<void> fetchBlockedStudents() async {
    try {
      blockedStudents = await _admin.fetchBlockedStudents();
      if (mounted) setState(() {});
    } catch (_) {}
  }

  Future<void> fetchDepartments() async {
    try {
      departments = await _admin.fetchDepartments();
      if (mounted) setState(() {});
    } catch (_) {}
  }

  Future<void> _handleSignOut() async {
    await AuthService.instance.clear();
    _perms.clear();
    if (!mounted) return;
    Navigator.of(context).pushAndRemoveUntil(MaterialPageRoute(builder: (_) => const LoginPage()), (r) => false);
  }

  @override
  void dispose() {
    _perms.removeListener(_onPermissionsChanged);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final available = _availableTabs;
    return Scaffold(
      backgroundColor: AppColors.slate50,
      appBar: AppBar(
        title: const Text('Exam Portal - Admin'),
        actions: [
          IconButton(icon: const Icon(Icons.refresh), onPressed: fetchData),
          IconButton(icon: const Icon(Icons.logout), onPressed: _handleSignOut),
        ],
      ),
      body: SafeArea(
        child: (_loading || _perms.loading)
            ? const Center(child: CircularProgressIndicator(color: AppColors.indigo600))
            : available.isEmpty
                ? _noAccess()
                : Column(
                    children: [
                      _tabBar(available),
                      Expanded(child: _activeTabBody()),
                    ],
                  ),
      ),
    );
  }

  Widget _noAccess() {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.error_outline, color: AppColors.amber500, size: 48),
            const SizedBox(height: 12),
            const Text('No Access Permissions', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
            const SizedBox(height: 6),
            const Text(
              'Your administrative account does not have permission to view any dashboard sections. '
              'Please contact a Super Administrator to assign the necessary roles and permissions.',
              textAlign: TextAlign.center,
              style: TextStyle(color: AppColors.slate500),
            ),
          ],
        ),
      ),
    );
  }

  Widget _tabBar(List<_AdminTab> available) {
    return Container(
      color: AppColors.white,
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          children: available.map((tab) {
            final selected = tab.id == _activeTab;
            return Padding(
              padding: const EdgeInsets.symmetric(horizontal: 4),
              child: ChoiceChip(
                label: Text(tab.label),
                selected: selected,
                onSelected: (_) => setState(() => _activeTab = tab.id),
                selectedColor: AppColors.indigo600,
                labelStyle: TextStyle(
                  color: selected ? Colors.white : AppColors.slate600,
                  fontWeight: FontWeight.w600,
                ),
                backgroundColor: AppColors.slate100,
              ),
            );
          }).toList(),
        ),
      ),
    );
  }

  Widget _activeTabBody() {
    switch (_activeTab) {
      case 'exams':
        return ExamsTab(exams: exams, students: students, onChanged: fetchExams);
      case 'results':
        return ResultsTab(results: results, exams: exams, students: students, onChanged: fetchResults);
      case 'students':
        return StudentsTab(students: students, onChanged: fetchStudents);
      case 'admins':
        return AdminsTab(admins: admins, roles: roles, onChanged: fetchAdmins);
      case 'roles':
        return RolesTab(roles: roles, onChanged: fetchAdmins);
      case 'departments':
        return DepartmentsTab(departments: departments, students: students, onChanged: fetchDepartments);
      case 'live':
        return LiveTrackingTab(exams: exams);
      case 'blocked':
        return BlockedTab(blockedStudents: blockedStudents, onChanged: fetchBlockedStudents);
      case 'maintenance':
        return const MaintenanceTab();
      default:
        return const SizedBox.shrink();
    }
  }
}
