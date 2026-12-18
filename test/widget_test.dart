import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:Smarttingo/main.dart';
import 'package:Smarttingo/services/mcp_sync_service.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  testWidgets('Smarttingo MyApp boots from SplashScreen to HomeScreen tabs',
      (WidgetTester tester) async {
    await tester.pumpWidget(const MyApp(showOnboarding: false));
    expect(find.text('Smarttingo'), findsOneWidget);

    // Allow SplashScreen 1200ms transition + HomeScreen entrance
    await tester.pump(const Duration(milliseconds: 1400));
    await tester.pump(const Duration(milliseconds: 400));

    expect(find.text('Tasks'), findsWidgets);
    expect(find.text('Calendar'), findsOneWidget);
    expect(find.text('Matrix'), findsOneWidget);
    expect(find.text('Habits'), findsOneWidget);
    expect(find.text('Timer'), findsOneWidget);

    // Unmount tree cleanly so MultiProvider disposes McpProvider timers
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
  });

  test('McpProvisionResult.fromJson generates configs when omitted by Worker', () {
    final parsed = McpProvisionResult.fromJson({
      'user': {
        'id': 'usr_worker_1',
        'fullName': 'Worker User',
        'email': 'worker@smarttingo.dev',
        'isGuest': false,
        'mcpSlug': 'smt_u_slug123',
      },
      'mcp': {
        'mcpUrl': 'https://api.smarttingo.app/u/smt_u_slug123/mcp',
        'bearerMcpUrl': 'https://api.smarttingo.app/mcp',
        'tokenPrefix': 'smt_tok_abc',
        'token': 'smt_tok_abc_secret',
      },
    });

    expect(parsed.mcpSlug, 'smt_u_slug123');
    expect(
      (parsed.claudeDesktopConfig['mcpServers'] as Map)['smarttingo']['url'],
      'https://api.smarttingo.app/u/smt_u_slug123/mcp',
    );
    expect(
      (parsed.cursorConfig['mcpServers'] as Map)['smarttingo']['headers']['Authorization'],
      'Bearer smt_tok_abc_secret',
    );
    expect(parsed.genericHttpConfig['transport'], 'streamable-http');
  });

  test('McpSyncService registerUser and loginUser use Better Auth + exchange',
      () async {
    final calls = <String>[];
    final mockClient = MockClient((req) async {
      calls.add('${req.method} ${req.url.path}');
      if (req.url.path == '/api/auth/config') {
        return http.Response(
          json.encode({
            'authMode': 'better_auth',
            'betterAuthUrl': 'https://api.smarttingo.app',
          }),
          200,
        );
      }
      if (req.url.path == '/api/auth/sign-up/email') {
        final body = json.decode(req.body) as Map<String, dynamic>;
        expect(body['name'], 'Test User');
        expect(body['email'], 'test@smarttingo.dev');
        return http.Response(
          json.encode({'token': 'ba_sess_signup_123'}),
          200,
        );
      }
      if (req.url.path == '/api/auth/sign-in/email') {
        return http.Response(
          json.encode({}),
          200,
          headers: {'set-auth-token': 'ba_sess_signin_456'},
        );
      }
      if (req.url.path == '/api/auth/better-auth/exchange') {
        final body = json.decode(req.body) as Map<String, dynamic>;
        return http.Response(
          json.encode({
            'user': {
              'id': 'ba_usr_1',
              'fullName': 'Test User',
              'email': 'test@smarttingo.dev',
              'isGuest': false,
              'mcpSlug': 'smt_u_unified',
            },
            'mcp': {
              'mcpUrl': 'https://api.smarttingo.app/u/smt_u_unified/mcp',
              'bearerMcpUrl': 'https://api.smarttingo.app/mcp',
              'tokenPrefix': 'smt_tok_uni',
              'token': body['sessionToken'] == 'ba_sess_signup_123'
                  ? 'smt_tok_1'
                  : 'smt_tok_2',
            },
          }),
          200,
        );
      }
      return http.Response('{}', 404);
    });

    final service = McpSyncService(client: mockClient);
    final reg = await service.registerUser(
      baseUrl: 'https://api.smarttingo.app',
      fullName: 'Test User',
      email: 'test@smarttingo.dev',
      password: 'Password123!',
      deviceId: 'dev_1',
      guestToken: 'smt_tok_guest',
    );
    expect(reg.mcpSlug, 'smt_u_unified');
    expect(reg.betterAuthSessionToken, 'ba_sess_signup_123');

    final log = await service.loginUser(
      baseUrl: 'https://api.smarttingo.app',
      email: 'test@smarttingo.dev',
      password: 'Password123!',
      deviceId: 'dev_1',
    );
    expect(log.token, 'smt_tok_2');
    expect(log.betterAuthSessionToken, 'ba_sess_signin_456');

    expect(calls, [
      'GET /api/auth/config',
      'POST /api/auth/sign-up/email',
      'POST /api/auth/better-auth/exchange',
      'GET /api/auth/config',
      'POST /api/auth/sign-in/email',
      'POST /api/auth/better-auth/exchange',
    ]);
  });
}
