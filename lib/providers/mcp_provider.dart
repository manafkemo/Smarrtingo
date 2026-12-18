import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:uuid/uuid.dart';

import '../models/habit_model.dart';
import '../models/task_model.dart';
import '../services/mcp_sync_service.dart';
import 'habit_provider.dart';
import 'task_provider.dart';

class McpProvider extends ChangeNotifier {
  static const _kBaseUrlKey = 'smarttingo_mcp_base_url';
  static const _kDeviceIdKey = 'smarttingo_device_id';
  static const _kTokenKey = 'smarttingo_mcp_token';
  static const _kMcpUrlKey = 'smarttingo_mcp_url';
  static const _kBearerUrlKey = 'smarttingo_mcp_bearer_url';
  static const _kTokenPrefixKey = 'smarttingo_mcp_token_prefix';
  static const _kUserIdKey = 'smarttingo_user_id';
  static const _kFullNameKey = 'smarttingo_user_full_name';
  static const _kEmailKey = 'smarttingo_user_email';
  static const _kIsGuestKey = 'smarttingo_user_is_guest';
  static const _kMcpSlugKey = 'smarttingo_mcp_slug';
  static const _kBetterAuthSessionKey = 'smarttingo_better_auth_session';
  static const _kBannerDismissedKey = 'smarttingo_mcp_banner_dismissed';

  final McpSyncService _syncService;
  final TaskProvider _taskProvider;
  final HabitProvider _habitProvider;

  String _baseUrl = 'http://127.0.0.1:8787';
  String _deviceId = '';
  String? _userId;
  String _fullName = 'Smarttingo User';
  String? _email;
  bool _isGuest = true;
  String? _mcpSlug;
  String? _mcpUrl;
  String? _bearerMcpUrl;
  String? _token;
  String? _tokenPrefix;
  String? _betterAuthSessionToken;

  bool _isConnected = false;
  bool _isSyncing = false;
  bool _isInitialized = false;
  bool _initialSyncDone = false;
  DateTime? _lastSyncAt;
  String? _lastError;
  String? _lastSnapshotFingerprint;
  bool _bannerDismissed = false;
  String _authMode = 'local';
  String? _betterAuthUrl;

  Timer? _debouncePushTimer;
  Timer? _pollTimer;

  McpProvider({
    required TaskProvider taskProvider,
    required HabitProvider habitProvider,
    McpSyncService? syncService,
  })  : _taskProvider = taskProvider,
        _habitProvider = habitProvider,
        _syncService = syncService ?? McpSyncService() {
    _taskProvider.onDataMutated = _schedulePush;
    _habitProvider.onDataMutated = _schedulePush;
    _initialize();
  }

  String get baseUrl => _baseUrl;
  String get deviceId => _deviceId;
  String? get userId => _userId;
  String get fullName => _fullName;
  String? get email => _email;
  bool get isGuest => _isGuest;
  String? get mcpSlug => _mcpSlug;
  String? get mcpUrl => _mcpUrl;
  String? get bearerMcpUrl => _bearerMcpUrl ?? '$_baseUrl/mcp';
  String? get token => _token;
  String? get tokenPrefix => _tokenPrefix;
  bool get isConnected => _isConnected;
  bool get isSyncing => _isSyncing;
  DateTime? get lastSyncAt => _lastSyncAt;
  String? get lastError => _lastError;
  bool get bannerDismissed => _bannerDismissed;
  String get authMode => _authMode;
  String? get betterAuthUrl => _betterAuthUrl;

  String buildAgentPrompt({
    String template = 'connect',
    bool includeBearerToken = true,
  }) {
    final url = _mcpUrl ?? '$_baseUrl/u/<your_mcp_slug>/mcp';
    final bearerUrl = bearerMcpUrl ?? '$_baseUrl/mcp';
    final tok = includeBearerToken
        ? (_token ?? '${_tokenPrefix ?? "smt_tok_"}<your_token>')
        : '<INSERT_YOUR_BEARER_TOKEN>';

    final String goalBlock;
    switch (template) {
      case 'planner':
        goalBlock =
            'Once connected, read `smarttingo://tasks/today`, `smarttingo://habits`, and `smarttingo://stats/productivity`, then create a prioritized plan for my day.';
        break;
      case 'breakdown':
        goalBlock =
            'Once connected, call `list_categories`, ask me for a goal I want to accomplish, and break it into actionable tasks with subtasks using `create_task`.';
        break;
      case 'connect':
      default:
        goalBlock =
            'Once connected, confirm the connection by calling `list_tasks` and `list_habits`, and give me a quick summary of my workspace.';
        break;
    }

    return '''Connect to my personal Smarttingo productivity workspace using Model Context Protocol (MCP) over Streamable HTTP.

Connection Options (use whichever your client supports):
1) Per-User Unique MCP URL (no auth header needed):
   URL: $url
   Transport: streamable-http

2) Standard Bearer Auth Endpoint:
   URL: $bearerUrl
   Header: Authorization: Bearer $tok
   Transport: streamable-http

Available Capabilities:
- Tasks: list_tasks, get_task, create_task, update_task, complete_task, add_subtask, toggle_subtask, delete_task
- Categories: list_categories, create_category
- Habits: list_habits, create_habit, log_habit_progress, delete_habit
- Analytics & Coaching: get_productivity_summary, get_emergency_unblock_context
- Resources: smarttingo://me, smarttingo://tasks, smarttingo://tasks/today, smarttingo://categories, smarttingo://habits, smarttingo://stats/productivity

Task:
$goalBlock''';
  }

  String get claudeDesktopConfigJson {
    final url = _mcpUrl ?? '$_baseUrl/u/<your_mcp_slug>/mcp';
    return const JsonEncoder.withIndent('  ').convert({
      'mcpServers': {
        'smarttingo': {'url': url},
      },
    });
  }

  String get cursorConfigJson {
    final url = bearerMcpUrl ?? '$_baseUrl/mcp';
    final tok = _token ?? '${_tokenPrefix ?? "smt_tok_"}<your_token>';
    return const JsonEncoder.withIndent('  ').convert({
      'mcpServers': {
        'smarttingo': {
          'url': url,
          'headers': {'Authorization': 'Bearer $tok'},
        },
      },
    });
  }

  String get genericHttpConfigJson {
    final url = _mcpUrl ?? '$_baseUrl/u/<your_mcp_slug>/mcp';
    final tok = _token ?? '${_tokenPrefix ?? "smt_tok_"}<your_token>';
    return const JsonEncoder.withIndent('  ').convert({
      'transport': 'streamable-http',
      'url': url,
      'bearerEndpoint': bearerMcpUrl,
      'headers': {'Authorization': 'Bearer $tok'},
    });
  }

  Future<void> _initialize() async {
    final prefs = await SharedPreferences.getInstance();
    final envUrl = dotenv.isInitialized
        ? dotenv.env['SMARTTINGO_MCP_BASE_URL']
        : null;

    _baseUrl = prefs.getString(_kBaseUrlKey) ??
        (envUrl != null && envUrl.trim().isNotEmpty
            ? envUrl.trim()
            : 'http://127.0.0.1:8787');

    var storedDevice = prefs.getString(_kDeviceIdKey);
    if (storedDevice == null || storedDevice.isEmpty) {
      storedDevice = const Uuid().v4();
      await prefs.setString(_kDeviceIdKey, storedDevice);
    }
    _deviceId = storedDevice;

    _userId = prefs.getString(_kUserIdKey);
    _fullName = prefs.getString(_kFullNameKey) ?? 'Smarttingo User';
    _email = prefs.getString(_kEmailKey);
    _isGuest = prefs.getBool(_kIsGuestKey) ?? true;
    _mcpSlug = prefs.getString(_kMcpSlugKey);
    _mcpUrl = prefs.getString(_kMcpUrlKey);
    _bearerMcpUrl = prefs.getString(_kBearerUrlKey);
    _token = prefs.getString(_kTokenKey);
    _tokenPrefix = prefs.getString(_kTokenPrefixKey);
    _betterAuthSessionToken = prefs.getString(_kBetterAuthSessionKey);
    _bannerDismissed = prefs.getBool(_kBannerDismissedKey) ?? false;

    _isInitialized = true;
    notifyListeners();

    await connectAndSync();
    _pollTimer?.cancel();
    _pollTimer = Timer.periodic(
      const Duration(seconds: 15),
      (_) => pullRemoteUpdates(),
    );
  }

  Future<void> _persistCredentials() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kBaseUrlKey, _baseUrl);
    if (_userId != null) await prefs.setString(_kUserIdKey, _userId!);
    await prefs.setString(_kFullNameKey, _fullName);
    if (_email != null) {
      await prefs.setString(_kEmailKey, _email!);
    } else {
      await prefs.remove(_kEmailKey);
    }
    await prefs.setBool(_kIsGuestKey, _isGuest);
    if (_mcpSlug != null) await prefs.setString(_kMcpSlugKey, _mcpSlug!);
    if (_mcpUrl != null) await prefs.setString(_kMcpUrlKey, _mcpUrl!);
    if (_bearerMcpUrl != null) {
      await prefs.setString(_kBearerUrlKey, _bearerMcpUrl!);
    }
    if (_token != null) await prefs.setString(_kTokenKey, _token!);
    if (_tokenPrefix != null) {
      await prefs.setString(_kTokenPrefixKey, _tokenPrefix!);
    }
    if (_betterAuthSessionToken != null) {
      await prefs.setString(_kBetterAuthSessionKey, _betterAuthSessionToken!);
    } else {
      await prefs.remove(_kBetterAuthSessionKey);
    }
  }

  Future<void> dismissBanner() async {
    _bannerDismissed = true;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_kBannerDismissedKey, true);
  }

  Future<void> restoreBanner() async {
    _bannerDismissed = false;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_kBannerDismissedKey, false);
  }

  Future<void> _applyProvisionResult(McpProvisionResult res) async {
    _userId = res.userId;
    _fullName = res.fullName;
    _email = res.email;
    _isGuest = res.isGuest;
    _mcpSlug = res.mcpSlug;
    _mcpUrl = res.mcpUrl;
    _bearerMcpUrl = res.bearerMcpUrl;
    _tokenPrefix = res.tokenPrefix;
    if (res.token != null && res.token!.isNotEmpty) {
      _token = res.token;
    }
    if (res.betterAuthSessionToken != null &&
        res.betterAuthSessionToken!.isNotEmpty) {
      _betterAuthSessionToken = res.betterAuthSessionToken;
    }
    _isConnected = true;
    _lastError = null;
    await _persistCredentials();
    notifyListeners();
  }

  Future<void> connectAndSync() async {
    if (!_isInitialized) return;
    try {
      try {
        final cfg = await _syncService.fetchAuthConfig(baseUrl: _baseUrl);
        _authMode = cfg['authMode'] as String? ?? 'local';
        _betterAuthUrl = cfg['betterAuthUrl'] as String?;
      } catch (_) {}

      if (_token == null || _token!.isEmpty) {
        final provisioned = await _syncService.provisionGuest(
          baseUrl: _baseUrl,
          deviceId: _deviceId,
          fullName: _fullName,
        );
        await _applyProvisionResult(provisioned);
        if (_token == null || _token!.isEmpty) {
          // Existing guest already provisioned on server; keep URL synced
          _isConnected = false;
          _lastError =
              'Local token missing for existing device workspace. Use Register or Login, or reset server DB.';
          notifyListeners();
          return;
        }
      } else {
        final me = await _syncService.fetchMe(
          baseUrl: _baseUrl,
          token: _token!,
        );
        await _applyProvisionResult(me);
      }

      await _performInitialMergeSync();
    } catch (e) {
      _isConnected = false;
      _lastError = e.toString().replaceFirst('Exception: ', '');
      notifyListeners();
    }
  }

  Future<void> updateServerUrl(String newUrl) async {
    final cleaned = newUrl.trim();
    if (cleaned.isEmpty) return;
    _baseUrl = cleaned.endsWith('/')
        ? cleaned.substring(0, cleaned.length - 1)
        : cleaned;
    _initialSyncDone = false;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kBaseUrlKey, _baseUrl);
    notifyListeners();
    await connectAndSync();
  }

  Future<void> registerAccount({
    required String fullName,
    required String email,
    required String password,
  }) async {
    _isSyncing = true;
    _lastError = null;
    notifyListeners();
    try {
      final res = await _syncService.registerUser(
        baseUrl: _baseUrl,
        fullName: fullName,
        email: email,
        password: password,
        deviceId: _deviceId,
        guestToken: _isGuest ? _token : null,
      );
      await _applyProvisionResult(res);
      await pushLocalSnapshot();
    } catch (e) {
      _lastError = e.toString().replaceFirst('Exception: ', '');
      rethrow;
    } finally {
      _isSyncing = false;
      notifyListeners();
    }
  }

  Future<void> loginAccount({
    required String email,
    required String password,
  }) async {
    _isSyncing = true;
    _lastError = null;
    notifyListeners();
    try {
      final res = await _syncService.loginUser(
        baseUrl: _baseUrl,
        email: email,
        password: password,
        deviceId: _deviceId,
      );
      await _applyProvisionResult(res);
      _initialSyncDone = false;
      await pullRemoteUpdates(force: true);
    } catch (e) {
      _lastError = e.toString().replaceFirst('Exception: ', '');
      rethrow;
    } finally {
      _isSyncing = false;
      notifyListeners();
    }
  }

  /// Called after Better Auth sign-in/sign-up returns a session token or JWT.
  Future<void> exchangeBetterAuthSession(String sessionToken) async {
    _isSyncing = true;
    _lastError = null;
    notifyListeners();
    try {
      final res = await _syncService.exchangeBetterAuthSession(
        baseUrl: _baseUrl,
        sessionToken: sessionToken,
        deviceId: _deviceId,
        guestToken: _isGuest ? _token : null,
      );
      await _applyProvisionResult(res);
      await _performInitialMergeSync();
    } catch (e) {
      _lastError = e.toString().replaceFirst('Exception: ', '');
      rethrow;
    } finally {
      _isSyncing = false;
      notifyListeners();
    }
  }

  Future<void> logoutAccount() async {
    await _syncService.signOutBetterAuth(
      baseUrl: _baseUrl,
      sessionToken: _betterAuthSessionToken,
    );
    final prefs = await SharedPreferences.getInstance();
    _deviceId = const Uuid().v4();
    await prefs.setString(_kDeviceIdKey, _deviceId);
    _userId = null;
    _fullName = 'Smarttingo User';
    _email = null;
    _isGuest = true;
    _mcpSlug = null;
    _mcpUrl = null;
    _token = null;
    _tokenPrefix = null;
    _betterAuthSessionToken = null;
    _isConnected = false;
    _initialSyncDone = false;
    await prefs.remove(_kTokenKey);
    await prefs.remove(_kBetterAuthSessionKey);
    await prefs.remove(_kMcpUrlKey);
    await prefs.remove(_kMcpSlugKey);
    await prefs.remove(_kUserIdKey);
    await prefs.remove(_kEmailKey);
    notifyListeners();
    await connectAndSync();
  }

  Future<void> deleteAccount() async {
    if (_token != null || _betterAuthSessionToken != null) {
      await _syncService.deleteAccount(
        baseUrl: _baseUrl,
        token: _token ?? '',
        betterAuthSessionToken: _betterAuthSessionToken,
      );
    }
    await _taskProvider.replaceFromSync(
      tasks: [],
      categories: TaskCategory.defaults,
    );
    await _habitProvider.replaceFromSync(
      habits: [],
      categories: [],
      completions: [],
    );
    await logoutAccount();
  }

  Future<void> updateUserProfile({
    required String fullName,
    String? email,
  }) async {
    _fullName = fullName.trim();
    if (email != null && email.trim().isNotEmpty) {
      _email = email.trim();
    }
    await _persistCredentials();
    notifyListeners();

    if (_token != null && _isConnected) {
      await _syncService.updateProfile(
        baseUrl: _baseUrl,
        token: _token!,
        fullName: _fullName,
        email: _email,
      );
    }
  }

  Future<void> rotateCredentials({
    bool rotateSlug = true,
    bool rotateToken = true,
  }) async {
    if (_token == null) return;
    _isSyncing = true;
    _lastError = null;
    notifyListeners();
    try {
      final res = await _syncService.rotateMcpCredentials(
        baseUrl: _baseUrl,
        token: _token!,
        rotateSlug: rotateSlug,
        rotateToken: rotateToken,
      );
      await _applyProvisionResult(res);
    } catch (e) {
      _lastError = e.toString().replaceFirst('Exception: ', '');
      rethrow;
    } finally {
      _isSyncing = false;
      notifyListeners();
    }
  }

  void _schedulePush() {
    if (!_isConnected || _token == null) return;
    _debouncePushTimer?.cancel();
    _debouncePushTimer = Timer(const Duration(milliseconds: 450), () {
      pushLocalSnapshot();
    });
  }

  Map<String, dynamic> _buildLocalSnapshotMap() {
    return {
      'tasks': _taskProvider.tasks.map((t) => t.toMap()).toList(),
      'taskCategories':
          _taskProvider.categories.map((c) => c.toMap()).toList(),
      'habits': _habitProvider.habits.map((h) => h.toMap()).toList(),
      'habitCategories':
          _habitProvider.categories.map((c) => c.toMap()).toList(),
      'habitCompletions':
          _habitProvider.completions.map((c) => c.toMap()).toList(),
      'updatedAt': DateTime.now().toUtc().toIso8601String(),
    };
  }

  String _fingerprint(Map<String, dynamic> snap) {
    final copy = Map<String, dynamic>.from(snap)..remove('updatedAt');
    return json.encode(copy);
  }

  Future<void> _performInitialMergeSync() async {
    if (_initialSyncDone || _token == null) return;
    await _waitForProvidersReady();

    final remote = await _syncService.getSnapshot(
      baseUrl: _baseUrl,
      token: _token!,
    );
    final remoteTasks = (remote['tasks'] as List<dynamic>? ?? [])
        .map((e) => Task.fromMap(Map<String, dynamic>.from(e as Map)))
        .toList();
    final remoteHabits = (remote['habits'] as List<dynamic>? ?? [])
        .map((e) => Habit.fromMap(Map<String, dynamic>.from(e as Map)))
        .toList();

    final localTasks = _taskProvider.tasks;
    final localHabits = _habitProvider.habits;

    if (remoteTasks.isEmpty &&
        remoteHabits.isEmpty &&
        (localTasks.isNotEmpty || localHabits.isNotEmpty)) {
      // First connection: push existing local tasks/habits up so AI agents see them.
      await pushLocalSnapshot();
    } else if (remoteTasks.isNotEmpty || remoteHabits.isNotEmpty) {
      // Merge any local-only items with remote items so nothing is lost.
      final remoteTaskIds = remoteTasks.map((t) => t.id).toSet();
      final mergedTasks = [
        ...remoteTasks,
        ...localTasks.where((t) => !remoteTaskIds.contains(t.id)),
      ];

      final remoteHabitIds = remoteHabits.map((h) => h.id).toSet();
      final mergedHabits = [
        ...remoteHabits,
        ...localHabits.where((h) => !remoteHabitIds.contains(h.id)),
      ];

      final remoteTaskCats = (remote['taskCategories'] as List<dynamic>? ?? [])
          .map((e) => TaskCategory.fromMap(Map<String, dynamic>.from(e as Map)))
          .toList();
      final remoteHabitCats = (remote['habitCategories'] as List<dynamic>? ?? [])
          .map((e) => HabitCategory.fromMap(Map<String, dynamic>.from(e as Map)))
          .toList();
      final remoteCompletions =
          (remote['habitCompletions'] as List<dynamic>? ?? [])
              .map((e) =>
                  HabitCompletion.fromMap(Map<String, dynamic>.from(e as Map)))
              .toList();

      await _taskProvider.replaceFromSync(
        tasks: mergedTasks,
        categories:
            remoteTaskCats.isNotEmpty ? remoteTaskCats : _taskProvider.categories,
      );
      await _habitProvider.replaceFromSync(
        habits: mergedHabits,
        categories: remoteHabitCats.isNotEmpty
            ? remoteHabitCats
            : _habitProvider.categories,
        completions: remoteCompletions,
      );

      if (mergedTasks.length > remoteTasks.length ||
          mergedHabits.length > remoteHabits.length) {
        await pushLocalSnapshot();
      } else {
        _lastSnapshotFingerprint = _fingerprint(remote);
      }
    }

    _initialSyncDone = true;
    _lastSyncAt = DateTime.now();
    notifyListeners();
  }

  Future<void> _waitForProvidersReady() async {
    for (var i = 0; i < 20; i++) {
      if (_taskProvider.isLoaded && _habitProvider.isLoaded) return;
      await Future.delayed(const Duration(milliseconds: 50));
    }
  }

  Future<void> pushLocalSnapshot() async {
    if (_token == null) return;
    _isSyncing = true;
    notifyListeners();
    try {
      final snap = _buildLocalSnapshotMap();
      final saved = await _syncService.putSnapshot(
        baseUrl: _baseUrl,
        token: _token!,
        snapshot: snap,
      );
      _lastSnapshotFingerprint = _fingerprint(saved);
      _isConnected = true;
      _lastError = null;
      _lastSyncAt = DateTime.now();
    } catch (e) {
      _lastError = e.toString().replaceFirst('Exception: ', '');
    } finally {
      _isSyncing = false;
      notifyListeners();
    }
  }

  Future<void> pullRemoteUpdates({bool force = false}) async {
    if (_token == null || _isSyncing) return;
    if (!force && !_isConnected) return;
    if (_debouncePushTimer?.isActive ?? false) return;

    try {
      final remote = await _syncService.getSnapshot(
        baseUrl: _baseUrl,
        token: _token!,
      );
      final fp = _fingerprint(remote);
      if (!force && fp == _lastSnapshotFingerprint) {
        _lastSyncAt = DateTime.now();
        return;
      }

      final tasks = (remote['tasks'] as List<dynamic>? ?? [])
          .map((e) => Task.fromMap(Map<String, dynamic>.from(e as Map)))
          .toList();
      final taskCats = (remote['taskCategories'] as List<dynamic>? ?? [])
          .map((e) => TaskCategory.fromMap(Map<String, dynamic>.from(e as Map)))
          .toList();
      final habits = (remote['habits'] as List<dynamic>? ?? [])
          .map((e) => Habit.fromMap(Map<String, dynamic>.from(e as Map)))
          .toList();
      final habitCats = (remote['habitCategories'] as List<dynamic>? ?? [])
          .map((e) => HabitCategory.fromMap(Map<String, dynamic>.from(e as Map)))
          .toList();
      final completions = (remote['habitCompletions'] as List<dynamic>? ?? [])
          .map((e) =>
              HabitCompletion.fromMap(Map<String, dynamic>.from(e as Map)))
          .toList();

      await _taskProvider.replaceFromSync(
        tasks: tasks,
        categories: taskCats.isNotEmpty ? taskCats : _taskProvider.categories,
      );
      await _habitProvider.replaceFromSync(
        habits: habits,
        categories: habitCats,
        completions: completions,
      );

      _lastSnapshotFingerprint = fp;
      _isConnected = true;
      _lastError = null;
      _lastSyncAt = DateTime.now();
      notifyListeners();
    } catch (e) {
      _lastError = e.toString().replaceFirst('Exception: ', '');
      notifyListeners();
    }
  }

  @override
  void dispose() {
    _debouncePushTimer?.cancel();
    _pollTimer?.cancel();
    _taskProvider.onDataMutated = null;
    _habitProvider.onDataMutated = null;
    super.dispose();
  }
}
