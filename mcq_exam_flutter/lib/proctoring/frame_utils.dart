import 'dart:io';
import 'dart:ui';

import 'package:camera/camera.dart';
import 'package:flutter/foundation.dart';
import 'package:google_mlkit_commons/google_mlkit_commons.dart';

/// Converts a CameraImage from the `camera` plugin into an InputImage for
/// ML Kit. The app locks the exam screen to portrait, so rotation reduces to
/// the camera sensor's fixed orientation (front camera, no device-rotation
/// compensation needed) - see the standard ML Kit + camera integration
/// pattern this mirrors.
InputImage? inputImageFromCameraImage(CameraImage image, CameraDescription camera) {
  try {
    final format = InputImageFormatValue.fromRawValue(image.format.raw);
    if (format == null) return null;
    if (Platform.isAndroid && format != InputImageFormat.nv21) return null;
    if (Platform.isIOS && format != InputImageFormat.bgra8888) return null;

    final rotation = InputImageRotationValue.fromRawValue(camera.sensorOrientation) ?? InputImageRotation.rotation0deg;

    final Uint8List bytes;
    if (Platform.isIOS) {
      bytes = image.planes.first.bytes;
    } else {
      final allBytes = WriteBuffer();
      for (final plane in image.planes) {
        allBytes.putUint8List(plane.bytes);
      }
      bytes = allBytes.done().buffer.asUint8List();
    }

    return InputImage.fromBytes(
      bytes: bytes,
      metadata: InputImageMetadata(
        size: Size(image.width.toDouble(), image.height.toDouble()),
        rotation: rotation,
        format: format,
        bytesPerRow: image.planes.first.bytesPerRow,
      ),
    );
  } catch (_) {
    return null;
  }
}

/// Approximates frameAnalysis.ts's obstruction heuristic (dark/flat frame ==
/// camera covered) directly from the Y (luma) plane instead of a 32x24
/// canvas downsample - the Y plane already *is* per-pixel luminance.
class LumaStats {
  final double mean;
  final double variance;
  final double lumRange;
  const LumaStats(this.mean, this.variance, this.lumRange);

  /// Same thresholds as the web app's analyzeFrame().
  bool get obstructed =>
      mean < 50 || (variance < 300 && lumRange < 80) || (mean < 100 && (variance) < 225 /* sqrt(variance) < 15 */);
}

LumaStats? analyzeLuma(CameraImage image) {
  try {
    final yPlane = image.planes.first.bytes;
    if (yPlane.isEmpty) return null;
    const step = 23; // subsample for performance; plenty for a mean/variance estimate
    double sum = 0;
    double sumSq = 0;
    int minLum = 255;
    int maxLum = 0;
    int n = 0;
    for (var i = 0; i < yPlane.length; i += step) {
      final lum = yPlane[i];
      sum += lum;
      sumSq += lum * lum;
      if (lum < minLum) minLum = lum;
      if (lum > maxLum) maxLum = lum;
      n++;
    }
    if (n == 0) return null;
    final mean = sum / n;
    final variance = (sumSq / n) - (mean * mean);
    return LumaStats(mean, variance, (maxLum - minLum).toDouble());
  } catch (_) {
    return null;
  }
}
