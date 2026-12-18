import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../providers/mcp_provider.dart';
import '../providers/theme_provider.dart';
import '../services/app_update_service.dart';
import '../widgets/mcp_connect_sheet.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  final _fullNameController = TextEditingController();
  final _emailController = TextEditingController();
  final _updateService = AppUpdateService();
  bool _revealToken = false;
  bool _syncedControllers = false;
  final String _selectedLanguage = 'English';
  String _installedVersion = '0.0.1';
  bool _autoUpdateEnabled = true;
  bool _checkingUpdate = false;

  @override
  void initState() {
    super.initState();
    _loadUpdatePreferences();
  }

  Future<void> _loadUpdatePreferences() async {
    final ver = await _updateService.getInstalledVersion();
    final auto = await _updateService.isAutoUpdateEnabled();
    if (!mounted) return;
    setState(() {
      _installedVersion = ver;
      _autoUpdateEnabled = auto;
    });
  }

  Future<void> _handleManualUpdateCheck() async {
    if (_checkingUpdate) return;
    setState(() => _checkingUpdate = true);
    try {
      final res = await _updateService.checkForUpdate(silent: false);
      if (!mounted) return;
      if (res.error != null) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(res.error!),
            behavior: SnackBarBehavior.floating,
          ),
        );
      } else if (res.hasUpdate && res.latestRelease != null) {
        await AppUpdateService.showUpdateDialog(
          context,
          service: _updateService,
          check: res,
        );
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Smarttingo v${res.currentVersion} is up to date'),
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _checkingUpdate = false);
    }
  }

  @override
  void dispose() {
    _fullNameController.dispose();
    _emailController.dispose();
    super.dispose();
  }

  void _syncTextControllers(McpProvider mcp) {
    if (!_syncedControllers) {
      _fullNameController.text = mcp.fullName;
      _emailController.text = mcp.email ?? '';
      _syncedControllers = true;
    }
  }

  void _copyToClipboard(String label, String value) {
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

  Future<void> _showEditServerUrlDialog(McpProvider mcp) async {
    final controller = TextEditingController(text: mcp.baseUrl);
    final result = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('MCP Server URL'),
        content: TextField(
          controller: controller,
          decoration: const InputDecoration(
            labelText: 'Backend Base URL',
            hintText: 'http://127.0.0.1:8787',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, controller.text),
            child: const Text('Save & Connect'),
          ),
        ],
      ),
    );
    controller.dispose();
    if (result != null && result.trim().isNotEmpty) {
      await mcp.updateServerUrl(result.trim());
    }
  }

  Future<void> _showRegisterDialog(McpProvider mcp) async {
    final nameCtrl = TextEditingController(text: _fullNameController.text);
    final emailCtrl = TextEditingController(text: _emailController.text);
    final passCtrl = TextEditingController();
    String? errorMsg;
    bool submitting = false;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocalState) => AlertDialog(
          title: const Text('Create Account & Unique MCP'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                  'Upgrade your workspace into a registered account. Your tasks, habits, and unique MCP endpoint will stay intact.',
                  style: TextStyle(fontSize: 13, color: Colors.black54),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: nameCtrl,
                  decoration: const InputDecoration(labelText: 'Full Name'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: emailCtrl,
                  keyboardType: TextInputType.emailAddress,
                  decoration: const InputDecoration(labelText: 'Email'),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: passCtrl,
                  obscureText: true,
                  decoration: const InputDecoration(
                    labelText: 'Password (min 6 chars)',
                  ),
                ),
                if (errorMsg != null) ...[
                  const SizedBox(height: 10),
                  Text(
                    errorMsg!,
                    style: const TextStyle(color: Colors.red, fontSize: 12),
                  ),
                ],
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: submitting ? null : () => Navigator.pop(ctx),
              child: const Text('Cancel'),
            ),
            ElevatedButton(
              onPressed: submitting
                  ? null
                  : () async {
                      setLocalState(() {
                        submitting = true;
                        errorMsg = null;
                      });
                      try {
                        await mcp.registerAccount(
                          fullName: nameCtrl.text.trim(),
                          email: emailCtrl.text.trim(),
                          password: passCtrl.text,
                        );
                        _fullNameController.text = mcp.fullName;
                        _emailController.text = mcp.email ?? '';
                        if (ctx.mounted) Navigator.pop(ctx);
                      } catch (e) {
                        setLocalState(() {
                          errorMsg = e.toString().replaceFirst('Exception: ', '');
                          submitting = false;
                        });
                      }
                    },
              child: Text(submitting ? 'Creating...' : 'Sign Up'),
            ),
          ],
        ),
      ),
    );
    nameCtrl.dispose();
    emailCtrl.dispose();
    passCtrl.dispose();
  }

  Future<void> _confirmRotate(McpProvider mcp) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Rotate MCP URL & Token?'),
        content: const Text(
          'Your current unique MCP URL and Bearer token will stop working immediately. Any connected AI agents will need the new credentials.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: Colors.red),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Rotate Keys', style: TextStyle(color: Colors.white)),
          ),
        ],
      ),
    );
    if (confirmed == true) {
      await mcp.rotateCredentials();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('New unique MCP URL & token generated'),
          behavior: SnackBarBehavior.floating,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final themeProvider = Provider.of<ThemeProvider>(context);
    final mcpProvider = Provider.of<McpProvider>(context);
    _syncTextControllers(mcpProvider);
    const mainColor = Color(0xFF0F5257);

    return Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        centerTitle: true,
        title: const Text(
          'Profile',
          style: TextStyle(
            color: Colors.black,
            fontSize: 18,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
      body: SingleChildScrollView(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: 16),

              // Profile Header Card
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: mainColor,
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Row(
                  children: [
                    Container(
                      width: 44,
                      height: 44,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.2),
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.person_outline,
                        color: Colors.white,
                        size: 22,
                      ),
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Hello, ${mcpProvider.fullName} 👋',
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 19,
                              fontWeight: FontWeight.bold,
                            ),
                            overflow: TextOverflow.ellipsis,
                          ),
                          const SizedBox(height: 4),
                          Text(
                            mcpProvider.email ??
                                (mcpProvider.isGuest
                                    ? 'Guest Workspace • Unique MCP Active'
                                    : 'No email set'),
                            style: TextStyle(
                              color: Colors.white.withValues(alpha: 0.85),
                              fontSize: 13,
                            ),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 24),

              // AI Agent & MCP Connect Card
              _buildMcpSection(mcpProvider, mainColor),
              const SizedBox(height: 28),

              // Personal Information Section
              const Text(
                'Personal Information',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.bold,
                  color: Colors.black,
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _fullNameController,
                decoration: const InputDecoration(
                  labelText: 'Full Name',
                  border: UnderlineInputBorder(),
                ),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: _emailController,
                keyboardType: TextInputType.emailAddress,
                decoration: const InputDecoration(
                  labelText: 'Email',
                  hintText: 'Add email or sign up below',
                  border: UnderlineInputBorder(),
                ),
              ),
              const SizedBox(height: 16),
              Row(
                children: [
                  Expanded(
                    child: ElevatedButton(
                      onPressed: () async {
                        final messenger = ScaffoldMessenger.of(context);
                        await mcpProvider.updateUserProfile(
                          fullName: _fullNameController.text,
                          email: _emailController.text,
                        );
                        if (!mounted) return;
                        messenger.showSnackBar(
                          const SnackBar(
                            content: Text('Profile saved'),
                            behavior: SnackBarBehavior.floating,
                          ),
                        );
                      },
                      style: ElevatedButton.styleFrom(
                        backgroundColor: mainColor,
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(30),
                        ),
                        elevation: 0,
                      ),
                      child: const Text(
                        'Save Changes',
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                  if (mcpProvider.isGuest) ...[
                    const SizedBox(width: 12),
                    OutlinedButton(
                      onPressed: () => _showRegisterDialog(mcpProvider),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: mainColor,
                        side: const BorderSide(color: mainColor),
                        padding: const EdgeInsets.symmetric(
                            vertical: 14, horizontal: 18),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(30),
                        ),
                      ),
                      child: const Text(
                        'Sign Up',
                        style: TextStyle(fontWeight: FontWeight.w600),
                      ),
                    ),
                  ],
                ],
              ),
              const SizedBox(height: 28),

              // App Settings Section
              const Text(
                'App Settings',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.bold,
                  color: Colors.black,
                ),
              ),
              const SizedBox(height: 16),

              _buildSettingsRow(
                icon: Icons.language,
                title: 'Language',
                trailing: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      _selectedLanguage,
                      style: TextStyle(
                        fontSize: 14,
                        color: Colors.grey[600],
                      ),
                    ),
                    const SizedBox(width: 4),
                    Icon(Icons.keyboard_arrow_down,
                        color: Colors.grey[600], size: 20),
                  ],
                ),
              ),

              _buildSettingsRow(
                icon: Icons.dark_mode_outlined,
                title: 'Appearance',
                trailing: Switch(
                  value: themeProvider.isDarkMode,
                  onChanged: (value) => themeProvider.toggleTheme(value),
                  activeThumbColor: mainColor,
                  activeTrackColor: mainColor.withValues(alpha: 0.3),
                ),
              ),

              _buildSettingsRow(
                icon: Icons.notifications_outlined,
                title: 'Notifications',
                trailing: Icon(Icons.chevron_right, color: Colors.grey[400]),
              ),
              _buildSettingsRow(
                icon: Icons.autorenew_rounded,
                title: 'Auto-check Updates',
                trailing: Switch(
                  value: _autoUpdateEnabled,
                  onChanged: (value) async {
                    setState(() => _autoUpdateEnabled = value);
                    await _updateService.setAutoUpdateEnabled(value);
                  },
                  activeThumbColor: mainColor,
                  activeTrackColor: mainColor.withValues(alpha: 0.3),
                ),
              ),
              InkWell(
                onTap: _checkingUpdate ? null : _handleManualUpdateCheck,
                borderRadius: BorderRadius.circular(10),
                child: _buildSettingsRow(
                  icon: Icons.system_update_outlined,
                  title: 'Check for Updates (v$_installedVersion)',
                  trailing: _checkingUpdate
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : Icon(Icons.chevron_right, color: Colors.grey[400]),
                ),
              ),
              const SizedBox(height: 28),

              // Account Section
              const Text(
                'Account',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.bold,
                  color: Colors.black,
                ),
              ),
              const SizedBox(height: 16),

              _buildAccountRow(
                icon: Icons.logout,
                title: 'Logout',
                iconColor: Colors.grey[700]!,
                textColor: Colors.black,
                onTap: () async {
                  final messenger = ScaffoldMessenger.of(context);
                  await mcpProvider.logoutAccount();
                  if (!mounted) return;
                  messenger.showSnackBar(
                    const SnackBar(
                      content: Text('Logged out to fresh guest workspace'),
                      behavior: SnackBarBehavior.floating,
                    ),
                  );
                },
              ),

              _buildAccountRow(
                icon: Icons.delete_outline,
                title: 'Delete Account',
                iconColor: Colors.red,
                textColor: Colors.red,
                onTap: () async {
                  final messenger = ScaffoldMessenger.of(context);
                  await mcpProvider.deleteAccount();
                  if (!mounted) return;
                  messenger.showSnackBar(
                    const SnackBar(
                      content: Text('Account and workspace cleared'),
                      behavior: SnackBarBehavior.floating,
                    ),
                  );
                },
              ),
              const SizedBox(height: 40),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildMcpSection(McpProvider mcp, Color mainColor) {
    final tokenDisplay = mcp.token == null
        ? 'Not provisioned yet'
        : (_revealToken
            ? mcp.token!
            : '${mcp.tokenPrefix ?? "smt_tok_"}••••••••••••••••');

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: const Color(0xFFF4F8F8),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFD7E5E5)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.hub_outlined, color: mainColor, size: 22),
              const SizedBox(width: 8),
              const Expanded(
                child: Text(
                  'AI Agent & MCP Connect',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                    color: Colors.black,
                  ),
                ),
              ),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: mcp.isConnected
                      ? Colors.green.withValues(alpha: 0.14)
                      : Colors.orange.withValues(alpha: 0.16),
                  borderRadius: BorderRadius.circular(20),
                ),
                child: Text(
                  mcp.isSyncing
                      ? 'Syncing...'
                      : (mcp.isConnected ? 'Connected' : 'Offline'),
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: mcp.isConnected ? Colors.green[800] : Colors.orange[900],
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            'Your isolated personal MCP endpoint for Claude, Cursor, ChatGPT, and custom AI bots.',
            style: TextStyle(fontSize: 12, color: Colors.grey[700]),
          ),
          if (mcp.lastError != null) ...[
            const SizedBox(height: 8),
            Text(
              mcp.lastError!,
              style: const TextStyle(fontSize: 12, color: Colors.red),
            ),
          ],
          const SizedBox(height: 12),

          // Unique Per-User MCP URL
          _buildCredentialBox(
            label: 'Unique MCP URL (No-Header Bots)',
            value: mcp.mcpUrl ?? 'Start MCP server to provision URL',
            onCopy: mcp.mcpUrl != null
                ? () => _copyToClipboard('Unique MCP URL', mcp.mcpUrl!)
                : null,
          ),
          const SizedBox(height: 10),

          // Secret Bearer Token
          _buildCredentialBox(
            label: 'Bearer Token (for /mcp endpoint)',
            value: tokenDisplay,
            trailingExtra: mcp.token != null
                ? IconButton(
                    icon: Icon(
                      _revealToken ? Icons.visibility_off : Icons.visibility,
                      size: 18,
                      color: Colors.grey[700],
                    ),
                    onPressed: () =>
                        setState(() => _revealToken = !_revealToken),
                    tooltip: _revealToken ? 'Hide token' : 'Reveal token',
                  )
                : null,
            onCopy: mcp.token != null
                ? () => _copyToClipboard('MCP Bearer Token', mcp.token!)
                : null,
          ),
          const SizedBox(height: 12),

          // Agent Config Copy Chips
          const Text(
            'Quick Copy Agent Config',
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: Colors.black87,
            ),
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              ActionChip(
                avatar: const Icon(Icons.copy, size: 15),
                label: const Text('Claude Config', style: TextStyle(fontSize: 12)),
                onPressed: () => _copyToClipboard(
                    'Claude MCP Config', mcp.claudeDesktopConfigJson),
              ),
              ActionChip(
                avatar: const Icon(Icons.copy, size: 15),
                label: const Text('Cursor Config', style: TextStyle(fontSize: 12)),
                onPressed: () =>
                    _copyToClipboard('Cursor MCP Config', mcp.cursorConfigJson),
              ),
              ActionChip(
                avatar: const Icon(Icons.copy, size: 15),
                label: const Text('HTTP Bot JSON', style: TextStyle(fontSize: 12)),
                onPressed: () => _copyToClipboard(
                    'HTTP Bot MCP Config', mcp.genericHttpConfigJson),
              ),
            ],
          ),
          const SizedBox(height: 12),

          // Sync & Management Controls
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              OutlinedButton.icon(
                onPressed: mcp.isSyncing
                    ? null
                    : () async {
                        if (!mcp.isConnected) {
                          await mcp.connectAndSync();
                        } else {
                          await mcp.pullRemoteUpdates(force: true);
                        }
                      },
                icon: const Icon(Icons.sync, size: 16),
                label: Text(mcp.isConnected ? 'Sync Now' : 'Connect'),
                style: OutlinedButton.styleFrom(
                  foregroundColor: mainColor,
                  side: BorderSide(color: mainColor),
                ),
              ),
              OutlinedButton.icon(
                onPressed:
                    mcp.token == null ? null : () => _confirmRotate(mcp),
                icon: const Icon(Icons.refresh, size: 16),
                label: const Text('Rotate Keys'),
                style: OutlinedButton.styleFrom(
                  foregroundColor: Colors.red[700],
                  side: BorderSide(color: Colors.red[300]!),
                ),
              ),
              TextButton.icon(
                onPressed: () => _showEditServerUrlDialog(mcp),
                icon: const Icon(Icons.settings_ethernet, size: 16),
                label: const Text('Server URL'),
              ),
              ElevatedButton.icon(
                onPressed: () => McpConnectSheet.show(context, initialTab: 1),
                icon: const Icon(Icons.auto_awesome_rounded, size: 16),
                label: const Text('Setup Steps & Agent Prompt'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: mainColor,
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 10,
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildCredentialBox({
    required String label,
    required String value,
    Widget? trailingExtra,
    VoidCallback? onCopy,
  }) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: const Color(0xFFE0EAEA)),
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
                    color: Colors.grey[600],
                  ),
                ),
                const SizedBox(height: 2),
                SelectableText(
                  value,
                  style: const TextStyle(
                    fontSize: 12,
                    fontFamily: 'monospace',
                    color: Colors.black87,
                  ),
                ),
              ],
            ),
          ),
          if (trailingExtra != null) trailingExtra,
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

  Widget _buildSettingsRow({
    required IconData icon,
    required String title,
    required Widget trailing,
  }) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Row(
        children: [
          Icon(icon, size: 24, color: Colors.grey[700]),
          const SizedBox(width: 16),
          Expanded(
            child: Text(
              title,
              style: const TextStyle(
                fontSize: 14,
                color: Colors.black,
              ),
            ),
          ),
          trailing,
        ],
      ),
    );
  }

  Widget _buildAccountRow({
    required IconData icon,
    required String title,
    required Color iconColor,
    required Color textColor,
    VoidCallback? onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(
          children: [
            Icon(icon, size: 24, color: iconColor),
            const SizedBox(width: 16),
            Text(
              title,
              style: TextStyle(
                fontSize: 14,
                color: textColor,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
