import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:Smarttingo/services/app_update_service.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  test('Semver normalization and comparison handle tags and build numbers', () {
    expect(AppUpdateService.normalizeVersion('v1.2.3+4'), '1.2.3');
    expect(AppUpdateService.normalizeVersion('0.0.1+1'), '0.0.1');
    expect(AppUpdateService.isNewerVersion('0.0.1+1', 'v0.0.2'), isTrue);
    expect(AppUpdateService.isNewerVersion('0.0.1', 'v0.0.1'), isFalse);
    expect(AppUpdateService.isNewerVersion('1.0.0', 'v1.0.1'), isTrue);
    expect(AppUpdateService.isNewerVersion('1.0.0+1', 'v1.2.0'), isTrue);
    expect(AppUpdateService.isNewerVersion('1.2.0', 'v1.2.0'), isFalse);
    expect(AppUpdateService.isNewerVersion('2.0.0', 'v1.9.9'), isFalse);
  });

  test('checkForUpdate parses GitHub release + APK asset and fails silently offline',
      () async {
    final okClient = MockClient((req) async {
      expect(
        req.url.toString(),
        AppUpdateService.latestReleaseEndpoint,
      );
      return http.Response(
        json.encode({
          'tag_name': 'v0.0.2',
          'body': 'Added offline sync improvements.',
          'html_url': 'https://github.com/manafkemo/Smarrtingo/releases/tag/v0.0.2',
          'assets': [
            {
              'name': 'Smarttingo-linux.AppImage',
              'browser_download_url': 'https://example.com/Smarttingo.AppImage',
            },
            {
              'name': 'Smarttingo-android.apk',
              'browser_download_url': 'https://example.com/Smarttingo-android.apk',
            },
          ],
        }),
        200,
      );
    });

    final svc = AppUpdateService(
      client: okClient,
      versionLoader: () async => '0.0.1+1',
    );
    final res = await svc.checkForUpdate(silent: true);
    expect(res.hasUpdate, isTrue);
    expect(res.currentVersion, '0.0.1');
    expect(res.latestRelease?.version, '0.0.2');
    expect(
      res.latestRelease?.apkDownloadUrl,
      'https://example.com/Smarttingo-android.apk',
    );

    // Offline simulation: client throws SocketException-like error
    final offlineClient = MockClient((_) async {
      throw Exception('Network unreachable');
    });
    final offlineSvc = AppUpdateService(
      client: offlineClient,
      versionLoader: () async => '1.0.0',
    );
    final silentOffline = await offlineSvc.checkForUpdate(silent: true);
    expect(silentOffline.hasUpdate, isFalse);
    expect(silentOffline.error, isNull);

    final manualOffline = await offlineSvc.checkForUpdate(silent: false);
    expect(manualOffline.hasUpdate, isFalse);
    expect(manualOffline.error, isNotNull);
  });

  test('Auto-update preference defaults true and persists updates', () async {
    final svc = AppUpdateService();
    expect(await svc.isAutoUpdateEnabled(), isTrue);
    await svc.setAutoUpdateEnabled(false);
    expect(await svc.isAutoUpdateEnabled(), isFalse);
  });

  test('downloadAndInstallApk streams bytes, reports progress, and opens installer hook',
      () async {
    final fakeApkBytes = Uint8List.fromList(List<int>.generate(64, (i) => i));
    final streamClient = MockClient.streaming((req, _) async {
      return http.StreamedResponse(
        Stream.fromIterable([
          fakeApkBytes.sublist(0, 32),
          fakeApkBytes.sublist(32, 64),
        ]),
        200,
        contentLength: fakeApkBytes.length,
      );
    });

    String? openedPath;
    final progressEvents = <double?>[];
    final svc = AppUpdateService(
      client: streamClient,
      tempDirLoader: () async => '/tmp',
      apkOpener: (p) async {
        openedPath = p;
      },
    );

    final savedPath = await svc.downloadAndInstallApk(
      const AppReleaseInfo(
        version: '1.2.0',
        tagName: 'v1.2.0',
        releaseNotes: 'Notes',
        htmlUrl: 'https://github.com/manafkemo/Smarrtingo/releases/tag/v1.2.0',
        apkDownloadUrl: 'https://example.com/Smarttingo-android.apk',
        apkName: 'Smarttingo-android.apk',
      ),
      onProgress: progressEvents.add,
    );

    expect(savedPath, '/tmp/Smarttingo-android.apk');
    expect(openedPath, '/tmp/Smarttingo-android.apk');
    expect(progressEvents, [0.5, 1.0]);
  });
}
