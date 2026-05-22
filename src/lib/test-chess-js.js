/* eslint-disable */
const { Chess } = require('chess.js');

const chess = new Chess();
console.log('isAttacked function exists:', typeof chess.isAttacked === 'function');
console.log('isAttacked properties:', chess.isAttacked);

// Let's test checking if e4 is attacked by Black ('b') after 1. e4
chess.move('e4');
console.log('e4 attacked by black:', chess.isAttacked('e4', 'b')); // Expected false
chess.move('d5');
console.log('e4 attacked by black:', chess.isAttacked('e4', 'b')); // Expected true (d5 pawn attacks e4)
