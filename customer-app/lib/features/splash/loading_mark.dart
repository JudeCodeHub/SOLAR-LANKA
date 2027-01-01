import 'package:material_ui/material_ui.dart';

import '../../core/widgets/mark_painter.dart';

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
        ..value = MarkPainter.complete.value;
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
        painter: MarkPainter(_controller),
      ),
    );
  }
}
