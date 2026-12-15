import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../providers/mcp_provider.dart';
import '../utils/theme.dart';

class McpConnectSheet extends StatefulWidget {
  final int initialTab;

  const McpConnectSheet({super.key, this.initialTab = 0});

  static Future<void> show(BuildContext context, {int initialTab = 0}) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => McpConnectSheet(initialTab: initialTab),
    );
  }

  @override
  State<McpConnectSheet> createState() => _McpConnectSheetState();
}

class _McpConnectSheetState extends State<McpConnectSheet>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  String _selectedClient = 'claude'; // claude | cursor | antigravity | http
  String _promptTemplate = 'connect'; // connect | planner | breakdown
  bool _includeTokenInPrompt = true;
  bool _revealToken = false;

  @override
  void initState() {
    super.initState();
    _tabController = TabController(
      length: 2,
      vsync: this,
      initialIndex: widget.initialTab.clamp(0, 1),
    );
  }

  @override
  void dispose() {
    _tabController.dispose();
    super.dispose();
  }

  void _copy(String label, String value) {
    Clipboard.setData(ClipboardData(text: value));
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('$label copied to clipboard'),
        behavior: SnackBarBehavior.floating,
        duration: const Duration(seconds: 2),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final mcp = Provider.of<McpProvider>(context);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final surface = Theme.of(context).colorScheme.surface;
    final onSurface = Theme.of(context).colorScheme.onSurface;
    final subText = isDark ? Colors.grey[400]! : Colors.grey[700]!;

    return DraggableScrollableSheet(
      initialChildSize: 0.86,
      minChildSize: 0.55,
      maxChildSize: 0.95,
      expand: false,
      builder: (context, scrollController) {
        return Material(
          color: surface,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
          clipBehavior: Clip.antiAlias,
          child: Column(
            children: [
              const SizedBox(height: 10),
              Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: Colors.grey.withValues(alpha: 0.35),
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 14, 16, 8),
                child: Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(9),
                      decoration: BoxDecoration(
                        color: AppColors.primary.withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Icon(
                        Icons.hub_outlined,
                        color: AppColors.primary,
                        size: 22,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Connect AI Agents (MCP)',
                            style: TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.bold,
                              color: onSurface,
                            ),
                          ),
                          Text(
                            mcp.isConnected
                                ? 'Your unique personal MCP is live & syncing'
                                : 'Start MCP server or tap Connect to provision',
                            style: TextStyle(fontSize: 12, color: subText),
                          ),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: mcp.isConnected
                            ? Colors.green.withValues(alpha: 0.14)
                            : Colors.orange.withValues(alpha: 0.16),
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Text(
                        mcp.isConnected ? 'Live' : 'Offline',
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                          color: mcp.isConnected
                              ? Colors.green[700]
                              : Colors.orange[800],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              TabBar(
                controller: _tabController,
                labelColor: AppColors.primary,
                unselectedLabelColor: subText,
                indicatorColor: AppColors.primary,
                tabs: const [
                  Tab(
                    icon: Icon(Icons.tune_rounded, size: 18),
                    text: 'Configure MCP',
                  ),
                  Tab(
                    icon: Icon(Icons.auto_awesome_rounded, size: 18),
                    text: 'Agent Prompt',
                  ),
                ],
              ),
              Expanded(
                child: TabBarView(
                  controller: _tabController,
                  children: [
                    _buildConfigureTab(
                      mcp,
                      scrollController,
                      isDark,
                      onSurface,
                      subText,
                    ),
                    _buildPromptTab(
                      mcp,
                      scrollController,
                      isDark,
                      onSurface,
                      subText,
                    ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildConfigureTab(
    McpProvider mcp,
    ScrollController scrollController,
    bool isDark,
    Color onSurface,
    Color subText,
  ) {
    final configJson = _selectedClient == 'claude'
        ? mcp.claudeDesktopConfigJson
        : (_selectedClient == 'cursor'
            ? mcp.cursorConfigJson
            : mcp.genericHttpConfigJson);

    return ListView(
      controller: scrollController,
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
      children: [
        if (!mcp.isConnected)
          Container(
            margin: const EdgeInsets.only(bottom: 14),
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: Colors.orange.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: Colors.orange.withValues(alpha: 0.3)),
            ),
            child: Row(
              children: [
                const Icon(Icons.info_outline, color: Colors.orange, size: 20),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    mcp.lastError ??
                        'MCP server not connected yet. Ensure it is running on ${mcp.baseUrl}.',
                    style: TextStyle(fontSize: 12, color: onSurface),
                  ),
                ),
                TextButton(
                  onPressed: () => mcp.connectAndSync(),
                  child: const Text('Retry'),
                ),
              ],
            ),
          ),

        // Step 1: Choose Client
        _stepHeader(
          step: '1',
          title: 'Choose your AI Agent or IDE',
          onSurface: onSurface,
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            _clientChip('claude', 'Claude Desktop'),
            _clientChip('cursor', 'Cursor'),
            _clientChip('antigravity', 'Antigravity / VS Code'),
            _clientChip('http', 'Any HTTP Bot'),
          ],
        ),
        const SizedBox(height: 18),

        // Step 2: Copy Personal Credentials
        _stepHeader(
          step: '2',
          title: 'Your Unique Personal MCP Endpoint',
          onSurface: onSurface,
        ),
        const SizedBox(height: 10),
        _copyBox(
          label: 'Unique Per-User MCP URL',
          value: mcp.mcpUrl ?? 'Connect to server to generate your unique URL',
          isDark: isDark,
          onSurface: onSurface,
          subText: subText,
          onCopy: mcp.mcpUrl != null
              ? () => _copy('Unique MCP URL', mcp.mcpUrl!)
              : null,
        ),
        const SizedBox(height: 8),
        _copyBox(
          label: 'Bearer Token (for /mcp header auth)',
          value: mcp.token == null
              ? 'Not provisioned yet'
              : (_revealToken
                  ? mcp.token!
                  : '${mcp.tokenPrefix ?? "smt_tok_"}••••••••••••'),
          isDark: isDark,
          onSurface: onSurface,
          subText: subText,
          extraButton: mcp.token != null
              ? IconButton(
                  icon: Icon(
                    _revealToken ? Icons.visibility_off : Icons.visibility,
                    size: 18,
                    color: subText,
                  ),
                  onPressed: () => setState(() => _revealToken = !_revealToken),
                )
              : null,
          onCopy: mcp.token != null
              ? () => _copy('MCP Bearer Token', mcp.token!)
              : null,
        ),
        const SizedBox(height: 18),

        // Step 3: Follow Client Steps & Copy JSON
        _stepHeader(
          step: '3',
          title: 'Paste Configuration & Restart Agent',
          onSurface: onSurface,
        ),
        const SizedBox(height: 10),
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: isDark
                ? Colors.white.withValues(alpha: 0.04)
                : const Color(0xFFF4F8F8),
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: isDark
                  ? Colors.white.withValues(alpha: 0.08)
                  : const Color(0xFFD7E5E5),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ..._clientInstructions(_selectedClient, subText, onSurface),
              const SizedBox(height: 12),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: isDark ? Colors.black38 : Colors.white,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(
                    color: Colors.grey.withValues(alpha: 0.2),
                  ),
                ),
                child: SelectableText(
                  configJson,
                  style: TextStyle(
                    fontFamily: 'monospace',
                    fontSize: 11.5,
                    color: onSurface,
                  ),
                ),
              ),
              const SizedBox(height: 12),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton.icon(
                  onPressed: () => _copy('MCP Config JSON', configJson),
                  icon: const Icon(Icons.copy_rounded, size: 18),
                  label: const Text('Copy Config JSON'),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildPromptTab(
    McpProvider mcp,
    ScrollController scrollController,
    bool isDark,
    Color onSurface,
    Color subText,
  ) {
    final promptText = mcp.buildAgentPrompt(
      template: _promptTemplate,
      includeBearerToken: _includeTokenInPrompt,
    );

    return ListView(
      controller: scrollController,
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
      children: [
        Text(
          'Copy a ready-made prompt and send it directly to ChatGPT, Claude, Antigravity, Cursor, or any custom AI agent so it connects to your Smarttingo MCP automatically.',
          style: TextStyle(fontSize: 13, color: subText),
        ),
        const SizedBox(height: 14),

        // Template Picker
        Text(
          'Prompt Goal',
          style: TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.bold,
            color: onSurface,
          ),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            _templateChip('connect', 'Connect & Summarize'),
            _templateChip('planner', 'Plan My Day'),
            _templateChip('breakdown', 'Break Down a Goal'),
          ],
        ),
        const SizedBox(height: 10),

        SwitchListTile.adaptive(
          contentPadding: EdgeInsets.zero,
          title: Text(
            'Include Bearer Token in Prompt',
            style: TextStyle(fontSize: 13.5, color: onSurface),
          ),
          subtitle: Text(
            'Turn off if pasting into a shared chat; your unique MCP URL still works alone.',
            style: TextStyle(fontSize: 11.5, color: subText),
          ),
          value: _includeTokenInPrompt,
          activeTrackColor: AppColors.primary.withValues(alpha: 0.4),
          activeThumbColor: AppColors.primary,
          onChanged: (val) => setState(() => _includeTokenInPrompt = val),
        ),
        const SizedBox(height: 10),

        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: isDark
                ? Colors.white.withValues(alpha: 0.04)
                : const Color(0xFFF4F8F8),
            borderRadius: BorderRadius.circular(14),
            border: Border.all(
              color: isDark
                  ? Colors.white.withValues(alpha: 0.08)
                  : const Color(0xFFD7E5E5),
            ),
          ),
          child: SelectableText(
            promptText,
            style: TextStyle(
              fontFamily: 'monospace',
              fontSize: 11.5,
              height: 1.45,
              color: onSurface,
            ),
          ),
        ),
        const SizedBox(height: 16),

        SizedBox(
          width: double.infinity,
          child: ElevatedButton.icon(
            onPressed: () => _copy('Agent Connection Prompt', promptText),
            icon: const Icon(Icons.copy_all_rounded, size: 20),
            label: const Text('Copy Prompt for Any Agent'),
            style: ElevatedButton.styleFrom(
              padding: const EdgeInsets.symmetric(vertical: 15),
            ),
          ),
        ),
      ],
    );
  }

  Widget _stepHeader({
    required String step,
    required String title,
    required Color onSurface,
  }) {
    return Row(
      children: [
        CircleAvatar(
          radius: 12,
          backgroundColor: AppColors.primary,
          child: Text(
            step,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 12,
              fontWeight: FontWeight.bold,
            ),
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Text(
            title,
            style: TextStyle(
              fontSize: 14.5,
              fontWeight: FontWeight.bold,
              color: onSurface,
            ),
          ),
        ),
      ],
    );
  }

  Widget _clientChip(String id, String label) {
    final selected = _selectedClient == id;
    return ChoiceChip(
      label: Text(label),
      selected: selected,
      selectedColor: AppColors.primary,
      labelStyle: TextStyle(
        color: selected ? Colors.white : null,
        fontWeight: selected ? FontWeight.w600 : FontWeight.normal,
      ),
      onSelected: (_) => setState(() => _selectedClient = id),
    );
  }

  Widget _templateChip(String id, String label) {
    final selected = _promptTemplate == id;
    return ChoiceChip(
      label: Text(label),
      selected: selected,
      selectedColor: AppColors.primary,
      labelStyle: TextStyle(
        color: selected ? Colors.white : null,
        fontWeight: selected ? FontWeight.w600 : FontWeight.normal,
      ),
      onSelected: (_) => setState(() => _promptTemplate = id),
    );
  }

  List<Widget> _clientInstructions(
    String client,
    Color subText,
    Color onSurface,
  ) {
    final List<String> steps;
    switch (client) {
      case 'claude':
        steps = [
          '1. Open Claude Desktop → Settings → Developer → Edit Config (claude_desktop_config.json).',
          '2. Paste the JSON below (or add "smarttingo" inside "mcpServers").',
          '3. Save and restart Claude Desktop — your tasks & habits tools appear automatically.',
        ];
        break;
      case 'cursor':
        steps = [
          '1. Open Cursor → Settings → Cursor Settings → MCP (or edit ~/.cursor/mcp.json).',
          '2. Click "+ Add new global MCP server" and paste the JSON below.',
          '3. Refresh the MCP server list until the status indicator turns green.',
        ];
        break;
      case 'antigravity':
        steps = [
          '1. Open your agent\'s MCP configuration (e.g. mcp_config.json / VS Code MCP settings).',
          '2. Choose Streamable HTTP transport and paste the URL + Authorization header below.',
          '3. Reload MCP servers and ask the agent to list your Smarttingo tasks.',
        ];
        break;
      case 'http':
      default:
        steps = [
          '1. Configure your AI bot or workflow (n8n, Zapier, LangChain, custom agent) with Streamable HTTP MCP.',
          '2. Either point directly to your Unique MCP URL OR use /mcp with the Bearer header below.',
          '3. Or switch to the "Agent Prompt" tab to send setup instructions directly to an agent.',
        ];
        break;
    }
    return steps
        .map(
          (line) => Padding(
            padding: const EdgeInsets.only(bottom: 4),
            child: Text(
              line,
              style: TextStyle(fontSize: 12.5, color: onSurface, height: 1.35),
            ),
          ),
        )
        .toList();
  }

  Widget _copyBox({
    required String label,
    required String value,
    required bool isDark,
    required Color onSurface,
    required Color subText,
    Widget? extraButton,
    VoidCallback? onCopy,
  }) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: isDark ? Colors.white.withValues(alpha: 0.05) : Colors.grey[50],
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: isDark
              ? Colors.white.withValues(alpha: 0.1)
              : const Color(0xFFE0EAEA),
        ),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: subText,
                  ),
                ),
                const SizedBox(height: 2),
                SelectableText(
                  value,
                  style: TextStyle(
                    fontSize: 12,
                    fontFamily: 'monospace',
                    color: onSurface,
                  ),
                ),
              ],
            ),
          ),
          if (extraButton != null) extraButton,
          if (onCopy != null)
            IconButton(
              icon: const Icon(Icons.copy_rounded, size: 18),
              onPressed: onCopy,
              tooltip: 'Copy',
            ),
        ],
      ),
    );
  }
}
