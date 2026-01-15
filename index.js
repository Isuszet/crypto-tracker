import { Connection, PublicKey } from '@solana/web3.js';
import { TOKEN_PROGRAM_ID } from '@solana/spl-token';
import TelegramBot from 'node-telegram-bot-api';
import fetch from 'node-fetch';
import fs from 'fs/promises';
import { config } from './config.js';

// Инициализация
const solanaConnection = config.solanaWallet ? new Connection(config.alchemySolanaUrl, 'confirmed') : null;
const bot = new TelegramBot(config.telegramBotToken, { polling: false });

// База данных токенов
const trackedTokens = new Map();
// Структура: { 
//   key: `${chain}-${tokenAddress}`,
//   value: { chain, buyPrice, totalAmount, symbol, notified, firstBuyTime, tokenAddress, lastUpdated }
// }

// ============ DATA PERSISTENCE ============
async function saveData() {
  try {
    const data = {
      trackedTokens: Array.from(trackedTokens.entries()),
      lastSaved: new Date().toISOString()
    };
    await fs.writeFile(config.dataFile, JSON.stringify(data, null, 2));
    console.log('💾 Данные сохранены');
  } catch (error) {
    console.error('❌ Ошибка сохранения:', error.message);
  }
}

async function loadData() {
  try {
    const data = JSON.parse(await fs.readFile(config.dataFile, 'utf-8'));
    
    // Восстанавливаем trackedTokens
    for (const [key, value] of data.trackedTokens) {
      trackedTokens.set(key, value);
    }
    
    console.log(`💾 Загружено ${trackedTokens.size} токенов из сохранённых данных`);
    return true;
  } catch (error) {
    console.log('💾 Нет сохранённых данных, начинаю с чистого листа');
    return false;
  }
}

// Автосохранение каждые 5 минут
setInterval(saveData, 300000);

// ============ TELEGRAM ============
async function sendTelegramMessage(message) {
  try {
    await bot.sendMessage(config.telegramChatId, message, { parse_mode: 'Markdown' });
    console.log('✅ Telegram: отправлено');
  } catch (error) {
    console.error('❌ Telegram ошибка:', error.message);
  }
}

// ============ DEXSCREENER API ============
async function getTokenPrice(tokenAddress, chain = 'solana') {
  try {
    const response = await fetch(
      `https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`
    );
    
    if (!response.ok) return null;
    const data = await response.json();
    
    if (!data.pairs || data.pairs.length === 0) return null;
    
    const chainPairs = data.pairs.filter(p => p.chainId === chain);
    if (chainPairs.length === 0) return null;
    
    const bestPair = chainPairs.sort((a, b) => 
      (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0)
    )[0];
    
    return {
      price: parseFloat(bestPair.priceUsd),
      symbol: bestPair.baseToken.symbol,
      liquidity: bestPair.liquidity?.usd || 0
    };
  } catch (error) {
    console.error(`❌ DexScreener ошибка:`, error.message);
    return null;
  }
}

// ============ GET SOL PRICE IN USD ============
async function getSOLPriceUSD() {
  try {
    // Используем CoinGecko API для получения цены SOL
    const response = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd');
    const data = await response.json();
    return data.solana?.usd || 0;
  } catch (error) {
    // Fallback: используем DexScreener для пары SOL/USDC или SOL/USDT
    try {
      const response = await fetch('https://api.dexscreener.com/latest/dex/search?q=SOL');
      const data = await response.json();
      if (data.pairs && data.pairs.length > 0) {
        const solPair = data.pairs.find(p => p.baseToken.symbol === 'SOL' && p.chainId === 'solana');
        if (solPair) return parseFloat(solPair.priceUsd) || 0;
      }
    } catch (e) {}
    return 0;
  }
}

// ============ SCAN CURRENT WALLET BALANCES ============
async function scanWalletBalances() {
  console.log('🔍 Сканирую текущие балансы кошельков...\n');
  
  let newTokensFound = 0;
  
  // Сканируем Solana
  if (config.solanaWallet && solanaConnection) {
    try {
      const pubKey = new PublicKey(config.solanaWallet);
      const tokenAccounts = await solanaConnection.getParsedTokenAccountsByOwner(pubKey, {
        programId: TOKEN_PROGRAM_ID
      });
      
      console.log(`📊 SOL: найдено ${tokenAccounts.value.length} токенов в кошельке`);
      
      for (const { account } of tokenAccounts.value) {
        const tokenAddress = account.data.parsed.info.mint;
        const amount = account.data.parsed.info.tokenAmount.uiAmount;
        
        if (amount <= 0) continue;
        
        const key = `solana-${tokenAddress}`;
        
        // Получаем текущую цену
        const priceData = await getTokenPrice(tokenAddress, 'solana');
        
        if (!priceData || priceData.price <= 0) continue;
        
        const totalValue = priceData.price * amount;
        
        // Фильтрация: пропускаем токены с стоимостью меньше минимальной
        if (totalValue < config.minTokenValue) {
          console.log(`  ⏭️  ${priceData.symbol}: пропущен (${totalValue.toFixed(2)} < ${config.minTokenValue})`);
          continue;
        }
        
        // Если токен уже отслеживается, обновляем только баланс
        if (trackedTokens.has(key)) {
          const existing = trackedTokens.get(key);
          existing.totalAmount = amount;
          existing.lastUpdated = new Date();
          trackedTokens.set(key, existing);
          continue;
        }
        
        // Новый токен - пытаемся найти реальную цену входа из последней транзакции покупки
        let entryPrice = priceData.price; // Fallback: текущая цена
        
        try {
          // Ищем последнюю транзакцию, где был получен этот токен
          const pubKey = new PublicKey(config.solanaWallet);
          const signatures = await solanaConnection.getSignaturesForAddress(pubKey, {
            limit: 500 // Проверяем последние 500 транзакций
          });
          
          for (const sig of signatures) {
            try {
              const tx = await solanaConnection.getParsedTransaction(sig.signature, {
                maxSupportedTransactionVersion: 0
              });
              
              if (!tx || !tx.meta || tx.meta.err) continue;
              
              const preBalances = tx.meta.preTokenBalances || [];
              const postBalances = tx.meta.postTokenBalances || [];
              const preSolBalance = tx.meta.preBalances[0] || 0;
              const postSolBalance = tx.meta.postBalances[0] || 0;
              
              // Ищем эту транзакцию покупки
              for (const post of postBalances) {
                if (post.mint === tokenAddress) {
                  const pre = preBalances.find(p => 
                    p.accountIndex === post.accountIndex && 
                    p.mint === post.mint
                  );
                  
                  const preAmount = parseFloat(pre?.uiTokenAmount?.uiAmount || 0);
                  const postAmount = parseFloat(post.uiTokenAmount.uiAmount);
                  
                  if (postAmount > preAmount) {
                    const solSpent = (preSolBalance - postSolBalance) / 1e9;
                    const tokensReceived = postAmount - preAmount;
                    
                    if (solSpent > 0 && tokensReceived > 0) {
                      const solPriceUSD = await getSOLPriceUSD();
                      if (solPriceUSD > 0) {
                        // Используем цену из этой транзакции (взвешенная средняя если несколько покупок)
                        const txPrice = (solSpent * solPriceUSD) / tokensReceived;
                        // Используем последнюю найденную транзакцию (самую свежую)
                        if (!entryPrice || entryPrice === priceData.price) {
                          entryPrice = txPrice;
                          console.log(`  💰 Найдена цена входа из транзакции: ${entryPrice.toFixed(8)} USD (${solSpent.toFixed(4)} SOL за ${tokensReceived.toFixed(4)} токенов)`);
                        }
                      }
                    }
                  }
                }
              }
            } catch (txError) {
              // Пропускаем ошибки
            }
          }
        } catch (error) {
          console.log(`  ⚠️  Не удалось найти цену входа из транзакций, используется текущая цена`);
        }
        
        trackedTokens.set(key, {
          chain: 'Solana',
          buyPrice: entryPrice,
          totalAmount: amount,
          symbol: priceData.symbol,
          notified: false,
          firstBuyTime: new Date(),
          tokenAddress: tokenAddress,
          lastUpdated: new Date()
        });
        
        newTokensFound++;
        console.log(`  🆕 ${priceData.symbol}: ${amount.toFixed(4)} (${totalValue.toFixed(2)}) - цена входа: ${entryPrice.toFixed(8)}`);
      }
    } catch (error) {
      console.error('❌ SOL сканирование:', error.message);
    }
  }
  
  // Сканируем BSC
  if (config.bscWallet) {
    try {
      const response = await fetch(config.alchemyBscUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'alchemy_getTokenBalances',
          params: [config.bscWallet]
        })
      });
      
      const data = await response.json();
      const balances = data.result?.tokenBalances || [];
      
      console.log(`📊 BSC: найдено ${balances.length} токенов в кошельке`);
      
      for (const balance of balances) {
        const tokenAddress = balance.contractAddress.toLowerCase();
        const amount = parseInt(balance.tokenBalance, 16) / 1e18;
        
        if (amount <= 0) continue;
        
        const key = `bsc-${tokenAddress}`;
        
        // Получаем текущую цену
        const priceData = await getTokenPrice(tokenAddress, 'bsc');
        
        if (!priceData || priceData.price <= 0) continue;
        
        const totalValue = priceData.price * amount;
        
        // Фильтрация: пропускаем токены с стоимостью меньше минимальной
        if (totalValue < config.minTokenValue) {
          console.log(`  ⏭️  ${priceData.symbol}: пропущен (${totalValue.toFixed(2)} < ${config.minTokenValue})`);
          continue;
        }
        
        // Если токен уже отслеживается, обновляем только баланс
        if (trackedTokens.has(key)) {
          const existing = trackedTokens.get(key);
          existing.totalAmount = amount;
          existing.lastUpdated = new Date();
          trackedTokens.set(key, existing);
          continue;
        }
        
        // Новый токен - используем текущую цену как цену входа (для BSC расчет из транзакций сложнее)
        trackedTokens.set(key, {
          chain: 'BSC',
          buyPrice: priceData.price,
          totalAmount: amount,
          symbol: priceData.symbol,
          notified: false,
          firstBuyTime: new Date(),
          tokenAddress: tokenAddress,
          lastUpdated: new Date()
        });
        
        newTokensFound++;
        console.log(`  🆕 ${priceData.symbol}: ${amount.toFixed(4)} (${totalValue.toFixed(2)}) - цена входа: ${priceData.price.toFixed(8)}`);
      }
    } catch (error) {
      console.error('❌ BSC сканирование:', error.message);
    }
  }
  
  console.log(`\n✅ Сканирование завершено: найдено ${newTokensFound} новых токенов\n`);
  await saveData();
  
  return newTokensFound;
}

// ============ CHECK RECENT TRANSACTIONS (last 12 hours) ============
async function checkRecentTransactions() {
  console.log(`🔍 Проверяю транзакции за последние ${config.recentTransactionsHours} часов...\n`);
  
  const hoursAgo = Date.now() - (config.recentTransactionsHours * 60 * 60 * 1000);
  let newTokensFromTransactions = 0;
  
  // Проверяем Solana
  if (config.solanaWallet && solanaConnection) {
    try {
      const pubKey = new PublicKey(config.solanaWallet);
      const signatures = await solanaConnection.getSignaturesForAddress(pubKey, {
        limit: 1000 // Максимум для поиска транзакций за 12 часов
      });
      
      console.log(`📊 SOL: найдено ${signatures.length} транзакций`);
      
      const recentSignatures = signatures.filter(sig => {
        const txTime = sig.blockTime ? sig.blockTime * 1000 : 0;
        return txTime >= hoursAgo;
      });
      
      console.log(`📊 SOL: ${recentSignatures.length} транзакций за последние ${config.recentTransactionsHours} часов`);
      
      for (const sig of recentSignatures) {
        try {
          const tx = await solanaConnection.getParsedTransaction(sig.signature, {
            maxSupportedTransactionVersion: 0
          });
          
          if (!tx || !tx.meta || tx.meta.err) continue;
          
          const preBalances = tx.meta.preTokenBalances || [];
          const postBalances = tx.meta.postTokenBalances || [];
          
          for (const post of postBalances) {
            const pre = preBalances.find(p => 
              p.accountIndex === post.accountIndex && 
              p.mint === post.mint
            );
            
            const preAmount = parseFloat(pre?.uiTokenAmount?.uiAmount || 0);
            const postAmount = parseFloat(post.uiTokenAmount.uiAmount);
            
            if (postAmount > preAmount) {
              const tokenAddress = post.mint;
              const key = `solana-${tokenAddress}`;
              
              // Если токен уже отслеживается, пропускаем
              if (trackedTokens.has(key)) continue;
              
              // Новый токен из транзакции - анализируем транзакцию для реальной цены входа
              const priceData = await getTokenPrice(tokenAddress, 'solana');
              
              if (priceData && priceData.price > 0) {
                const totalValue = priceData.price * postAmount;
                
                if (totalValue < config.minTokenValue) continue;
                
                // Пытаемся получить реальную цену из транзакции
                let entryPrice = priceData.price;
                try {
                  const tx = await solanaConnection.getParsedTransaction(sig.signature, {
                    maxSupportedTransactionVersion: 0
                  });
                  
                  if (tx && tx.meta) {
                    const preSolBalance = tx.meta.preBalances[0] || 0;
                    const postSolBalance = tx.meta.postBalances[0] || 0;
                    const solSpent = (preSolBalance - postSolBalance) / 1e9;
                    const tokensReceived = postAmount;
                    
                    if (solSpent > 0 && tokensReceived > 0) {
                      const solPriceUSD = await getSOLPriceUSD();
                      if (solPriceUSD > 0) {
                        entryPrice = (solSpent * solPriceUSD) / tokensReceived;
                        console.log(`  💰 Цена входа из транзакции: ${entryPrice.toFixed(8)} USD (потрачено ${solSpent.toFixed(4)} SOL)`);
                      }
                    }
                  }
                } catch (e) {
                  // Используем текущую цену если не удалось рассчитать
                }
                
                trackedTokens.set(key, {
                  chain: 'Solana',
                  buyPrice: entryPrice,
                  totalAmount: postAmount,
                  symbol: priceData.symbol,
                  notified: false,
                  firstBuyTime: new Date(sig.blockTime * 1000),
                  tokenAddress: tokenAddress,
                  lastUpdated: new Date()
                });
                
                newTokensFromTransactions++;
                console.log(`  🆕 SOL: ${priceData.symbol} найден в транзакции`);
              }
            }
          }
        } catch (txError) {
          // Пропускаем ошибки отдельных транзакций
        }
      }
    } catch (error) {
      console.error('❌ SOL проверка транзакций:', error.message);
    }
  }
  
  // Проверяем BSC
  if (config.bscWallet) {
    try {
      // Получаем текущий блок
      const blockResponse = await fetch(config.alchemyBscUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'eth_blockNumber',
          params: []
        })
      });
      
      const blockData = await blockResponse.json();
      const currentBlock = parseInt(blockData.result, 16);
      
      // Примерно 3 секунды на блок в BSC, вычисляем сколько блоков назад
      const blocksPerHour = 1200; // 3600 секунд / 3 секунды на блок
      const blocksAgo = config.recentTransactionsHours * blocksPerHour;
      const fromBlock = Math.max(0, currentBlock - blocksAgo);
      
      console.log(`📊 BSC: проверяю блоки с ${fromBlock} по ${currentBlock}`);
      
      const logsResponse = await fetch(config.alchemyBscUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'eth_getLogs',
          params: [{
            fromBlock: `0x${fromBlock.toString(16)}`,
            toBlock: `0x${currentBlock.toString(16)}`,
            topics: [
              '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
              null,
              `0x000000000000000000000000${config.bscWallet.slice(2).toLowerCase()}`
            ]
          }]
        })
      });
      
      const logsData = await logsResponse.json();
      
      if (logsData.result && logsData.result.length > 0) {
        console.log(`📊 BSC: найдено ${logsData.result.length} Transfer событий`);
        
        for (const log of logsData.result) {
          const tokenAddress = log.address.toLowerCase();
          const key = `bsc-${tokenAddress}`;
          const amount = parseInt(log.data, 16) / 1e18;
          
          if (amount <= 0) continue;
          if (trackedTokens.has(key)) continue;
          
          const priceData = await getTokenPrice(tokenAddress, 'bsc');
          
          if (priceData && priceData.price > 0) {
            const totalValue = priceData.price * amount;
            
            if (totalValue < config.minTokenValue) continue;
            
            trackedTokens.set(key, {
              chain: 'BSC',
              buyPrice: priceData.price,
              totalAmount: amount,
              symbol: priceData.symbol,
              notified: false,
              firstBuyTime: new Date(),
              tokenAddress: tokenAddress,
              lastUpdated: new Date()
            });
            
            newTokensFromTransactions++;
            console.log(`  🆕 BSC: ${priceData.symbol} найден в транзакции`);
          }
        }
      }
    } catch (error) {
      console.error('❌ BSC проверка транзакций:', error.message);
    }
  }
  
  console.log(`\n✅ Проверка транзакций завершена: найдено ${newTokensFromTransactions} новых токенов\n`);
  await saveData();
  
  return newTokensFromTransactions;
}

// ============ PRICE CHECKING ============
async function checkPrices() {
  if (trackedTokens.size === 0) return;
  
  console.log(`📊 Проверяю ${trackedTokens.size} токенов...`);
  
  const tokensToRemove = [];
  
  for (const [key, data] of trackedTokens.entries()) {
    if (data.notified) continue;
    
    const [chain, tokenAddress] = key.split('-');
    const currentPriceData = await getTokenPrice(tokenAddress, chain);
    
    if (!currentPriceData) {
      console.log(`  [${data.chain}] ${data.symbol}: цена недоступна`);
      continue;
    }
    
    const currentPrice = currentPriceData.price;
    const targetPrice = data.buyPrice * config.profitMultiplier;
    const profitPercent = ((currentPrice / data.buyPrice - 1) * 100).toFixed(2);
    const currentValue = currentPrice * data.totalAmount;
    
    // Фильтрация: удаляем токены, стоимость которых упала ниже минимума
    if (currentValue < config.minTokenValue) {
      console.log(`  ❌ [${data.chain}] ${data.symbol}: удалён (${currentValue.toFixed(2)} < ${config.minTokenValue})`);
      tokensToRemove.push(key);
      continue;
    }
    
    console.log(`  [${data.chain}] ${data.symbol}: ${currentPrice.toFixed(8)} (${profitPercent}%) = ${currentValue.toFixed(2)}`);
    
    if (currentPrice >= targetPrice) {
      const profit = (currentPrice - data.buyPrice) * data.totalAmount;
      
      const message = `
🎉 *${config.profitMultiplier}X ДОСТИГНУТ!* 🎉

💎 Токен: \`${data.symbol}\`
🔗 Chain: *${data.chain}*
📈 Цена входа: ${data.buyPrice.toFixed(8)}
💰 Текущая цена: ${currentPrice.toFixed(8)}
📊 Рост: *${profitPercent}%*
💵 Профит: *${profit.toFixed(2)}*
💼 Текущая стоимость: ${currentValue.toFixed(2)}

🚀 Время фиксировать прибыль!
      `;
      
      await sendTelegramMessage(message);
      
      data.notified = true;
      trackedTokens.set(key, data);
      await saveData();
      
      console.log(`🎉 ${config.profitMultiplier}x: ${data.symbol} на ${data.chain}!`);
    }
  }
  
  // Удаляем токены, стоимость которых упала ниже минимума
  if (tokensToRemove.length > 0) {
    for (const key of tokensToRemove) {
      trackedTokens.delete(key);
    }
    await saveData();
    console.log(`  🗑️  Удалено ${tokensToRemove.length} токенов с низкой стоимостью`);
  }
}

// ============ MAIN ============
async function main() {
  console.log('🚀 Crypto 2x Tracker - Alchemy Edition');
  console.log('========================================');
  
  const chains = [];
  if (config.solanaWallet) chains.push('Solana');
  if (config.bscWallet) chains.push('BSC');
  
  if (chains.length === 0) {
    console.error('❌ Не указаны кошельки в .env файле!');
    process.exit(1);
  }
  
  console.log(`📍 Отслеживаемые сети: ${chains.join(', ')}`);
  console.log(`⏱️  Проверка цен: каждые ${config.checkInterval / 1000}s`);
  console.log(`🎯 Цель: ${config.profitMultiplier}x`);
  console.log(`💰 Минимум: ${config.minTokenValue}$`);
  console.log('========================================\n');
  
  // Загружаем сохранённые данные
  await loadData();
  
  await sendTelegramMessage(
    `🤖 *Crypto ${config.profitMultiplier}x Tracker запущен!*\n\n` +
    `📍 Отслеживаю: ${chains.join(', ')}\n` +
    `🎯 Цель: ${config.profitMultiplier}x 🚀\n\n` +
    `Проверяю кошельки и транзакции...`
  );
  
  // 1. Проверяем текущие балансы кошельков
  const newTokensFromBalances = await scanWalletBalances();
  
  // 2. Проверяем транзакции за последние 12 часов
  const newTokensFromTransactions = await checkRecentTransactions();
  
  const totalNewTokens = newTokensFromBalances + newTokensFromTransactions;
  
  if (totalNewTokens > 0) {
    await sendTelegramMessage(
      `🔍 *Проверка завершена*\n\n` +
      `🆕 Найдено новых токенов: ${totalNewTokens}\n` +
      `📊 Всего отслеживается: ${trackedTokens.size}\n\n` +
      `Начинаю мониторинг для ${config.profitMultiplier}x! 🚀`
    );
  } else {
    await sendTelegramMessage(
      `🔍 *Проверка завершена*\n\n` +
      `Новых токенов не найдено\n` +
      `📊 Отслеживается: ${trackedTokens.size} токенов`
    );
  }
  
  // Периодическая проверка цен
  setInterval(checkPrices, config.checkInterval);
  
  // Первая проверка цен сразу
  setTimeout(checkPrices, 5000);
  
  console.log('✅ Бот запущен и работает!\n');
}

// Обработка ошибок
process.on('unhandledRejection', (error) => {
  console.error('💥 Ошибка:', error);
});

process.on('SIGINT', async () => {
  console.log('\n👋 Выключаю бота...');
  await saveData();
  await sendTelegramMessage('🛑 *Crypto Tracker остановлен*');
  process.exit(0);
});

// Запуск
main().catch(console.error);
