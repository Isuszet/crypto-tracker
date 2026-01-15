# Crypto 2x Profit Tracker - Alchemy Edition

Автоматически отслеживает покупки токенов на **Solana** и **BSC** через Alchemy API и присылает уведомления в Telegram когда достигнут 2x!

## 🎯 Особенности

✅ **Multi-chain**: Solana + BSC в одном боте
✅ Только Alchemy API (не нужны дополнительные сервисы)
✅ Автоматическое определение покупок
✅ Мониторинг цен через DexScreener
✅ Telegram уведомления с профитом
✅ Показывает ликвидность токенов

## 📦 Установка

### 1. Установи Node.js
Скачай с [nodejs.org](https://nodejs.org/) (версия 18+)

### 2. Создай проект
```bash
mkdir crypto-tracker
cd crypto-tracker
```

### 3. Скопируй файлы
- `package.json`
- `config.js`
- `index.js`

### 4. Установи зависимости
```bash
npm install
```

## 🔑 Получение API ключей

### Alchemy
1. Зарегистрируйся на [alchemy.com](https://alchemy.com)
2. Создай приложение для **Solana Mainnet**
3. Создай приложение для **BNB Smart Chain**
4. Скопируй HTTPS URLs для обоих

Пример URL:
- Solana: `https://solana-mainnet.g.alchemy.com/v2/YOUR_KEY`
- BSC: `https://bnb-mainnet.g.alchemy.com/v2/YOUR_KEY`

### Telegram Bot
1. Напиши [@BotFather](https://t.me/BotFather) в Telegram
2. Создай бота: `/newbot`
3. Скопируй токен

### Telegram Chat ID
1. Напиши своему боту любое сообщение
2. Открой: `https://api.telegram.org/bot<ТВОЙ_ТОКЕН>/getUpdates`
3. Найди `"chat":{"id": ЧИСЛО}` - это твой chat_id

## ⚙️ Настройка .env

Создай файл `.env` в корне проекта:

```env
# Alchemy URLs (полные URLs с ключами!)
ALCHEMY_SOLANA_URL=https://solana-mainnet.g.alchemy.com/v2/YOUR_KEY
ALCHEMY_BSC_URL=https://bnb-mainnet.g.alchemy.com/v2/YOUR_KEY

# Кошельки
SOLANA_WALLET=твой_solana_адрес
BSC_WALLET=твой_bsc_адрес

# Telegram
TELEGRAM_BOT_TOKEN=токен_от_botfather
TELEGRAM_CHAT_ID=твой_chat_id
```

## 🚀 Запуск

```bash
npm start
```

Бот запустится и начнёт мониторить!

## 📊 Что делает

1. **Мониторит кошельки** на Solana и BSC через Alchemy
2. **Определяет покупки** по Transfer событиям
3. **Сохраняет цену входа** через DexScreener
4. **Проверяет цены** каждые 60 секунд
5. **Отправляет уведомление** когда достигнут 2x
6. **Показывает профит** в долларах
7. **Автоматически сохраняет данные** в `tracker-data.json`

## ⚙️ Настройки

В `config.js` можно изменить следующие параметры:
- `checkInterval`: частота проверки цен (по умолчанию: 60000 мс = 60 секунд)
- `profitMultiplier`: множитель профита (по умолчанию: 2.0 = 2x, можно установить 3.0 для 3x и т.д.)
- `transactionCheckInterval`: частота проверки новых покупок (по умолчанию: 120000 мс = 2 минуты)
- `maxSolanaSignatures`: количество последних транзакций Solana для проверки (по умолчанию: 5)
- `maxBSCBlocks`: количество блоков BSC для проверки (по умолчанию: 50)
- `dataFile`: файл для сохранения данных (по умолчанию: `./tracker-data.json`)

## 🔧 Troubleshooting

**Токены не обнаруживаются:**
- Проверь правильность Alchemy URLs
- Убедись что кошельки правильные
- Проверь что есть недавние транзакции

**Цены не обновляются:**
- Проверь что токен есть на DexScreener
- Некоторые новые токены появляются с задержкой

**Telegram не работает:**
- Проверь bot token и chat_id
- Убедись что написал боту сообщение

## 📝 Примечания

- **Solana**: Alchemy поддерживает до 1000 транзакций за запрос
- **BSC**: Мониторинг через Transfer events (ERC-20)
- **DexScreener**: 300 запросов/минуту (бесплатно)
- **Alchemy Free Tier**: достаточно для использования

## 🛡️ Безопасность

- Никогда не делись API ключами
- Не коммить .env файл в Git
- Используй .gitignore для .env

## 🎉 Удачной торговли!

Если есть вопросы или нужна помощь - пиши!