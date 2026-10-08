import 'package:flutter/material.dart';
import '../../theme/app_theme.dart';

/// Loading placeholder: grey rounded boxes (height 76, radius 18) pulsing
/// between 30% and 80% opacity.
class SkeletonList extends StatefulWidget {
  final int count;
  final double itemHeight;
  final EdgeInsetsGeometry padding;

  const SkeletonList({super.key, this.count = 6, this.itemHeight = 76, this.padding = const EdgeInsets.all(16)});

  @override
  State<SkeletonList> createState() => _SkeletonListState();
}

class _SkeletonListState extends State<SkeletonList> with SingleTickerProviderStateMixin {
  late final AnimationController _controller =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 900))..repeat(reverse: true);
  late final Animation<double> _opacity = Tween<double>(begin: 0.3, end: 0.8).animate(_controller);

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final color = Theme.of(context).colorScheme.surfaceContainerHighest;
    // shrinkWrap so it also works nested inside another scrollable.
    return ListView.separated(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      padding: widget.padding,
      itemCount: widget.count,
      separatorBuilder: (_, _) => const SizedBox(height: 12),
      itemBuilder: (_, _) => FadeTransition(
        opacity: _opacity,
        child: Container(
          height: widget.itemHeight,
          decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(AppRadius.card)),
        ),
      ),
    );
  }
}
