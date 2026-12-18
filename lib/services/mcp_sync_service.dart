import 'dart:convert';
import 'package:http/http.dart' as http;

class McpProvisionResult {
  final String userId;
  final String fullName;
  final String? email;
  final bool isGuest;
  final String mcpSlug;
  final String mcpUrl;
  final String bearerMcpUrl;
  final String tokenPrefix;
  final String? token;
  final Map<String, dynamic> claudeDesktopConfig;
  final Map<String, dynamic> cursorConfig;
  final Map<String, dynamic> genericHttpConfig;

  final String? betterAuthSessionToken;

  const McpProvisionResult({
    required this.userId,
    required this.fullName,
    required this.email,
    required this.isGuest,
    required this.mcpSlug,
    required this.mcpUrl,
    required this.bearerMcpUrl,
    required this.tokenPrefix,
    required this.token,
    required this.claudeDesktopConfig,
    required this.cursorConfig,
    required this.genericHttpConfig,
    this.betterAuthSessionToken,
  });

  factory McpProvisionResult.fromJson(
    Map<String, dynamic> json, {
    String? betterAuthSessionToken,
  }) {
    final user = json['user'] as Map<String, dynamic>;
    final mcp = json['mcp'] as Map<String, dynamic>;
    final mcpUrl = mcp['mcpUrl'] as String;
    final bearerMcpUrl = mcp['bearerMcpUrl'] as String;
    final tokenPrefix = mcp['tokenPrefix'] as String;
    final token = mcp['token'] as String?;
    final tokDisplay =
        (token != null && token.isNotEmpty) ? token : '$tokenPrefix<your_token>';

    final claudeCfg = mcp['claudeDesktopConfig'] is Map
        ? Map<String, dynamic>.from(mcp['claudeDesktopConfig'] as Map)
        : <String, dynamic>{
            'mcpServers': {
              'smarttingo': {'url': mcpUrl},
            },
          };

    final cursorCfg = mcp['cursorConfig'] is Map
        ? Map<String, dynamic>.from(mcp['cursorConfig'] as Map)
        : <String, dynamic>{
            'mcpServers': {
              'smarttingo': {
                'url': bearerMcpUrl,
                'headers': {'Authorization': 'Bearer $tokDisplay'},
              },
            },
          };

    final genericCfg = mcp['genericHttpConfig'] is Map
        ? Map<String, dynamic>.from(mcp['genericHttpConfig'] as Map)
        : <String, dynamic>{
            'transport': 'streamable-http',
            'url': mcpUrl,
            'bearerEndpoint': bearerMcpUrl,
            'headers': {'Authorization': 'Bearer $tokDisplay'},
          };

    return McpProvisionResult(
      userId: user['id'] as String,
      fullName: user['fullName'] as String,
      email: user['email'] as String?,
      isGuest: user['isGuest'] as bool? ?? true,
      mcpSlug: user['mcpSlug'] as String,
      mcpUrl: mcpUrl,
      bearerMcpUrl: bearerMcpUrl,
      tokenPrefix: tokenPrefix,
      token: token,
      claudeDesktopConfig: claudeCfg,
      cursorConfig: cursorCfg,
      genericHttpConfig: genericCfg,
      betterAuthSessionToken: betterAuthSessionToken,
    );
  }
}

class McpSyncService {
  final http.Client _client;

  McpSyncService({http.Client? client}) : _client = client ?? http.Client();

  String _normalizeBase(String baseUrl) {
    final trimmed = baseUrl.trim();
    final cleaned = trimmed.endsWith('/')
        ? trimmed.substring(0, trimmed.length - 1)
        : trimmed;
    final uri = Uri.tryParse(cleaned);
    if (uri == null || !uri.hasScheme || uri.host.isEmpty) {
      throw Exception('Invalid MCP server URL.');
    }
    final isLoopback = uri.host == '127.0.0.1' ||
        uri.host == 'localhost' ||
        uri.host == '::1';
    if (uri.scheme != 'https' && !(uri.scheme == 'http' && isLoopback)) {
      throw Exception(
        'Remote MCP URL must use https:// (http:// is allowed only for localhost/127.0.0.1).',
      );
    }
    return cleaned;
  }

  Map<String, String> _authHeaders(String token) => {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer $token',
      };

  Future<McpProvisionResult> provisionGuest({
    required String baseUrl,
    required String deviceId,
    String fullName = 'Smarttingo User',
  }) async {
    final uri = Uri.parse('${_normalizeBase(baseUrl)}/api/users/guest');
    final resp = await _client
        .post(
          uri,
          headers: const {'Content-Type': 'application/json'},
          body: json.encode({'deviceId': deviceId, 'fullName': fullName}),
        )
        .timeout(const Duration(seconds: 6));

    if (resp.statusCode < 200 || resp.statusCode >= 300) {
      final body = _tryDecodeError(resp.body);
      throw Exception(body ?? 'Guest provision failed (${resp.statusCode})');
    }
    return McpProvisionResult.fromJson(
      json.decode(resp.body) as Map<String, dynamic>,
    );
  }

  Future<String> _resolveBetterAuthBase(String mcpBase) async {
    try {
      final cfg = await fetchAuthConfig(baseUrl: mcpBase);
      final baUrl = cfg['betterAuthUrl'] as String?;
      if (baUrl != null && baUrl.trim().isNotEmpty) {
        return _normalizeBase(baUrl);
      }
    } catch (_) {}
    return mcpBase;
  }

  String? _extractBetterAuthSessionToken(
    http.Response resp,
    Map<String, dynamic> body,
  ) {
    final fromBody = body['token'] as String?;
    if (fromBody != null && fromBody.trim().isNotEmpty) {
      return fromBody.trim();
    }
    final fromHeader = resp.headers['set-auth-token'];
    if (fromHeader != null && fromHeader.trim().isNotEmpty) {
      return fromHeader.trim();
    }
    return null;
  }

  Future<McpProvisionResult> registerUser({
    required String baseUrl,
    required String fullName,
    required String email,
    required String password,
    String? deviceId,
    String? guestToken,
  }) async {
    final mcpBase = _normalizeBase(baseUrl);
    final baBase = await _resolveBetterAuthBase(mcpBase);
    final uri = Uri.parse('$baBase/api/auth/sign-up/email');
    final resp = await _client
        .post(
          uri,
          headers: {
            'Content-Type': 'application/json',
            'Origin': baBase,
          },
          body: json.encode({
            'name': fullName.trim(),
            'email': email.trim(),
            'password': password,
          }),
        )
        .timeout(const Duration(seconds: 10));

    if (resp.statusCode < 200 || resp.statusCode >= 300) {
      final err = _tryDecodeError(resp.body);
      throw Exception(err ?? 'Registration failed (${resp.statusCode})');
    }

    final parsedBody = (json.decode(resp.body) as Map?)?.cast<String, dynamic>() ??
        <String, dynamic>{};
    final sessionToken = _extractBetterAuthSessionToken(resp, parsedBody);
    if (sessionToken == null) {
      throw Exception('Better Auth did not return a session token.');
    }

    return exchangeBetterAuthSession(
      baseUrl: mcpBase,
      sessionToken: sessionToken,
      deviceId: deviceId,
      guestToken: guestToken,
    );
  }

  Future<McpProvisionResult> loginUser({
    required String baseUrl,
    required String email,
    required String password,
    String? deviceId,
  }) async {
    final mcpBase = _normalizeBase(baseUrl);
    final baBase = await _resolveBetterAuthBase(mcpBase);
    final uri = Uri.parse('$baBase/api/auth/sign-in/email');
    final resp = await _client
        .post(
          uri,
          headers: {
            'Content-Type': 'application/json',
            'Origin': baBase,
          },
          body: json.encode({
            'email': email.trim(),
            'password': password,
          }),
        )
        .timeout(const Duration(seconds: 10));

    if (resp.statusCode < 200 || resp.statusCode >= 300) {
      final err = _tryDecodeError(resp.body);
      throw Exception(err ?? 'Login failed (${resp.statusCode})');
    }

    final parsedBody = (json.decode(resp.body) as Map?)?.cast<String, dynamic>() ??
        <String, dynamic>{};
    final sessionToken = _extractBetterAuthSessionToken(resp, parsedBody);
    if (sessionToken == null) {
      throw Exception('Better Auth did not return a session token.');
    }

    return exchangeBetterAuthSession(
      baseUrl: mcpBase,
      sessionToken: sessionToken,
      deviceId: deviceId,
    );
  }

  Future<McpProvisionResult> fetchMe({
    required String baseUrl,
    required String token,
  }) async {
    final uri = Uri.parse('${_normalizeBase(baseUrl)}/api/users/me');
    final resp = await _client
        .get(uri, headers: _authHeaders(token))
        .timeout(const Duration(seconds: 6));

    if (resp.statusCode < 200 || resp.statusCode >= 300) {
      throw Exception('Failed to load profile (${resp.statusCode})');
    }
    return McpProvisionResult.fromJson(
      json.decode(resp.body) as Map<String, dynamic>,
    );
  }

  Future<void> updateProfile({
    required String baseUrl,
    required String token,
    String? fullName,
    String? email,
  }) async {
    final uri = Uri.parse('${_normalizeBase(baseUrl)}/api/users/me');
    final resp = await _client
        .patch(
          uri,
          headers: _authHeaders(token),
          body: json.encode({
            if (fullName != null) 'fullName': fullName,
            if (email != null) 'email': email,
          }),
        )
        .timeout(const Duration(seconds: 6));

    if (resp.statusCode < 200 || resp.statusCode >= 300) {
      final body = _tryDecodeError(resp.body);
      throw Exception(body ?? 'Profile update failed (${resp.statusCode})');
    }
  }

  Future<McpProvisionResult> rotateMcpCredentials({
    required String baseUrl,
    required String token,
    bool rotateSlug = true,
    bool rotateToken = true,
  }) async {
    final uri = Uri.parse('${_normalizeBase(baseUrl)}/api/users/me/mcp/rotate');
    final resp = await _client
        .post(
          uri,
          headers: _authHeaders(token),
          body: json.encode({
            'rotateSlug': rotateSlug,
            'rotateToken': rotateToken,
          }),
        )
        .timeout(const Duration(seconds: 6));

    if (resp.statusCode < 200 || resp.statusCode >= 300) {
      throw Exception('Failed to rotate MCP credentials (${resp.statusCode})');
    }
    return McpProvisionResult.fromJson(
      json.decode(resp.body) as Map<String, dynamic>,
    );
  }

  Future<Map<String, dynamic>> getSnapshot({
    required String baseUrl,
    required String token,
  }) async {
    final uri = Uri.parse('${_normalizeBase(baseUrl)}/api/sync/snapshot');
    final resp = await _client
        .get(uri, headers: _authHeaders(token))
        .timeout(const Duration(seconds: 8));

    if (resp.statusCode < 200 || resp.statusCode >= 300) {
      throw Exception('Snapshot pull failed (${resp.statusCode})');
    }
    return json.decode(resp.body) as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> putSnapshot({
    required String baseUrl,
    required String token,
    required Map<String, dynamic> snapshot,
  }) async {
    final uri = Uri.parse('${_normalizeBase(baseUrl)}/api/sync/snapshot');
    final resp = await _client
        .put(
          uri,
          headers: _authHeaders(token),
          body: json.encode(snapshot),
        )
        .timeout(const Duration(seconds: 8));

    if (resp.statusCode < 200 || resp.statusCode >= 300) {
      throw Exception('Snapshot push failed (${resp.statusCode})');
    }
    return json.decode(resp.body) as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> fetchAuthConfig({
    required String baseUrl,
  }) async {
    final uri = Uri.parse('${_normalizeBase(baseUrl)}/api/auth/config');
    final resp = await _client.get(uri).timeout(const Duration(seconds: 6));
    if (resp.statusCode < 200 || resp.statusCode >= 300) {
      throw Exception('Auth config fetch failed (${resp.statusCode})');
    }
    return json.decode(resp.body) as Map<String, dynamic>;
  }

  Future<McpProvisionResult> exchangeBetterAuthSession({
    required String baseUrl,
    required String sessionToken,
    String? deviceId,
    String? guestToken,
  }) async {
    final uri = Uri.parse(
      '${_normalizeBase(baseUrl)}/api/auth/better-auth/exchange',
    );
    final resp = await _client
        .post(
          uri,
          headers: const {'Content-Type': 'application/json'},
          body: json.encode({
            'sessionToken': sessionToken,
            'deviceId': deviceId,
            if (guestToken != null && guestToken.isNotEmpty)
              'guestToken': guestToken,
          }),
        )
        .timeout(const Duration(seconds: 8));
    if (resp.statusCode < 200 || resp.statusCode >= 300) {
      final body = _tryDecodeError(resp.body);
      throw Exception(body ?? 'Better Auth exchange failed (${resp.statusCode})');
    }
    return McpProvisionResult.fromJson(
      json.decode(resp.body) as Map<String, dynamic>,
      betterAuthSessionToken: sessionToken,
    );
  }

  Future<void> signOutBetterAuth({
    required String baseUrl,
    String? sessionToken,
  }) async {
    if (sessionToken == null || sessionToken.trim().isEmpty) return;
    final mcpBase = _normalizeBase(baseUrl);
    final baBase = await _resolveBetterAuthBase(mcpBase);
    final uri = Uri.parse('$baBase/api/auth/sign-out');
    await _client
        .post(
          uri,
          headers: {
            'Content-Type': 'application/json',
            'Origin': baBase,
            'Authorization': 'Bearer $sessionToken',
          },
          body: '{}',
        )
        .timeout(const Duration(seconds: 6))
        .catchError((_) => http.Response('', 200));
  }

  Future<void> deleteAccount({
    required String baseUrl,
    required String token,
    String? betterAuthSessionToken,
  }) async {
    final mcpBase = _normalizeBase(baseUrl);
    if (betterAuthSessionToken != null &&
        betterAuthSessionToken.trim().isNotEmpty) {
      final baBase = await _resolveBetterAuthBase(mcpBase);
      final baResp = await _client
          .post(
            Uri.parse('$baBase/api/auth/delete-user'),
            headers: {
              'Content-Type': 'application/json',
              'Origin': baBase,
              'Authorization': 'Bearer $betterAuthSessionToken',
            },
            body: '{}',
          )
          .timeout(const Duration(seconds: 6));
      if (baResp.statusCode >= 200 && baResp.statusCode < 300) {
        return;
      }
    }

    final uri = Uri.parse('$mcpBase/api/users/me');
    final resp = await _client
        .delete(uri, headers: _authHeaders(token))
        .timeout(const Duration(seconds: 6));
    if (resp.statusCode < 200 || resp.statusCode >= 300) {
      throw Exception('Delete account failed (${resp.statusCode})');
    }
  }

  String? _tryDecodeError(String body) {
    try {
      final parsed = json.decode(body);
      if (parsed is Map) {
        final msg = parsed['message'] ?? parsed['detail'] ?? parsed['error'];
        if (msg != null && msg.toString().trim().isNotEmpty) {
          return msg.toString();
        }
      }
    } catch (_) {}
    return null;
  }
}
