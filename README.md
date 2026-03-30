# UX Quality Pipeline — Hackathon Project

An automated UX testing pipeline combining AI persona simulation, accessibility auditing, and SLDS2 compliance inspection.

## What This Does

| Agent | Tool | What it produces |
|---|---|---|
| Agent 1 | UXAgent (Python + Playwright) | AI persona UX testing with usability scores |
| Agent 2 | ally-agent.mjs (axe-core + Claude) | WCAG accessibility audit + plain-English summary |
| Agent 3 | slds2-agent.mjs (DOM analysis + Claude) | SLDS2 compliance score + migration recommendations |

All findings flow into **Obsidian** (knowledge base) and **NotebookLM** (AI synthesis + audio briefing).

---

## Prerequisites

### Required Accounts
- **Anthropic API key** — get one at console.anthropic.com (needs credits)
- **NotebookLM** — notebooklm.google.com (free)
- **Obsidian** — obsidian.md (free)

---

## Setup Instructions (Mac)

### Step 1 — Install system dependencies

Open Terminal and run each line:

```bash
# Install Homebrew if you don't have it
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Install Node.js
brew install node

# Install Python (if not already on 3.10+)
brew install python@3.10

# Install uv (Python package manager)
curl -LsSf https://astral.sh/uv/install.sh | sh

# Restart terminal after uv install, then verify
uv --version
node --version
```

### Step 2 — Clone the repo

```bash
git clone https://github.com/YOUR_REPO_URL_HERE.git
cd "Daniel Hackathon Project"
```

### Step 3 — Set up Agent 1 (UXAgent)

```bash
cd UXAgent
uv sync
uv run playwright install chromium
cd experiment-ui && npm install && cd ..
```

### Step 4 — Set up Agents 2 & 3

```bash
cd ../ux-quality-agents
npm install
npx playwright install chromium
```

### Step 5 — Set your Anthropic API key

```bash
export ANTHROPIC_API_KEY="sk-ant-YOUR-KEY-HERE"
export HEADLESS="false"
```

To make it permanent (so you don't set it every session):
```bash
echo 'export ANTHROPIC_API_KEY="sk-ant-YOUR-KEY-HERE"' >> ~/.zshrc
source ~/.zshrc
```

---

## Running the Agents

Make sure you are in the `ux-quality-agents` folder:

```bash
cd ux-quality-agents
```

### Run Agent 2 — Accessibility Audit
```bash
node ally-agent.mjs https://YOUR-TARGET-URL.com
```

### Run Agent 3 — SLDS2 Compliance
```bash
node slds2-agent.mjs https://YOUR-TARGET-URL.com
```

Reports are saved to `ux-quality-agents/reports/` automatically.

### Run Agent 1 — UX Persona Testing
```bash
cd ../UXAgent
uv run python -m src.simulated_web_agent.main
```

---

## Project Structure

```
Daniel Hackathon Project/
├── UXAgent/                    # Agent 1 — AI persona UX testing
│   ├── conf/
│   │   ├── base.yaml           # LLM + browser config
│   │   └── runConfig.yaml      # Persona + task config (UPDATE THIS)
│   └── src/
├── ux-quality-agents/          # Agents 2 & 3
│   ├── ally-agent.mjs          # Accessibility auditor
│   ├── slds2-agent.mjs         # SLDS2 compliance inspector
│   └── reports/                # Generated reports (gitignored)
└── README.md
```

---

## Output Files

After running agents, you'll find in `reports/`:

| File | Description |
|---|---|
| `accessibility-report.html` | Visual WCAG report — open in browser |
| `claude-analysis.txt` | Claude's plain-English accessibility summary |
| `slds2-analysis.txt` | Claude's SLDS2 compliance report (score + fixes) |
| `dom-data.json` | Raw DOM extraction data |
| `page-screenshot.png` | Full-page screenshot taken during scan |

Upload the `.txt` files to **NotebookLM** for cross-report synthesis and audio briefing.

---

## Target URL Configuration

For Salesforce Flow Builder testing, update `UXAgent/conf/runConfig.yaml`:
- Set `start_url` to your org's Flow Builder URL
- Provide login credentials if behind authentication

For Agents 2 & 3, pass the URL as a command-line argument.
