# 🕌 Quran Code

**Recite Quran while Claude Code vibes.** A beautiful Quran recitation overlay that appears in your browser when you prompt Claude Code, and gently fades away when it finishes.

## How It Works

1. You submit a prompt in **Claude Code** → the Quran modal slides open in your browser
2. You recite while Claude works — a timer shows how long you've been reciting
3. Claude finishes → the modal fades away with *"بارك الله فيك"*
4. Your position is saved — next time it picks up where you left off

Powered by [Claude Code Hooks](https://docs.anthropic.com/en/docs/claude-code/hooks) (`UserPromptSubmit` + `Stop` events).

## Setup

```bash
# 1. Clone and install
git clone https://github.com/zaheemnazoordeen/quran-code.git ~/quran-code
cd ~/quran-code && npm install

# 2. Start the server (auto-opens in your browser)
npm start

# 3. Add hooks to Claude Code (run this once)
node -e "
const fs = require('fs');
const home = require('os').homedir();
const file = home + '/.claude/settings.json';
const settings = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
settings.hooks = {
  ...settings.hooks,
  UserPromptSubmit: [{ hooks: [{ type: 'command', command: home + '/quran-code/hooks/on-prompt.sh', async: true, timeout: 5 }] }],
  Stop: [{ hooks: [{ type: 'command', command: home + '/quran-code/hooks/on-stop.sh', async: true, timeout: 5 }] }]
};
fs.writeFileSync(file, JSON.stringify(settings, null, 2));
console.log('✅ Hooks configured!');
"

# 4. Restart Claude Code (or type /hooks in it)
```

### Auto-Start on Login (macOS)

```bash
# Install as a background service — never start manually again
cp com.qurancode.server.plist ~/Library/LaunchAgents/
launchctl load ~/Library/LaunchAgents/com.qurancode.server.plist
```

> **Note**: Update the `node` path in the plist file to match your system (`which node`).

## Features

- 📖 All 114 surahs with Arabic (Uthmani) + English (Sahih International)
- 🎨 Dark Islamic-inspired theme with gold accents
- 🔄 Remembers your last surah and ayah position
- ⏱️ Recitation timer
- 📊 Verse progress bar
- ⚡ Lightweight — Express + WebSocket, no heavy frameworks

## Architecture

```
Claude Code hooks → shell scripts → curl POST → Express server → WebSocket → Browser modal
```

## License

MIT
