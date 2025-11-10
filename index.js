// index.js - Bot de controle de gastos (Telegram + SQLite)
const TelegramBot = require('node-telegram-bot-api');
const sqlite3 = require('sqlite3').verbose();

// 👉 Coloque o token do seu bot aqui
const token = '8588931183:AAEaJMfEeToR9rsrLkyFqQKdoJduujcXcSU';

// Cria bot (modo polling = recebe mensagens automaticamente)
const bot = new TelegramBot(token, { polling: true });

// Banco de dados local
const db = new sqlite3.Database('./gastos.db');
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS lancamentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user INTEGER,
    tipo TEXT,
    valor REAL,
    categoria TEXT,
    descricao TEXT,
    data TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`);
});

// Função pra adicionar lançamento
function addLancamento(user, tipo, valor, categoria, descricao, chatId) {
  db.run(
    `INSERT INTO lancamentos (user, tipo, valor, categoria, descricao) VALUES (?,?,?,?,?)`,
    [user, tipo, valor, categoria, descricao],
    err => {
      if (err) bot.sendMessage(chatId, '❌ Erro ao registrar.');
      else bot.sendMessage(chatId, `✅ ${tipo} de R$${valor.toFixed(2)} registrado em "${categoria}".`);
    }
  );
}

// Comandos
bot.onText(/\/start/, msg => {
  bot.sendMessage(msg.chat.id, `👋 Olá, ${msg.from.first_name}!  
Sou seu bot de controle financeiro.

Use os comandos:
💸 /gasto valor categoria descricao
💰 /receita valor categoria descricao
📊 /saldo
🧾 /relatorio
`);
});

// Registrar gasto
bot.onText(/\/gasto (.+)/, (msg, match) => {
  const args = match[1].split(' ');
  const valor = parseFloat(args[0].replace(',', '.'));
  if (isNaN(valor)) return bot.sendMessage(msg.chat.id, 'Informe o valor corretamente. Ex: /gasto 45 mercado');

  const categoria = args[1] || 'outros';
  const descricao = args.slice(2).join(' ') || '';
  addLancamento(msg.from.id, 'gasto', valor, categoria, descricao, msg.chat.id);
});

// Registrar receita
bot.onText(/\/receita (.+)/, (msg, match) => {
  const args = match[1].split(' ');
  const valor = parseFloat(args[0].replace(',', '.'));
  if (isNaN(valor)) return bot.sendMessage(msg.chat.id, 'Informe o valor corretamente. Ex: /receita 2000 salario');

  const categoria = args[1] || 'outros';
  const descricao = args.slice(2).join(' ') || '';
  addLancamento(msg.from.id, 'receita', valor, categoria, descricao, msg.chat.id);
});

// Mostrar saldo
bot.onText(/\/saldo/, msg => {
  const id = msg.from.id;
  db.get(`
    SELECT 
      (IFNULL((SELECT SUM(valor) FROM lancamentos WHERE user=? AND tipo='receita'),0) -
       IFNULL((SELECT SUM(valor) FROM lancamentos WHERE user=? AND tipo='gasto'),0)) AS saldo
  `, [id, id], (err, row) => {
    if (err) return bot.sendMessage(msg.chat.id, 'Erro ao calcular saldo.');
    const saldo = row?.saldo || 0;
    bot.sendMessage(msg.chat.id, `💰 Seu saldo atual é R$${saldo.toFixed(2)}.`);
  });
});

// Relatório por categoria
bot.onText(/\/relatorio/, msg => {
  const id = msg.from.id;
  db.all(`
    SELECT categoria, tipo, SUM(valor) as total
    FROM lancamentos
    WHERE user=?
    GROUP BY categoria, tipo
  `, [id], (err, rows) => {
    if (err || !rows.length) return bot.sendMessage(msg.chat.id, 'Nenhum lançamento encontrado.');
    let texto = '📊 *Resumo por categoria:*\n';
    rows.forEach(r => {
      texto += `• ${r.categoria} (${r.tipo}): R$${r.total.toFixed(2)}\n`;
    });
    bot.sendMessage(msg.chat.id, texto, { parse_mode: 'Markdown' });
  });
});
