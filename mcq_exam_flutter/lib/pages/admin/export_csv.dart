import 'dart:io';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

/// Substitute for the web app's XLSX/PDF export (handleDownloadExcel /
/// handleDownloadPDF in AdminDashboard.tsx) - a CSV covers the same "get the
/// results out of the app" need without a binary spreadsheet/PDF generator.
Future<void> exportCsvAndShare({
  required String filename,
  required List<String> headers,
  required List<List<String>> rows,
}) async {
  String escape(String v) => v.contains(',') || v.contains('"') || v.contains('\n')
      ? '"${v.replaceAll('"', '""')}"'
      : v;

  final buffer = StringBuffer();
  buffer.writeln(headers.map(escape).join(','));
  for (final row in rows) {
    buffer.writeln(row.map(escape).join(','));
  }

  final dir = await getTemporaryDirectory();
  final file = File('${dir.path}/$filename');
  await file.writeAsString(buffer.toString());
  await SharePlus.instance.share(ShareParams(files: [XFile(file.path)], fileNameOverrides: [filename]));
}
