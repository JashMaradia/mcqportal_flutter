import 'dart:math' as math;
import 'package:flutter/material.dart';

/// Lightweight custom-drawn charts (no chart package). All of them tolerate
/// empty or all-zero data without dividing by zero.

class ChartPoint {
  final String label;
  final double value;
  const ChartPoint(this.label, this.value);
}

class ChartSegment {
  final String label;
  final double value;
  final Color color;
  const ChartSegment(this.label, this.value, this.color);
}

/// Single-value progress ring (0..1) with an optional centre widget.
class RingChart extends StatelessWidget {
  final double value;
  final double size;
  final double strokeWidth;
  final Color? color;
  final Color? trackColor;
  final Widget? center;

  const RingChart({
    super.key,
    required this.value,
    this.size = 120,
    this.strokeWidth = 12,
    this.color,
    this.trackColor,
    this.center,
  });

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final v = value.isNaN ? 0.0 : value.clamp(0.0, 1.0);
    return SizedBox(
      width: size,
      height: size,
      child: CustomPaint(
        painter: _ArcsPainter(
          segments: [_Arc(v, color ?? scheme.primary)],
          track: trackColor ?? scheme.surfaceContainerHighest,
          strokeWidth: strokeWidth,
        ),
        child: Center(child: center),
      ),
    );
  }
}

/// Donut-style pie with a legend underneath.
class PieChart extends StatelessWidget {
  final List<ChartSegment> segments;
  final double size;
  final double strokeWidth;
  final Widget? center;

  const PieChart({super.key, required this.segments, this.size = 140, this.strokeWidth = 22, this.center});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final total = segments.fold<double>(0, (sum, s) => sum + math.max(0, s.value));
    final arcs = total <= 0
        ? <_Arc>[]
        : segments.where((s) => s.value > 0).map((s) => _Arc(s.value / total, s.color)).toList();

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        SizedBox(
          width: size,
          height: size,
          child: CustomPaint(
            painter: _ArcsPainter(segments: arcs, track: scheme.surfaceContainerHighest, strokeWidth: strokeWidth),
            child: Center(child: center),
          ),
        ),
        const SizedBox(height: 12),
        Wrap(
          alignment: WrapAlignment.center,
          spacing: 14,
          runSpacing: 6,
          children: [
            for (final s in segments)
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(width: 10, height: 10, decoration: BoxDecoration(color: s.color, shape: BoxShape.circle)),
                  const SizedBox(width: 6),
                  Text('${s.label} (${s.value.round()})', style: Theme.of(context).textTheme.bodySmall),
                ],
              ),
          ],
        ),
      ],
    );
  }
}

class _Arc {
  final double fraction;
  final Color color;
  const _Arc(this.fraction, this.color);
}

class _ArcsPainter extends CustomPainter {
  final List<_Arc> segments;
  final Color track;
  final double strokeWidth;

  _ArcsPainter({required this.segments, required this.track, required this.strokeWidth});

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Rect.fromLTWH(
      strokeWidth / 2,
      strokeWidth / 2,
      size.width - strokeWidth,
      size.height - strokeWidth,
    );
    final base = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth
      ..color = track;
    canvas.drawArc(rect, 0, math.pi * 2, false, base);

    var start = -math.pi / 2;
    final round = segments.length == 1;
    for (final s in segments) {
      final sweep = math.pi * 2 * s.fraction;
      if (sweep <= 0) continue;
      final paint = Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = strokeWidth
        ..strokeCap = round && s.fraction < 1 ? StrokeCap.round : StrokeCap.butt
        ..color = s.color;
      canvas.drawArc(rect, start, sweep, false, paint);
      start += sweep;
    }
  }

  @override
  bool shouldRepaint(covariant _ArcsPainter old) =>
      old.track != track || old.strokeWidth != strokeWidth || old.segments.length != segments.length ||
      [for (var i = 0; i < segments.length; i++) old.segments[i].fraction != segments[i].fraction || old.segments[i].color != segments[i].color]
          .any((changed) => changed);
}

/// Vertical bars with the value above and the label below each bar.
class BarChart extends StatelessWidget {
  final List<ChartPoint> data;
  final double height;
  final Color? color;

  const BarChart({super.key, required this.data, this.height = 180, this.color});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final barColor = color ?? theme.colorScheme.primary;
    final maxValue = data.fold<double>(0, (m, p) => math.max(m, p.value));
    final scale = maxValue <= 0 ? 1.0 : maxValue;
    // Text blocks grow with the system font size so labels never get squeezed.
    final textScale = MediaQuery.textScalerOf(context).scale(1);
    final labelBlock = 36 * textScale;
    final valueBlock = 28 * textScale;

    return SizedBox(
      height: height + (labelBlock + valueBlock - 64),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final barArea = math.max(0.0, constraints.maxHeight - labelBlock - valueBlock);
          return Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              for (final p in data)
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.end,
                      children: [
                        Text(_fmt(p.value), style: theme.textTheme.labelSmall?.copyWith(fontWeight: FontWeight.w700)),
                        const SizedBox(height: 4),
                        Container(
                          height: math.max(4, barArea * (math.max(0, p.value) / scale)),
                          decoration: BoxDecoration(
                            color: barColor,
                            borderRadius: const BorderRadius.vertical(top: Radius.circular(8)),
                          ),
                        ),
                        SizedBox(
                          height: labelBlock,
                          child: Padding(
                            padding: const EdgeInsets.only(top: 6),
                            child: Text(
                              p.label,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              textAlign: TextAlign.center,
                              style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}

/// Line with dots and a soft fill underneath, labels along the bottom.
class LineChart extends StatelessWidget {
  final List<ChartPoint> data;
  final double height;
  final Color? color;

  const LineChart({super.key, required this.data, this.height = 180, this.color});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final lineColor = color ?? theme.colorScheme.primary;
    return SizedBox(
      height: height,
      child: Column(
        children: [
          Expanded(
            child: CustomPaint(
              size: Size.infinite,
              painter: _LinePainter(
                values: data.map((p) => math.max(0.0, p.value)).toList(),
                color: lineColor,
                grid: theme.colorScheme.outlineVariant,
              ),
            ),
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              for (final p in data)
                Expanded(
                  child: Text(
                    p.label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    textAlign: TextAlign.center,
                    style: theme.textTheme.labelSmall?.copyWith(color: theme.colorScheme.onSurfaceVariant),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _LinePainter extends CustomPainter {
  final List<double> values;
  final Color color;
  final Color grid;

  _LinePainter({required this.values, required this.color, required this.grid});

  @override
  void paint(Canvas canvas, Size size) {
    final gridPaint = Paint()
      ..color = grid
      ..strokeWidth = 1;
    for (var i = 0; i <= 3; i++) {
      final y = size.height * i / 3;
      canvas.drawLine(Offset(0, y), Offset(size.width, y), gridPaint);
    }
    if (values.isEmpty) return;

    final maxValue = values.reduce(math.max);
    final scale = maxValue <= 0 ? 1.0 : maxValue;
    const topPad = 10.0;
    final usable = math.max(0.0, size.height - topPad);
    // Points sit in the centre of equal-width slots so they line up with the labels below.
    final slot = size.width / values.length;
    final points = [
      for (var i = 0; i < values.length; i++)
        Offset(slot * i + slot / 2, topPad + usable * (1 - values[i] / scale)),
    ];

    if (points.length > 1) {
      final line = Path()..moveTo(points.first.dx, points.first.dy);
      for (final p in points.skip(1)) {
        line.lineTo(p.dx, p.dy);
      }
      final fill = Path.from(line)
        ..lineTo(points.last.dx, size.height)
        ..lineTo(points.first.dx, size.height)
        ..close();
      canvas.drawPath(
        fill,
        Paint()
          ..shader = LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [color.withValues(alpha: 0.25), color.withValues(alpha: 0.0)],
          ).createShader(Offset.zero & size),
      );
      canvas.drawPath(
        line,
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeWidth = 3
          ..strokeJoin = StrokeJoin.round
          ..strokeCap = StrokeCap.round,
      );
    }
    final dot = Paint()..color = color;
    final ring = Paint()..color = Colors.white;
    for (final p in points) {
      canvas.drawCircle(p, 5, dot);
      canvas.drawCircle(p, 2.5, ring);
    }
  }

  @override
  bool shouldRepaint(covariant _LinePainter old) =>
      old.color != color || old.grid != grid || old.values.length != values.length ||
      [for (var i = 0; i < values.length; i++) old.values[i] != values[i]].any((changed) => changed);
}

String _fmt(double v) => v == v.roundToDouble() ? v.toInt().toString() : v.toStringAsFixed(1);
