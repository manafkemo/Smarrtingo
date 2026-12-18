import 'dart:async';
import 'dart:convert';

import 'package:cross_file/cross_file.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:open_filex/open_filex.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

class AppReleaseInfo {
  final String version;
  final String tagName;
  final String releaseNotes;
  final String htmlUrl;
  final String? apkDownloadUrl;
  final String? apkName;

  const AppReleaseInfo({
    required this.version,
    required this.tagName,
    required this.releaseNotes,
    required this.htmlUrl,
    this.apkDownloadUrl,
    this.apkName,
  });

  factory AppReleaseInfo.fromGitHubJson(Map<String, dynamic> json) {
    final rawTag = (json['tag_name'] as String? ?? '').trim();
    final cleanVer = AppUpdateService.normalizeVersion(rawTag);
    final assets = (json['assets'] as List<dynamic>? ?? []);
    String? apkUrl;
    String? apkName;
    for (final rawAsset in assets) {
      if (rawAsset is Map) {
        final name = (rawAsset['name'] as String? ?? '').trim();
        final url = (rawAsset['browser_download_url'] as String? ?? '').trim();
        if (name.toLowerCase().endsWith('.apk') && url.isNotEmpty) {
          apkUrl = url;
          apkName = name;
          break;
        }
      }
    }

    return AppReleaseInfo(
      version: cleanVer,
      tagName: rawTag.isEmpty ? 'v$cleanVer' : rawTag,
      releaseNotes: (json['body'] as String? ?? '').trim(),
      htmlUrl: (json['html_url'] as String? ??
              'https://github.com/manafkemo/Smarrtingo/releases/latest')
          .trim(),
      apkDownloadUrl: apkUrl,
      apkName: apkName,
    );
  }
}

class UpdateCheckResult {
  final String currentVersion;
  final AppReleaseInfo? latestRelease;
  final bool hasUpdate;
  final String? error;

  const UpdateCheckResult({
    required this.currentVersion,
    required this.latestRelease,
    required this.hasUpdate,
    this.error,
  });
}

class AppUpdateService {
  static const String latestReleaseEndpoint =
      'https://api.github.com/repos/manafkemo/Smarrtingo/releases/latest';
  static const String _kAutoUpdateKey = 'smarttingo_auto_update_enabled';

  final http.Client _client;
  final Future<String> Function()? _versionLoader;
  final Future<String> Function()? _tempDirLoader;
  final Future<void> Function(String filePath)? _apkOpener;

  AppUpdateService({
    http.Client? client,
    Future<String> Function()? versionLoader,
    Future<String> Function()? tempDirLoader,
    Future<void> Function(String filePath)? apkOpener,
  })  : _client = client ?? http.Client(),
        _versionLoader = versionLoader,
        _tempDirLoader = tempDirLoader,
        _apkOpener = apkOpener;

  static String normalizeVersion(String raw) {
    var s = raw.trim();
    if (s.startsWith('v') || s.startsWith('V')) {
      s = s.substring(1);
    }
    final plusIdx = s.indexOf('+');
    if (plusIdx != -1) s = s.substring(0, plusIdx);
    final dashIdx = s.indexOf('-');
    if (dashIdx != -1) s = s.substring(0, dashIdx);
    return s.trim();
  }

  static bool isNewerVersion(String current, String candidate) {
    final curParts = normalizeVersion(current)
        .split('.')
        .map((e) => int.tryParse(e) ?? 0)
        .toList();
    final candParts = normalizeVersion(candidate)
        .split('.')
        .map((e) => int.tryParse(e) ?? 0)
        .toList();
    final maxLen =
        curParts.length > candParts.length ? curParts.length : candParts.length;
    for (var i = 0; i < maxLen; i++) {
      final a = i < curParts.length ? curParts[i] : 0;
      final b = i < candParts.length ? candParts[i] : 0;
      if (b > a) return true;
      if (b < a) return false;
    }
    return false;
  }

  Future<String> getInstalledVersion() async {
    if (_versionLoader != null) {
      return normalizeVersion(await _versionLoader!());
    }
    try {
      final info = await PackageInfo.fromPlatform();
      return normalizeVersion(info.version);
    } catch (_) {
      return '0.0.1';
    }
  }

  Future<bool> isAutoUpdateEnabled() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getBool(_kAutoUpdateKey) ?? true;
  }

  Future<void> setAutoUpdateEnabled(bool enabled) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_kAutoUpdateKey, enabled);
  }

  Future<UpdateCheckResult> checkForUpdate({bool silent = true}) async {
    final current = await getInstalledVersion();
    try {
      final resp = await _client
          .get(
            Uri.parse(latestReleaseEndpoint),
            headers: const {'Accept': 'application/vnd.github+json'},
          )
          .timeout(const Duration(seconds: 8));
      if (resp.statusCode < 200 || resp.statusCode >= 300) {
        return UpdateCheckResult(
          currentVersion: current,
          latestRelease: null,
          hasUpdate: false,
          error: silent ? null : 'Update check failed (${resp.statusCode})',
        );
      }

      final parsed = json.decode(resp.body) as Map<String, dynamic>;
      final release = AppReleaseInfo.fromGitHubJson(parsed);
      final hasUpdate =
          release.version.isNotEmpty && isNewerVersion(current, release.version);

      return UpdateCheckResult(
        currentVersion: current,
        latestRelease: release,
        hasUpdate: hasUpdate,
      );
    } catch (e) {
      return UpdateCheckResult(
        currentVersion: current,
        latestRelease: null,
        hasUpdate: false,
        error: silent ? null : 'Offline or unable to reach GitHub Releases.',
      );
    }
  }

  bool get canInstallApkDirectly =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android;

  Future<String> downloadAndInstallApk(
    AppReleaseInfo release, {
    void Function(double? progress)? onProgress,
  }) async {
    final url = release.apkDownloadUrl;
    if (url == null || url.isEmpty) {
      throw Exception('No Android APK asset found in release ${release.tagName}.');
    }

    final req = http.Request('GET', Uri.parse(url));
    final streamed = await _client.send(req).timeout(const Duration(minutes: 2));
    if (streamed.statusCode < 200 || streamed.statusCode >= 300) {
      throw Exception('Failed downloading APK (${streamed.statusCode}).');
    }

    final total = streamed.contentLength ?? 0;
    final bytes = <int>[];
    var received = 0;
    await for (final chunk in streamed.stream) {
      bytes.addAll(chunk);
      received += chunk.length;
      if (total > 0) {
        onProgress?.call((received / total).clamp(0.0, 1.0));
      } else {
        onProgress?.call(null);
      }
    }

    final dirPath = _tempDirLoader != null
        ? await _tempDirLoader!()
        : (await getTemporaryDirectory()).path;
    final safeName = (release.apkName ?? 'Smarttingo-${release.version}.apk')
        .replaceAll(RegExp(r'[^a-zA-Z0-9._-]'), '_');
    final targetPath = '$dirPath/$safeName';
    await XFile.fromData(
      Uint8List.fromList(bytes),
      name: safeName,
      mimeType: 'application/vnd.android.package-archive',
    ).saveTo(targetPath);

    if (_apkOpener != null) {
      await _apkOpener!(targetPath);
    } else if (canInstallApkDirectly) {
      final result = await OpenFilex.open(
        targetPath,
        type: 'application/vnd.android.package-archive',
      );
      if (result.type != ResultType.done) {
        throw Exception(result.message);
      }
    }
    return targetPath;
  }

  /// Presents an update dialog on Android/Mobile when a newer release exists.
  static Future<void> showUpdateDialog(
    BuildContext context, {
    required AppUpdateService service,
    required UpdateCheckResult check,
  }) async {
    final release = check.latestRelease;
    if (release == null || !check.hasUpdate) return;

    await showDialog<void>(
      context: context,
      barrierDismissible: true,
      builder: (ctx) => _UpdatePromptDialog(
        service: service,
        currentVersion: check.currentVersion,
        release: release,
      ),
    );
  }
}

class _UpdatePromptDialog extends StatefulWidget {
  final AppUpdateService service;
  final String currentVersion;
  final AppReleaseInfo release;

  const _UpdatePromptDialog({
    required this.service,
    required this.currentVersion,
    required this.release,
  });

  @override
  State<_UpdatePromptDialog> createState() => _UpdatePromptDialogState();
}

class _UpdatePromptDialogState extends State<_UpdatePromptDialog> {
  bool _downloading = false;
  double? _progress;
  String? _error;

  Future<void> _startInstall() async {
    if (!widget.service.canInstallApkDirectly) {
      Navigator.of(context).pop();
      return;
    }
    setState(() {
      _downloading = true;
      _progress = 0;
      _error = null;
    });
    try {
      await widget.service.downloadAndInstallApk(
        widget.release,
        onProgress: (p) {
          if (mounted) setState(() => _progress = p);
        },
      );
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) {
        setState(() {
          _downloading = false;
          _error = e.toString().replaceFirst('Exception: ', '');
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final notes = widget.release.releaseNotes.isNotEmpty
        ? widget.release.releaseNotes
        : 'Performance improvements, bug fixes, and cross-platform sync updates.';

    return AlertDialog(
      title: Text('Update Available (v${widget.release.version})'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Installed: v${widget.currentVersion} → Latest: v${widget.release.version}',
            style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 10),
          ConstrainedBox(
            constraints: const BoxConstraints(maxHeight: 160),
            child: SingleChildScrollView(
              child: Text(notes, style: const TextStyle(fontSize: 13)),
            ),
          ),
          if (_downloading) ...[
            const SizedBox(height: 14),
            LinearProgressIndicator(value: _progress),
            const SizedBox(height: 6),
            Text(
              _progress != null
                  ? 'Downloading APK (${(_progress! * 100).round()}%)...'
                  : 'Downloading APK...',
              style: const TextStyle(fontSize: 12),
            ),
          ],
          if (_error != null) ...[
            const SizedBox(height: 10),
            Text(
              _error!,
              style: const TextStyle(fontSize: 12, color: Colors.red),
            ),
          ],
        ],
      ),
      actions: [
        TextButton(
          onPressed: _downloading ? null : () => Navigator.of(context).pop(),
          child: const Text('Later'),
        ),
        if (widget.service.canInstallApkDirectly &&
            widget.release.apkDownloadUrl != null)
          ElevatedButton(
            onPressed: _downloading ? null : _startInstall,
            child: Text(_downloading ? 'Downloading...' : 'Download & Install'),
          ),
      ],
    );
  }
}
