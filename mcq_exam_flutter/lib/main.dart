import 'package:flutter/material.dart';
import 'config/app_config.dart';
import 'services/auth_service.dart';
import 'theme/app_theme.dart';
import 'pages/login_page.dart';
import 'pages/student_dashboard_page.dart';
import 'pages/public_results_page.dart';
import 'pages/admin/admin_dashboard_page.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await AppConfig.load();
  runApp(const ExamPortalApp());
}

class ExamPortalApp extends StatelessWidget {
  const ExamPortalApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'LJ University Exam Portal',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.theme,
      home: const AuthGate(),
      routes: {
        '/results': (_) => const PublicResultsPage(),
      },
    );
  }
}

/// Mirrors App.tsx's initial redirect logic: send a logged-in user straight
/// to their dashboard (student or admin), otherwise show the login screen.
class AuthGate extends StatefulWidget {
  const AuthGate({super.key});

  @override
  State<AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<AuthGate> {
  bool _loading = true;
  Widget _target = const LoginPage();

  @override
  void initState() {
    super.initState();
    _resolve();
  }

  Future<void> _resolve() async {
    final user = await AuthService.instance.getUser();
    final loggedIn = await AuthService.instance.isLoggedIn();
    if (loggedIn && user != null) {
      _target = user.isAdmin ? const AdminDashboardPage() : const StudentDashboardPage();
    }
    if (mounted) setState(() => _loading = false);
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Scaffold(
        backgroundColor: AppColors.slate50,
        body: Center(child: CircularProgressIndicator(color: AppColors.indigo600)),
      );
    }
    return _target;
  }
}
