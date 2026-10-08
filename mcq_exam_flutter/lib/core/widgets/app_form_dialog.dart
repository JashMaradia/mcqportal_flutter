import 'package:flutter/material.dart';
import 'warning_banner.dart';

/// Dialog shell for admin forms: validates [formKey], runs [onSubmit] with a
/// spinner on the primary button, pops `true` on success and shows the
/// server's error inline on failure (the dialog stays open).
class AppFormDialog extends StatefulWidget {
  final String title;
  final IconData? icon;
  final GlobalKey<FormState> formKey;
  final List<Widget> children;
  final String submitLabel;
  final Future<void> Function() onSubmit;
  final Color? submitColor;

  const AppFormDialog({
    super.key,
    required this.title,
    required this.formKey,
    required this.children,
    required this.onSubmit,
    this.icon,
    this.submitLabel = 'Save',
    this.submitColor,
  });

  @override
  State<AppFormDialog> createState() => _AppFormDialogState();
}

class _AppFormDialogState extends State<AppFormDialog> {
  bool _saving = false;
  String? _error;

  Future<void> _submit() async {
    if (!widget.formKey.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.onSubmit();
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _saving = false;
          _error = e.toString().replaceFirst('ApiException: ', '').replaceFirst('Exception: ', '');
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_saving,
      child: Dialog(
        insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 480),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 22, 12, 8),
                child: Row(
                  children: [
                    if (widget.icon != null) ...[
                      Icon(widget.icon, color: Theme.of(context).colorScheme.primary),
                      const SizedBox(width: 10),
                    ],
                    Expanded(child: Text(widget.title, style: Theme.of(context).textTheme.titleLarge)),
                    IconButton(
                      tooltip: 'Close',
                      icon: const Icon(Icons.close),
                      onPressed: _saving ? null : () => Navigator.of(context).pop(false),
                    ),
                  ],
                ),
              ),
              Flexible(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(24, 8, 24, 8),
                  child: Form(
                    key: widget.formKey,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        ...widget.children,
                        if (_error != null) ...[
                          const SizedBox(height: 12),
                          WarningBanner(message: _error!, icon: Icons.error_outline),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 12, 24, 20),
                child: FilledButton(
                  style: widget.submitColor != null ? FilledButton.styleFrom(backgroundColor: widget.submitColor) : null,
                  onPressed: _saving ? null : _submit,
                  child: _saving
                      ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white))
                      : Text(widget.submitLabel),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Destructive confirmation used for cascading deletes (exams, bulk deletes).
Future<bool> confirmDestructive(BuildContext context, {required String title, required String message, String confirmLabel = 'Delete'}) async {
  final result = await showDialog<bool>(
    context: context,
    builder: (dialogContext) {
      final scheme = Theme.of(dialogContext).colorScheme;
      return AlertDialog(
        icon: Icon(Icons.delete_forever_outlined, color: scheme.error, size: 36),
        title: Text(title),
        content: Text(message, textAlign: TextAlign.center),
        actions: [
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: const Text('Cancel')),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: scheme.error),
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: Text(confirmLabel),
          ),
        ],
      );
    },
  );
  return result == true;
}
