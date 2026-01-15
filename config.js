import dotenv from 'dotenv';
dotenv.config();

export const config = {
  // Alchemy URLs
  alchemySolanaUrl: process.env.ALCHEMY_SOLANA_URL,
  alchemyBscUrl: process.env.ALCHEMY_BSC_URL,
  
  // Wallets
  solanaWallet: process.env.SOLANA_WALLET,
  bscWallet: process.env.BSC_WALLET,
  
  // Telegram
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN,
  telegramChatId: process.env.TELEGRAM_CHAT_ID,
  
  // Settings
  checkInterval: 60000, // 60 секунд проверка цен (реже = меньше запросов)
  profitMultiplier: 2.0, // 2x
  minTokenValue: 0.5, // Минимальная стоимость токена в USD для отслеживания
  recentTransactionsHours: 12, // Проверять транзакции за последние N часов при запуске
  
  // Persistence
  dataFile: './tracker-data.json' // Файл для сохранения данных
};