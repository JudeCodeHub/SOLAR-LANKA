import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../../core/theme.dart';

/// The logo, with its outer ring drawing itself while the app loads.
class LoadingMark extends StatefulWidget {
  const LoadingMark({super.key, this.size = 104});

  final double size;

  @override
  State<LoadingMark> createState() => _LoadingMarkState();
}

class _LoadingMarkState extends State<LoadingMark>
    with SingleTickerProviderStateMixin {
  late final _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 2000),
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // A still, complete ring when the phone has animations turned off.
    if (MediaQuery.disableAnimationsOf(context)) {
      _controller
        ..stop()
        ..value = 0.8;
    } else if (!_controller.isAnimating) {
      _controller.repeat();
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: 'Loading',
      child: CustomPaint(
        size: Size.square(widget.size),
        painter: _MarkPainter(_controller),
      ),
    );
  }
}

class _MarkPainter extends CustomPainter {
  _MarkPainter(this.animation) : super(repaint: animation);

  final Animation<double> animation;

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

    final tick = line(AppColors.tick, 1.6);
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
  bool shouldRepaint(_MarkPainter old) => old.animation != animation;
}
