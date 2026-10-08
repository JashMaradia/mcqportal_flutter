import 'package:flutter/material.dart';
import '../../constants/permissions.dart';
import '../../core/widgets/widgets.dart';
import '../../models/user.dart';
import '../../services/admin_service.dart';
import '../../services/auth_service.dart';
import '../../services/permissions_service.dart';
import '../login_page.dart';
import 'tabs/admins_tab.dart';
import 'tabs/blocked_tab.dart';
import 'tabs/departments_tab.dart';
import 'tabs/exams_tab.dart';
import 'tabs/live_tracking_tab.dart';
import 'tabs/maintenance_tab.dart';
import 'tabs/overview_tab.dart';
import 'tabs/results_tab.dart';
import 'tabs/roles_tab.dart';
import 'tabs/students_tab.dart';

/// Port of AdminDashboard.tsx: permission-gated sections behind a Drawer on
/// phones and a NavigationRail from 800 px up. This page owns the shared
/// data and passes it to the section widgets in tabs/.
class AdminDashboardPage extends StatefulWidget {
  const AdminDashboardPage({super.key});

  @override
  State<AdminDashboardPage> createState() => _AdminDashboardPageState();
}

class _AdminSection {
  final String id;
  final String label;
  final IconData icon;
  final IconData selectedIcon;
  final List<String> anyOf;
  const _AdminSection(this.id, this.label, this.icon, this.selectedIcon, this.anyOf);
}

class _AdminDashboardPageState extends State<AdminDashboardPage> {
  static const _allSections = [
    _AdminSection('overview', 'Overview', Icons.dashboard_outlined, Icons.dashboard_rounded,
        [Permissions.examView, Permissions.resultView, Permissions.studentView]),
    _AdminSection('exams', 'Exams', Icons.quiz_outlined, Icons.quiz_rounded, [Permissions.examView]),
    _AdminSection('results', 'Results', Icons.bar_chart_outlined, Icons.bar_chart_rounded, [Permissions.resultView]),
    _AdminSection('students', 'Students', Icons.school_outlined, Icons.school_rounded, [Permissions.studentView]),
    _AdminSection('admins', 'Admins', Icons.admin_panel_settings_outlined, Icons.admin_panel_settings, [Permissions.adminView]),
    _AdminSection('roles', 'Roles', Icons.key_outlined, Icons.key, [Permissions.roleView]),
    _AdminSection('departments', 'Departments', Icons.apartment_outlined, Icons.apartment, [Permissions.departmentView]),
    _AdminSection('live', 'Live Tracking', Icons.sensors_outlined, Icons.sensors, [Permissions.proctoringViewSession]),
    _AdminSection('blocked', 'Blocked', Icons.block_outlined, Icons.block, [Permissions.studentViewBlocked]),
    _AdminSection('maintenance', 'Maintenance', Icons.construction_outlined, Icons.construction, [Permissions.systemViewMaintenance]),
  ];

  final _admin = AdminService.instance;
  final _perms = PermissionsService.instance;

  String _active = 'overview';
  bool _loading = true;
  AppUser? _user;

  List<Map<String, dynamic>> exams = [];
  List<Map<String, dynamic>> students = [];
  List<Map<String, dynamic>> admins = [];
  List<Map<String, dynamic>> roles = [];
  List<Map<String, dynamic>> results = [];
  List<Map<String, dynamic>> departments = [];
  List<Map<String, dynamic>> blockedStudents = [];

  List<_AdminSection> get _available => _allSections.where((s) => s.anyOf.any(_perms.has)).toList();

  @override
  void initState() {
    super.initState();
    _perms.addListener(_onPermissionsChanged);
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    _user = await AuthService.instance.getUser();
    await _perms.load();
    _onPermissionsChanged();
    await fetchData();
  }

  void _onPermissionsChanged() {
    if (!mounted) return;
    final available = _available;
    setState(() {
      if (available.isNotEmpty && !available.any((s) => s.id == _active)) _active = available.first.id;
    });
  }

  Future<void> fetchData() async {
    if (mounted) setState(() => _loading = true);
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
    final available = _available;
    final current = available.where((s) => s.id == _active).firstOrNull;

    return LayoutBuilder(builder: (context, constraints) {
      final wide = constraints.maxWidth >= 800;
      final appBar = AppBar(
        title: Text(current?.label ?? 'Admin'),
        actions: [
          IconButton(tooltip: 'Refresh', icon: const Icon(Icons.refresh), onPressed: fetchData),
          if (wide) IconButton(tooltip: 'Sign out', icon: const Icon(Icons.logout), onPressed: _handleSignOut),
        ],
      );
      final body = SafeArea(top: false, child: _body(available));

      if (!wide) {
        return Scaffold(appBar: appBar, drawer: _drawer(available), body: body);
      }
      final selected = available.indexWhere((s) => s.id == _active);
      return Scaffold(
        appBar: appBar,
        body: Row(
          children: [
            if (available.isNotEmpty)
              LayoutBuilder(
                builder: (context, rail) => SingleChildScrollView(
                  child: ConstrainedBox(
                    constraints: BoxConstraints(minHeight: rail.maxHeight),
                    child: IntrinsicHeight(
                      child: NavigationRail(
                        selectedIndex: selected < 0 ? 0 : selected,
                        onDestinationSelected: (i) => setState(() => _active = available[i].id),
                        destinations: [
                          for (final s in available)
                            NavigationRailDestination(icon: Icon(s.icon), selectedIcon: Icon(s.selectedIcon), label: Text(s.label)),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            const VerticalDivider(width: 1),
            Expanded(child: body),
          ],
        ),
      );
    });
  }

  Widget _drawer(List<_AdminSection> available) {
    final theme = Theme.of(context);
    final selected = available.indexWhere((s) => s.id == _active);
    return NavigationDrawer(
      selectedIndex: selected < 0 ? null : selected,
      onDestinationSelected: (i) {
        Navigator.of(context).pop();
        setState(() => _active = available[i].id);
      },
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(24, 20, 16, 16),
          child: Row(
            children: [
              const AppLogo(size: 48, radius: 14),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Exam Portal Admin', style: theme.textTheme.titleMedium),
                    if ((_user?.email ?? '').isNotEmpty)
                      Text(_user!.email!, maxLines: 1, overflow: TextOverflow.ellipsis, style: theme.textTheme.bodySmall),
                  ],
                ),
              ),
            ],
          ),
        ),
        const Divider(indent: 24, endIndent: 24),
        const SizedBox(height: 8),
        for (final s in available)
          NavigationDrawerDestination(icon: Icon(s.icon), selectedIcon: Icon(s.selectedIcon), label: Text(s.label)),
        const Padding(padding: EdgeInsets.symmetric(horizontal: 24, vertical: 8), child: Divider()),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: ListTile(
            shape: const StadiumBorder(),
            leading: Icon(Icons.logout, color: theme.colorScheme.error),
            title: Text('Sign out', style: TextStyle(color: theme.colorScheme.error, fontWeight: FontWeight.w600)),
            onTap: () {
              Navigator.of(context).pop();
              _handleSignOut();
            },
          ),
        ),
      ],
    );
  }

  Widget _body(List<_AdminSection> available) {
    if (_loading || _perms.loading) return const SkeletonList();
    if (available.isEmpty) {
      return const Center(
        child: EmptyState(
          icon: Icons.lock_outline,
          title: 'No access permissions',
          hint: 'Your account cannot view any dashboard section. Ask a Super Administrator to assign a role.',
        ),
      );
    }
    switch (_active) {
      case 'overview':
        return OverviewTab(
          exams: exams,
          students: students,
          results: results,
          departments: departments,
          onRefresh: fetchData,
          onOpen: (id) {
            if (available.any((s) => s.id == id)) setState(() => _active = id);
          },
        );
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
