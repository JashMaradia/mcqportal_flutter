import 'package:flutter_test/flutter_test.dart';

import 'package:mcq_exam_flutter/main.dart';

void main() {
  testWidgets('App builds without throwing', (WidgetTester tester) async {
    await tester.pumpWidget(const ExamPortalApp());
    await tester.pump();
    expect(tester.takeException(), isNull);
  });
}
