import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../theme.dart';

/// Draws the logo; the outer ring follows the animation value.
class MarkPainter extends CustomPainter {
  MarkPainter(this.animation, {this.tickColor = AppColors.tick})
    : super(repaint: animation);

  /// A finished, still logo.
  static const complete = AlwaysStoppedAnimation(0.8);

  final Animation<double> animation;
  final Color tickColor;

  static const _centre = Offset(32, 32);

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 64);

    final t = animation.value;
    final drawn = Curves.easeInOut.transform(min(t / 0.7, 1));
    final opacity = t < 0.9 ? 1.0 : (1 - t) / 0.1;

    Paint line(Color color, double width) => Paint()
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = width
      ..color = color;

    void spoke(double degrees, double from, double to, Paint paint) {
      final direction = Offset.fromDirection(degrees * pi / 180);
      canvas.drawLine(
        _centre + direction * from,
        _centre + direction * to,
        paint,
      );
    }

    final ring = Rect.fromCircle(center: _centre, radius: 27);
    const start = 135 * pi / 180;
    const sweep = 270 * pi / 180;
    canvas.drawArc(ring, start, sweep, false, line(AppColors.ringTrack, 5));
    if (drawn > 0) {
      final orange = AppColors.orange.withValues(alpha: opacity);
      canvas.drawArc(ring, start, sweep * drawn, false, line(orange, 5));
    }

    final tick = line(tickColor, 1.6);
    for (var i = 0; i < 11; i++) {
      spoke(135 + i * 27, 19.5, 22.5, tick);
    }
    final ray = line(AppColors.orange, 2.2);
    for (var i = 0; i < 8; i++) {
      spoke(i * 45, 11.5, 14.5, ray);
    }
    canvas.drawCircle(_centre, 7.5, Paint()..color = AppColors.orange);
  }

  @override
  bool shouldRepaint(MarkPainter old) =>
      old.animation != animation || old.tickColor != tickColor;
}
