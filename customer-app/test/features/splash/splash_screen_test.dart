import 'package:flutter_test/flutter_test.dart';
import 'package:solar_lanka/main.dart';

void main() {
  testWidgets('Splash shows the name and tagline', (tester) async {
    await tester.pumpWidget(const SolarLankaApp());
    await tester.pump(const Duration(seconds: 1));

    expect(find.text('Solar Lanka'), findsOneWidget);
    expect(find.text('Powering Sri Lankan homes'), findsOneWidget);
    expect(find.textContaining('All rights reserved.'), findsOneWidget);
  });
}
