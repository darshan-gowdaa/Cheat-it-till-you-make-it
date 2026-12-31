# Cheat it till you make it!

Local-first desktop AI meeting & interview assistant built with Electron, React, TypeScript, Vite, and Rust.

## Features
- **100% Free Local & BYOK Mode** — use your own API keys (OpenAI, Anthropic, Gemini, Groq, OpenRouter, etc.) or local Ollama models with zero subscriptions, paywalls, ads, or telemetry.
- **Modes Manager** — built-in and custom conversation modes with per-mode prompts, reference files, and meeting note sections.
- **Profile Intelligence** — local resume/JD parsing, SQLite chunk retrieval, company research (BYOK Tavily or free direct web lookup), and live negotiation coaching.
- **Role Insight** — local job-description requirement extraction and resume match scoring.
- **Auto Answer** — local question-detection heuristics with your configured AI provider (zero transcript uploads).
- **DG Boot Splash & Clean Branding** — custom `DG` monogram splash animation and clean UI without promo banners, sponsors, or demo popups.

## Development
```bash
npm install
npm run typecheck:electron
npm run typecheck:premium
npm run build
npm run build:electron
npm run build:native
```

## Build Windows Installer
```bash
npx electron-builder --win nsis --x64
```
Output: `release/Cheat-it-till-you-make-it-Setup-3.3.5.exe`

## License
See [LICENSE](LICENSE). Personal, educational, research, and non-commercial use.
