# Crypto Tracker

## Описание
Автоматический трекер криптовалютных покупок на Solana и BSC, отправляющий Telegram уведомления при достижении 2x профита.

## Текущее состояние
✅ **Ready to Use** — Функционален, требуется настройка API ключей и адресов кошельков.

## Главная цель
Мониторить покупки токенов в двух блокчейнах (Solana и BSC) через Alchemy API и оповещать пользователя при достижении 2x прибыли.

## Структура проекта
```
crypto-tracker/
├── index.js             # Основной скрипт бота
├── config.js            # Конфигурация параметров (интервалы, профит)
├── package.json         # Зависимости Node.js
├── .env                 # Переменные окружения (API ключи, адреса кошельков)
└── tracker-data.json    # Сохраняемые данные о мониторимых токенах
```

## Технологии
- **Node.js** (JavaScript ES Modules)
- **Alchemy API** (мониторинг блокчейна)
- **DexScreener API** (цены токенов)
- **Solana Web3.js** (работа с Solana)
- **Telegram Bot API** (уведомления)
- **dotenv** (управление переменными окружения)

## Как это работает
1. Мониторит кошельки (Solana и BSC) через Alchemy API
2. Каждые 60 секунд проверяет цены выбранных токенов
3. Когда цена достигает 2x от цены покупки → отправляет Telegram уведомление
4. Сохраняет состояние в `tracker-data.json`

## Требуемые настройки
Создать файл `.env`:
```
ALCHEMY_SOLANA_URL=https://solana-mainnet.g.alchemy.com/v2/YOUR_KEY
ALCHEMY_BSC_URL=https://bsc-mainnet.g.alchemy.com/v2/YOUR_KEY
SOLANA_WALLET=your_solana_wallet_address
BSC_WALLET=your_bsc_wallet_address
TELEGRAM_BOT_TOKEN=your_telegram_bot_token
TELEGRAM_CHAT_ID=your_chat_id
```

## Команды
```bash
npm install              # Установка зависимостей
npm start               # Запуск трекера
```

## Конфигурация (config.js)
- **checkInterval**: 60000 мс (как часто проверять цены)
- **profitMultiplier**: 2.0 (целевой профит: 2x)
- Можно изменять эти значения

## Структура tracker-data.json
Сохраняет информацию о мониторимых транзакциях:
```json
{
  "transactions": [
    {
      "token": "contract_address",
      "buyPrice": 0.0001,
      "buyTime": "2026-03-21T10:00:00Z",
      "fdv": 500000,
      "notified": false
    }
  ]
}
```

## Важные файлы для редактирования
- **.env** — API ключи и адреса (ГЛАВНОЕ)
- **config.js** — интервалы проверки и уровень прибыльности
- **index.js** — основная логика мониторинга

## Текущие ограничения
- Требуется интернет соединение
- Alchemy API может иметь rate limits
- Необходимы валидные API ключи для работы
