/* eslint-disable */
const http = require('https');

function queryStockfish(fen) {
  const url = `https://stockfish.online/api/s/v2.php?fen=${encodeURIComponent(fen)}&depth=5`;
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });
}

async function test() {
  // Black to move, Black is winning, no check
  const blackWinningNoCheck = 'k7/8/8/8/8/3q4/8/K7 b - - 0 1';
  console.log('Querying Black winning no check (Black to move)...');
  const res = await queryStockfish(blackWinningNoCheck);
  console.log('Res:', res);
}

test();
