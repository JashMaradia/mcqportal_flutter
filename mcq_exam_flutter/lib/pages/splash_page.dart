import 'package:flutter/material.dart';
import '../core/widgets/widgets.dart';
import '../services/auth_service.dart';
import 'admin/admin_dashboard_page.dart';
import 'login_page.dart';
import 'student_dashboard_page.dart';

/// Logo fades and scales in for ~2.5 s while the saved session is checked,
/// then routes to login or the right dashboard (App.tsx's redirect logic).
class SplashPage extends StatefulWidget {
  const SplashPage({super.key});

  @override
  State<SplashPage> createState() => _SplashPageState();
}

class _SplashPageState extends State<SplashPage> with SingleTickerProviderStateMixin {
  late final AnimationController _controller =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 1200))..forward();
  late final Animation<double> _fade = CurvedAnimation(parent: _controller, curve: Curves.easeOut);
  late final Animation<double> _scale =
      Tween<double>(begin: 0.8, end: 1).animate(CurvedAnimation(parent: _controller, curve: Curves.easeOutBack));

  @override
  void initState() {
    super.initState();
    _route();
  }

  Future<void> _route() async {
    final results = await Future.wait([
      _resolveTarget(),
      Future<void>.delayed(const Duration(milliseconds: 2500)),
    ]);
    if (!mounted) return;
    final target = results.first as Widget;
    Navigator.of(context).pushReplacement(PageRouteBuilder(
      pageBuilder: (_, _, _) => target,
      transitionsBuilder: (_, animation, _, child) => FadeTransition(opacity: animation, child: child),
      transitionDuration: const Duration(milliseconds: 400),
    ));
  }

  Future<Widget> _resolveTarget() async {
    try {
      final user = await AuthService.instance.getUser();
      final loggedIn = await AuthService.instance.isLoggedIn();
      if (loggedIn && user != null) {
        return user.isAdmin ? const AdminDashboardPage() : const StudentDashboardPage();
      }
    } catch (_) {
      // Corrupt prefs etc. -> just ask the user to sign in again.
    }
    return const LoginPage();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      body: Center(
        child: FadeTransition(
          opacity: _fade,
          child: ScaleTransition(
            scale: _scale,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const AppLogo(size: 96, radius: 26),
                const SizedBox(height: 24),
                Text('LJ University', style: theme.textTheme.headlineSmall),
                const SizedBox(height: 6),
                Text(
                  'Online exams, made simple',
                  style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
