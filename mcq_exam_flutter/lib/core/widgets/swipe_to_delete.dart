import 'package:flutter/material.dart';
import '../../theme/app_theme.dart';

/// Hides an item immediately, shows an Undo snackbar for 4 s, and only runs
/// [onCommit] (the real server delete) if Undo wasn't tapped. This avoids
/// needing any "restore" endpoint on the backend.
///
/// [onHide]/[onRestore] must guard their own `setState` with `mounted`:
/// the snackbar outlives the page if the user navigates away.
Future<void> deleteWithUndo({
  required ScaffoldMessengerState messenger,
  required String message,
  required VoidCallback onHide,
  required VoidCallback onRestore,
  required Future<void> Function() onCommit,
}) async {
  onHide();
  // Closing the previous Undo snackbar early commits that earlier delete.
  messenger.hideCurrentSnackBar();
  final reason = await messenger
      .showSnackBar(SnackBar(
        content: Text(message),
        // Snackbars with an action never auto-dismiss unless told to.
        persist: false,
        duration: const Duration(seconds: 4),
        action: SnackBarAction(label: 'Undo', onPressed: () {}),
      ))
      .closed;
  if (reason == SnackBarClosedReason.action) {
    onRestore();
    return;
  }
  try {
    await onCommit();
  } catch (_) {
    onRestore();
    messenger.showSnackBar(const SnackBar(content: Text('Action failed. Please try again.')));
  }
}

/// Swipe-left row wrapper wired to [deleteWithUndo]. When [enabled] is false
/// (no permission) the child renders as-is with no swipe.
class SwipeToDelete extends StatelessWidget {
  final Object itemId;
  final bool enabled;
  final String undoMessage;
  final String actionLabel;
  final VoidCallback onHide;
  final VoidCallback onRestore;
  final Future<void> Function() onCommit;
  final Widget child;

  const SwipeToDelete({
    super.key,
    required this.itemId,
    required this.enabled,
    required this.undoMessage,
    required this.onHide,
    required this.onRestore,
    required this.onCommit,
    required this.child,
    this.actionLabel = 'Delete',
  });

  @override
  Widget build(BuildContext context) {
    if (!enabled) return child;
    final scheme = Theme.of(context).colorScheme;
    return Dismissible(
      key: ValueKey(itemId),
      direction: DismissDirection.endToStart,
      background: Container(
        alignment: Alignment.centerRight,
        padding: const EdgeInsets.symmetric(horizontal: 24),
        decoration: BoxDecoration(color: scheme.error, borderRadius: BorderRadius.circular(AppRadius.card)),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(actionLabel, style: TextStyle(color: scheme.onError, fontWeight: FontWeight.w700)),
            const SizedBox(width: 8),
            Icon(Icons.delete_outline, color: scheme.onError),
          ],
        ),
      ),
      onDismissed: (_) => deleteWithUndo(
        messenger: ScaffoldMessenger.of(context),
        message: undoMessage,
        onHide: onHide,
        onRestore: onRestore,
        onCommit: onCommit,
      ),
      child: child,
    );
  }
}
