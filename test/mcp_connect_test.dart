import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:Smarttingo/providers/habit_provider.dart';
import 'package:Smarttingo/providers/mcp_provider.dart';
import 'package:Smarttingo/providers/task_provider.dart';
import 'package:Smarttingo/providers/theme_provider.dart';
import 'package:Smarttingo/providers/timer_provider.dart';
import 'package:Smarttingo/screens/home_screen.dart';
import 'package:Smarttingo/services/mcp_sync_service.dart';
import 'package:Smarttingo/utils/theme.dart';
import 'package:Smarttingo/widgets/mcp_connect_sheet.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({
      'smarttingo_mcp_url': 'http://127.0.0.1:8787/u/smt_u_demo123/mcp',
      'smarttingo_mcp_token': 'smt_tok_secret_demo_token_456',
      'smarttingo_mcp_token_prefix': 'smt_tok_secret...',
    });
  });

  McpSyncService createFakeSyncService() {
    final mockClient = MockClient((request) async {
      if (request.url.path == '/api/users/me') {
        return http.Response(
          json.encode({
            'user': {
              'id': 'usr_123',
              'fullName': 'Demo User',
              'email': null,
              'isGuest': true,
              'mcpSlug': 'smt_u_demo123',
              'mcpTokenPrefix': 'smt_tok_secret...',
              'createdAt': '2026-12-11T00:00:00Z',
            },
            'mcp': {
              'mcpUrl': 'http://127.0.0.1:8787/u/smt_u_demo123/mcp',
              'bearerMcpUrl': 'http://127.0.0.1:8787/mcp',
              'tokenPrefix': 'smt_tok_secret...',
              'token': null,
              'claudeDesktopConfig': {
                'mcpServers': {
                  'smarttingo': {
                    'url': 'http://127.0.0.1:8787/u/smt_u_demo123/mcp',
                  },
                },
              },
              'cursorConfig': {
                'mcpServers': {
                  'smarttingo': {
                    'url': 'http://127.0.0.1:8787/mcp',
                    'headers': {
                      'Authorization': 'Bearer smt_tok_secret_demo_token_456',
                    },
                  },
                },
              },
              'genericHttpConfig': {
                'transport': 'streamable-http',
                'url': 'http://127.0.0.1:8787/u/smt_u_demo123/mcp',
              },
            },
          }),
          200,
        );
      }
      if (request.url.path == '/api/sync/snapshot') {
        return http.Response(
          json.encode({
            'tasks': [],
            'taskCategories': [],
            'habits': [],
            'habitCategories': [],
            'habitCompletions': [],
            'updatedAt': '2026-12-11T00:00:00Z',
          }),
          200,
        );
      }
      return http.Response('{}', 200);
    });
    return McpSyncService(client: mockClient);
  }

  Widget buildApp(
    McpProvider mcpProvider,
    TaskProvider taskProvider,
    HabitProvider habitProvider,
  ) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) => ThemeProvider()),
        ChangeNotifierProvider.value(value: taskProvider),
        ChangeNotifierProvider.value(value: habitProvider),
        ChangeNotifierProvider(create: (_) => TimerProvider()),
        ChangeNotifierProvider.value(value: mcpProvider),
      ],
      child: MaterialApp(
        theme: AppTheme.lightTheme,
        home: const HomeScreen(),
      ),
    );
  }

  testWidgets(
      'Sticky MCP banner + app bar pill open Setup Steps & Agent Prompt tabs',
      (WidgetTester tester) async {
    final taskProvider = TaskProvider();
    final habitProvider = HabitProvider();
    final mcpProvider = McpProvider(
      taskProvider: taskProvider,
      habitProvider: habitProvider,
      syncService: createFakeSyncService(),
    );
    addTearDown(mcpProvider.dispose);

    await tester.pumpWidget(buildApp(mcpProvider, taskProvider, habitProvider));
    await tester.pumpAndSettle();

    // Sticky ask banner & sticky app bar MCP pill are both visible
    expect(find.text('Use Smarttingo with any AI Agent?'), findsOneWidget);
    expect(find.text('Setup MCP'), findsOneWidget);
    expect(find.text('Prompt'), findsOneWidget);
    expect(find.text('MCP'), findsOneWidget);

    // Tap "Setup MCP" -> opens Configure MCP tab with step-by-step instructions
    await tester.tap(find.text('Setup MCP'));
    await tester.pumpAndSettle();

    expect(find.byType(McpConnectSheet), findsOneWidget);
    expect(find.text('Configure MCP'), findsOneWidget);
    expect(find.text('Agent Prompt'), findsOneWidget);
    expect(find.text('Choose your AI Agent or IDE'), findsOneWidget);

    // Switch client chip to Cursor and scroll down to see instructions + Copy button
    await tester.tap(find.text('Cursor'));
    await tester.pumpAndSettle();

    final sheetScrollable = find
        .descendant(
          of: find.byType(McpConnectSheet),
          matching: find.byWidgetPredicate(
            (w) => w is Scrollable && w.axisDirection == AxisDirection.down,
          ),
        )
        .first;
    await tester.scrollUntilVisible(
      find.text('Copy Config JSON'),
      200,
      scrollable: sheetScrollable,
    );
    expect(find.text('Copy Config JSON'), findsOneWidget);
    expect(find.textContaining('~/.cursor/mcp.json'), findsOneWidget);

    // Switch to Agent Prompt tab
    await tester.tap(find.text('Agent Prompt'));
    await tester.pumpAndSettle();

    expect(find.textContaining('smt_u_demo123'), findsOneWidget);
    expect(find.textContaining('smt_tok_secret_demo_token_456'), findsOneWidget);

    // Switch prompt template to Plan My Day
    await tester.tap(find.text('Plan My Day'));
    await tester.pumpAndSettle();
    expect(
      find.textContaining('smarttingo://tasks/today'),
      findsAtLeastNWidgets(1),
    );

    // Toggle off Bearer token in prompt
    await tester.tap(find.text('Include Bearer Token in Prompt'));
    await tester.pumpAndSettle();
    expect(find.textContaining('<INSERT_YOUR_BEARER_TOKEN>'), findsOneWidget);

    final promptScrollable = find
        .descendant(
          of: find.byType(McpConnectSheet),
          matching: find.byWidgetPredicate(
            (w) => w is Scrollable && w.axisDirection == AxisDirection.down,
          ),
        )
        .first;
    await tester.scrollUntilVisible(
      find.text('Copy Prompt for Any Agent'),
      200,
      scrollable: promptScrollable,
    );
    expect(find.text('Copy Prompt for Any Agent'), findsOneWidget);

    // Close bottom sheet
    Navigator.of(tester.element(find.byType(McpConnectSheet))).pop();
    await tester.pumpAndSettle();

    // Dismiss sticky banner -> top MCP pill remains sticky
    await tester.tap(find.byTooltip('Dismiss'));
    await tester.pumpAndSettle();
    expect(find.text('Use Smarttingo with any AI Agent?'), findsNothing);
    expect(find.text('MCP'), findsOneWidget);

    // Tap top sticky MCP pill -> opens sheet again
    await tester.tap(find.text('MCP'));
    await tester.pumpAndSettle();
    expect(find.byType(McpConnectSheet), findsOneWidget);

    Navigator.of(tester.element(find.byType(McpConnectSheet))).pop();
    await tester.pumpAndSettle();

    // Advance past the 4s SnackBar timer so no pending timers remain
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
  });
}
