import 'package:flutter/material.dart';
import '../config/app_config.dart';
import '../services/login_service.dart';
import '../services/api_client.dart';
import '../services/auth_service.dart';
import '../theme/app_theme.dart';
import 'public_results_page.dart';
import 'student_dashboard_page.dart';
import 'admin/admin_dashboard_page.dart';
import 'server_settings_page.dart';

/// Direct port of Login.tsx (identifier/password form, maintenance-mode
/// screen). Keyboard easter-egg to dismiss maintenance mode is dropped since
/// it doesn't apply to a touch UI; a settings (gear) button is added instead
/// to point the app at your deployed backend.
class LoginPage extends StatefulWidget {
  const LoginPage({super.key});

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final _identifierCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _formKey = GlobalKey<FormState>();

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
    if (!AppConfig.isConfigured) {
      setState(() => _checking = false);
      return;
    }
    try {
      final data = await ApiClient.instance.get('/api/status', auth: false);
      if (data['maintenanceMode'] == true) {
        _maintenanceMessage = data['message']?.toString();
      }
    } catch (_) {
      // Ignore, same as the web client (checking = false either way).
    }
    if (mounted) setState(() => _checking = false);
  }

  Future<void> _handleLogin() async {
    if (!AppConfig.isConfigured) {
      _openServerSettings();
      return;
    }
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await LoginService.instance.login(_identifierCtrl.text.trim(), _passwordCtrl.text);
      final user = await AuthService.instance.getUser();
      if (!mounted) return;
      final isAdmin = user?.isAdmin ?? false;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => isAdmin ? const AdminDashboardPage() : const StudentDashboardPage()),
      );
    } on MaintenanceException catch (e) {
      setState(() => _maintenanceMessage = e.message);
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('ApiException: ', ''));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  void _openServerSettings() {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => const ServerSettingsPage())).then((_) {
      if (mounted) setState(() {});
    });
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
      return const Scaffold(
        backgroundColor: AppColors.slate50,
        body: Center(child: CircularProgressIndicator(color: AppColors.indigo600)),
      );
    }

    if (_maintenanceMessage != null) {
      return Scaffold(
        backgroundColor: AppColors.slate50,
        body: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Container(
                constraints: const BoxConstraints(maxWidth: 420),
                padding: const EdgeInsets.all(32),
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
                    const Text('System Maintenance',
                        style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: AppColors.slate900)),
                    const SizedBox(height: 8),
                    Text(_maintenanceMessage!, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.slate600)),
                    const SizedBox(height: 20),
                    TextButton(
                      onPressed: () => setState(() => _maintenanceMessage = null),
                      child: const Text('Retry'),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
    }

    return Scaffold(
      backgroundColor: AppColors.slate50,
      body: SafeArea(
        child: Stack(
          children: [
            Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(16),
                child: Container(
                  constraints: const BoxConstraints(maxWidth: 420),
                  decoration: BoxDecoration(
                    color: AppColors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: AppColors.slate200),
                  ),
                  padding: const EdgeInsets.all(28),
                  child: Form(
                    key: _formKey,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const SizedBox(height: 8),
                        const Text(
                          'LJ University Exam Portal',
                          textAlign: TextAlign.center,
                          style: TextStyle(fontSize: 22, fontWeight: FontWeight.w600, color: AppColors.slate900),
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'Sign in to continue to your account.',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: AppColors.slate500, fontSize: 13),
                        ),
                        const SizedBox(height: 28),
                        if (!AppConfig.isConfigured)
                          Container(
                            margin: const EdgeInsets.only(bottom: 16),
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: AppColors.amber100,
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: AppColors.amber200),
                            ),
                            child: Row(
                              children: [
                                const Icon(Icons.info_outline, color: AppColors.amber700, size: 18),
                                const SizedBox(width: 8),
                                const Expanded(
                                  child: Text(
                                    'Server not configured yet.',
                                    style: TextStyle(color: AppColors.amber800, fontSize: 12, fontWeight: FontWeight.w600),
                                  ),
                                ),
                                TextButton(onPressed: _openServerSettings, child: const Text('Set up')),
                              ],
                            ),
                          ),
                        const Text('Enrollment Number / Email',
                            style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.slate700)),
                        const SizedBox(height: 6),
                        TextFormField(
                          controller: _identifierCtrl,
                          decoration: const InputDecoration(hintText: 'Enrollment Number or Admin Email'),
                          validator: (v) => (v == null || v.trim().isEmpty) ? 'Required' : null,
                        ),
                        const SizedBox(height: 16),
                        const Text('Password',
                            style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.slate700)),
                        const SizedBox(height: 6),
                        TextFormField(
                          controller: _passwordCtrl,
                          obscureText: true,
                          decoration: const InputDecoration(hintText: '••••••••'),
                          validator: (v) => (v == null || v.isEmpty) ? 'Required' : null,
                        ),
                        if (_error != null) ...[
                          const SizedBox(height: 12),
                          Text(_error!, style: const TextStyle(color: AppColors.rose600, fontWeight: FontWeight.w600, fontSize: 13)),
                        ],
                        const SizedBox(height: 20),
                        ElevatedButton(
                          onPressed: _submitting ? null : _handleLogin,
                          child: _submitting
                              ? const SizedBox(
                                  height: 18,
                                  width: 18,
                                  child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                              : const Text('Sign In'),
                        ),
                        const SizedBox(height: 20),
                        Center(
                          child: TextButton(
                            onPressed: () => Navigator.of(context)
                                .push(MaterialPageRoute(builder: (_) => const PublicResultsPage())),
                            child: const Text('Want to check your exam results?'),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
            Positioned(
              top: 4,
              right: 4,
              child: IconButton(
                icon: const Icon(Icons.settings_outlined, color: AppColors.slate400),
                onPressed: _openServerSettings,
                tooltip: 'Server settings',
              ),
            ),
          ],
        ),
      ),
    );
  }
}
