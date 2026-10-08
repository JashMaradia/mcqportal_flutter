import 'package:flutter/material.dart';
import '../core/widgets/widgets.dart';
import '../services/api_client.dart';
import '../services/auth_service.dart';
import '../services/login_service.dart';
import '../theme/app_theme.dart';
import 'admin/admin_dashboard_page.dart';
import 'public_results_page.dart';
import 'student_dashboard_page.dart';

enum _LoginRole { student, admin }

/// Port of Login.tsx. The Admin/Student toggle only changes the field's
/// label and keyboard - the backend still decides the role, and routing
/// after login follows the role it returns.
class LoginPage extends StatefulWidget {
  const LoginPage({super.key});

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final _identifierCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _formKey = GlobalKey<FormState>();

  _LoginRole _role = _LoginRole.student;
  bool _remember = true;
  bool _obscure = true;
  bool _checking = true;
  bool _submitting = false;
  String? _error;
  String? _maintenanceMessage;

  @override
  void initState() {
    super.initState();
    _checkStatus();
  }

  Future<void> _checkStatus() async {
    try {
      // Short timeout: if the server is asleep/unreachable, show the form anyway.
      final data = await ApiClient.instance.get('/api/status', auth: false, timeout: const Duration(seconds: 8));
      if (data['maintenanceMode'] == true) {
        _maintenanceMessage = data['message']?.toString();
      }
    } catch (_) {
      // Same as the web client: show the form either way.
    }
    if (mounted) setState(() => _checking = false);
  }

  Future<void> _handleLogin() async {
    if (!_formKey.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await LoginService.instance.login(_identifierCtrl.text.trim(), _passwordCtrl.text, remember: _remember);
      final user = await AuthService.instance.getUser();
      if (!mounted) return;
      final isAdmin = user?.isAdmin ?? false;
      Navigator.of(
        context,
      ).pushReplacement(MaterialPageRoute(builder: (_) => isAdmin ? const AdminDashboardPage() : const StudentDashboardPage()));
    } on MaintenanceException catch (e) {
      if (mounted) setState(() => _maintenanceMessage = e.message);
    } catch (e) {
      if (mounted) setState(() => _error = e.toString().replaceFirst('ApiException: ', ''));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  void dispose() {
    _identifierCtrl.dispose();
    _passwordCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_checking) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (_maintenanceMessage != null) return _maintenanceView();

    final theme = Theme.of(context);
    final isAdmin = _role == _LoginRole.admin;

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(24, 32, 24, 24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Center(child: AppLogo()),
                    const SizedBox(height: 20),
                    Text('LJ University', textAlign: TextAlign.center, style: theme.textTheme.headlineSmall),
                    const SizedBox(height: 4),
                    Text(
                      'Exam Portal · Sign in to continue',
                      textAlign: TextAlign.center,
                      style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                    ),
                    const SizedBox(height: 28),
                    SegmentedButton<_LoginRole>(
                      segments: const [
                        ButtonSegment(value: _LoginRole.student, label: Text('Student'), icon: Icon(Icons.person_outline)),
                        ButtonSegment(
                          value: _LoginRole.admin,
                          label: Text('Admin'),
                          icon: Icon(Icons.admin_panel_settings_outlined),
                        ),
                      ],
                      selected: {_role},
                      onSelectionChanged: (s) => setState(() {
                        _role = s.first;
                        _error = null;
                      }),
                    ),
                    const SizedBox(height: 20),
                    TextFormField(
                      controller: _identifierCtrl,
                      keyboardType: isAdmin ? TextInputType.emailAddress : TextInputType.text,
                      textInputAction: TextInputAction.next,
                      autocorrect: false,
                      decoration: InputDecoration(
                        labelText: isAdmin ? 'Admin Email' : 'Enrollment Number',
                        prefixIcon: Icon(isAdmin ? Icons.alternate_email : Icons.badge_outlined),
                      ),
                      validator: (v) => (v == null || v.trim().isEmpty) ? 'Required' : null,
                    ),
                    const SizedBox(height: 14),
                    TextFormField(
                      controller: _passwordCtrl,
                      obscureText: _obscure,
                      textInputAction: TextInputAction.done,
                      onFieldSubmitted: (_) => _submitting ? null : _handleLogin(),
                      decoration: InputDecoration(
                        labelText: 'Password',
                        prefixIcon: const Icon(Icons.lock_outline),
                        suffixIcon: IconButton(
                          tooltip: _obscure ? 'Show password' : 'Hide password',
                          icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                          onPressed: () => setState(() => _obscure = !_obscure),
                        ),
                      ),
                      validator: (v) => (v == null || v.isEmpty) ? 'Required' : null,
                    ),
                    const SizedBox(height: 4),
                    CheckboxListTile(
                      value: _remember,
                      onChanged: (v) => setState(() => _remember = v ?? true),
                      contentPadding: EdgeInsets.zero,
                      controlAffinity: ListTileControlAffinity.leading,
                      dense: true,
                      title: const Text('Remember me'),
                    ),
                    if (_error != null) ...[
                      WarningBanner(message: _error!, icon: Icons.error_outline),
                      const SizedBox(height: 12),
                    ],
                    const SizedBox(height: 4),
                    FilledButton(
                      onPressed: _submitting ? null : _handleLogin,
                      child: _submitting
                          ? const SizedBox(
                              height: 20,
                              width: 20,
                              child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white),
                            )
                          : const Text('Login'),
                    ),
                    const SizedBox(height: 16),
                    TextButton(
                      onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const PublicResultsPage())),
                      child: const Text('Want to check your exam results?'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _maintenanceView() {
    final theme = Theme.of(context);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: AppCard(
                padding: const EdgeInsets.all(28),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.construction_rounded, color: AppColors.amber500, size: 52),
                    const SizedBox(height: 16),
                    Text('System Maintenance', style: theme.textTheme.titleLarge),
                    const SizedBox(height: 8),
                    Text(
                      _maintenanceMessage!,
                      textAlign: TextAlign.center,
                      style: TextStyle(color: theme.colorScheme.onSurfaceVariant),
                    ),
                    const SizedBox(height: 20),
                    OutlinedButton.icon(
                      onPressed: () => setState(() => _maintenanceMessage = null),
                      icon: const Icon(Icons.refresh),
                      label: const Text('Retry'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
