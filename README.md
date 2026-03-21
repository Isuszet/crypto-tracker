# Crypto 2x Tracker

Automatically monitors token purchases on **Solana** and **BSC** via Alchemy API and sends Telegram notifications when a 2x profit is reached.

## Features

- **Multi-chain** — Solana + BSC in a single bot
- **Alchemy API only** — no additional services required
- **Automatic purchase detection** — detects incoming token transfers
- **Price monitoring** — checks prices via DexScreener every 60 seconds
- **Telegram alerts** — notifies you when 2x is reached with P&L in USD
- **Persistent state** — tracked tokens are saved to `tracker-data.json`

## Requirements

- Node.js 18+
- Alchemy account (free tier works)
- Telegram bot token

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Get API keys

**Alchemy:**
1. Sign up at [alchemy.com](https://alchemy.com)
2. Create an app for **Solana Mainnet** and another for **BNB Smart Chain**
3. Copy both HTTPS URLs

**Telegram bot:**
1. Open [@BotFather](https://t.me/BotFather) and send `/newbot`
2. Copy the bot token
3. Get your Chat ID: send a message to your bot, then visit
   `https://api.telegram.org/bot<TOKEN>/getUpdates` and find `chat.id`

### 3. Create `.env`

```env
ALCHEMY_SOLANA_URL=https://solana-mainnet.g.alchemy.com/v2/YOUR_KEY
ALCHEMY_BSC_URL=https://bnb-mainnet.g.alchemy.com/v2/YOUR_KEY

SOLANA_WALLET=your_solana_wallet_address
BSC_WALLET=your_bsc_wallet_address

TELEGRAM_BOT_TOKEN=your_bot_token
TELEGRAM_CHAT_ID=your_chat_id
```

## Usage

```bash
npm start
```

The bot will start monitoring your wallets immediately.

## How It Works

1. **Monitors wallets** on Solana and BSC via Alchemy webhooks / polling
2. **Detects purchases** from Transfer events
3. **Saves entry price** via DexScreener at the time of purchase
4. **Checks prices** every 60 seconds
5. **Sends a Telegram notification** when the 2x target is hit
6. **Reports P&L** in USD

## Configuration

Edit `config.js` to adjust:

| Parameter | Default | Description |
|-----------|---------|-------------|
| `checkInterval` | `60000` ms | How often to check prices |
| `profitMultiplier` | `2.0` | Target profit multiplier (2 = 2x) |
| `transactionCheckInterval` | `120000` ms | How often to check for new purchases |
| `maxSolanaSignatures` | `5` | Last N Solana transactions to scan |
| `maxBSCBlocks` | `50` | Last N BSC blocks to scan |

## Notes

- **DexScreener**: 300 req/min on free tier — sufficient for normal use
- **Alchemy free tier**: sufficient for personal use
- Tracker state is saved in `tracker-data.json` (excluded from git)

## License

MIT — free for personal use.
