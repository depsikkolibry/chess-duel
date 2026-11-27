'use strict';

/* =========================================================
   ГЛИФЫ (используем «залитые» фигуры для обоих цветов,
   а цвет задаём через CSS — кросс-платформенно и красиво)
   ========================================================= */
const GLYPHS = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };

/* =========================================================
   ШАХМАТНЫЙ ДВИЖОК
   ========================================================= */
class Chess {
  constructor() { this.reset(); }

  reset() {
    this.board = [
      ['bR','bN','bB','bQ','bK','bB','bN','bR'],
      ['bP','bP','bP','bP','bP','bP','bP','bP'],
      [null,null,null,null,null,null,null,null],
      [null,null,null,null,null,null,null,null],
      [null,null,null,null,null,null,null,null],
      [null,null,null,null,null,null,null,null],
      ['wP','wP','wP','wP','wP','wP','wP','wP'],
      ['wR','wN','wB','wQ','wK','wB','wN','wR'],
    ];
    this.turn = 'w';
    this.castling = { wK: true, wQ: true, bK: true, bQ: true };
    this.enPassant = null;
    this.halfmove = 0;
    this.fullmove = 1;
    this.history = [];
  }

  inBounds(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }
  getPiece(r, c) { return this.inBounds(r, c) ? this.board[r][c] : null; }
  opponent(color) { return color === 'w' ? 'b' : 'w'; }

  /* Псевдолегальные ходы (без проверки шаха) */
  pseudoMoves(r, c) {
    const piece = this.board[r][c];
    if (!piece) return [];
    const color = piece[0], type = piece[1];
    const enemy = this.opponent(color);
    const moves = [];
    const push = (tr, tc, opts = {}) => {
      if (!this.inBounds(tr, tc)) return false;
      const target = this.board[tr][tc];
      if (target && target[0] === color) return false;
      moves.push({ from: [r, c], to: [tr, tc], ...opts });
      return !target;
    };

    if (type === 'P') {
      const dir = color === 'w' ? -1 : 1;
      const startRow = color === 'w' ? 6 : 1;
      const promoRow = color === 'w' ? 0 : 7;

      if (this.inBounds(r + dir, c) && !this.board[r + dir][c]) {
        moves.push({ from: [r, c], to: [r + dir, c], promotion: r + dir === promoRow });
        if (r === startRow && !this.board[r + 2 * dir][c]) {
          moves.push({ from: [r, c], to: [r + 2 * dir, c], double: true });
        }
      }
      for (const dc of [-1, 1]) {
        const tr = r + dir, tc = c + dc;
        if (!this.inBounds(tr, tc)) continue;
        const target = this.board[tr][tc];
        if (target && target[0] === enemy) {
          moves.push({ from: [r, c], to: [tr, tc], capture: true, promotion: tr === promoRow });
        }
        if (!target && this.enPassant && this.enPassant[0] === tr && this.enPassant[1] === tc) {
          moves.push({ from: [r, c], to: [tr, tc], capture: true, enPassant: true });
        }
      }
    } else if (type === 'N') {
      for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) push(r + dr, c + dc);
    } else if (type === 'K') {
      for (const [dr, dc] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) push(r + dr, c + dc);
      const rank = color === 'w' ? 7 : 0;
      if (r === rank && c === 4 && !this.isAttacked(this.board, r, c, enemy)) {
        const kRight = color === 'w' ? this.castling.wK : this.castling.bK;
        if (kRight && !this.board[rank][5] && !this.board[rank][6] && this.board[rank][7] === color + 'R') {
          if (!this.isAttacked(this.board, rank, 5, enemy) && !this.isAttacked(this.board, rank, 6, enemy)) {
            moves.push({ from: [r, c], to: [rank, 6], castle: 'K' });
          }
        }
        const qRight = color === 'w' ? this.castling.wQ : this.castling.bQ;
        if (qRight && !this.board[rank][3] && !this.board[rank][2] && !this.board[rank][1] && this.board[rank][0] === color + 'R') {
          if (!this.isAttacked(this.board, rank, 3, enemy) && !this.isAttacked(this.board, rank, 2, enemy)) {
            moves.push({ from: [r, c], to: [rank, 2], castle: 'Q' });
          }
        }
      }
    } else {
      const dirs = [];
      if (type === 'R' || type === 'Q') dirs.push([-1,0],[1,0],[0,-1],[0,1]);
      if (type === 'B' || type === 'Q') dirs.push([-1,-1],[-1,1],[1,-1],[1,1]);
      for (const [dr, dc] of dirs) {
        let tr = r + dr, tc = c + dc;
        while (this.inBounds(tr, tc)) {
          const target = this.board[tr][tc];
          if (!target) moves.push({ from: [r, c], to: [tr, tc] });
          else {
            if (target[0] === enemy) moves.push({ from: [r, c], to: [tr, tc], capture: true });
            break;
          }
          tr += dr; tc += dc;
        }
      }
    }
    return moves;
  }

  isAttacked(board, r, c, byColor) {
    // Пешки
    const pawnRow = byColor === 'w' ? r + 1 : r - 1;
    for (const dc of [-1, 1]) {
      if (this.getPiece(pawnRow, c + dc) === byColor + 'P') return true;
    }
    // Кони
    for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
      if (this.getPiece(r + dr, c + dc) === byColor + 'N') return true;
    }
    // Король
    for (const [dr, dc] of [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]) {
      if (this.getPiece(r + dr, c + dc) === byColor + 'K') return true;
    }
    // Слоны / ферзи
    for (const [dr, dc] of [[-1,-1],[-1,1],[1,-1],[1,1]]) {
      let tr = r + dr, tc = c + dc;
      while (this.inBounds(tr, tc)) {
        const p = this.getPiece(tr, tc);
        if (p) {
          if (p[0] === byColor && (p[1] === 'B' || p[1] === 'Q')) return true;
          break;
        }
        tr += dr; tc += dc;
      }
    }
    // Ладьи / ферзи
    for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      let tr = r + dr, tc = c + dc;
      while (this.inBounds(tr, tc)) {
        const p = this.getPiece(tr, tc);
        if (p) {
          if (p[0] === byColor && (p[1] === 'R' || p[1] === 'Q')) return true;
          break;
        }
        tr += dr; tc += dc;
      }
    }
    return false;
  }

  findKing(board, color) {
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++)
        if (board[r][c] === color + 'K') return [r, c];
    return null;
  }

  isInCheck(board, color) {
    const k = this.findKing(board, color);
    if (!k) return false;
    return this.isAttacked(board, k[0], k[1], this.opponent(color));
  }

  applyToBoard(board, move) {
    const [fr, fc] = move.from, [tr, tc] = move.to;
    const piece = board[fr][fc];
    const color = piece[0];
    board[tr][tc] = move.promotion ? color + (move.promotionPiece || 'Q') : piece;
    board[fr][fc] = null;
    if (move.enPassant) board[fr][tc] = null;
    if (move.castle === 'K') { board[tr][5] = board[tr][7]; board[tr][7] = null; }
    else if (move.castle === 'Q') { board[tr][3] = board[tr][0]; board[tr][0] = null; }
  }

  legalMoves(r, c) {
    const piece = this.board[r][c];
    if (!piece || piece[0] !== this.turn) return [];
    return this.pseudoMoves(r, c).filter(move => {
      const test = this.board.map(row => [...row]);
      this.applyToBoard(test, move);
      return !this.isInCheck(test, this.turn);
    });
  }

  allLegalMoves(color = this.turn) {
    const moves = [];
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++)
        if (this.board[r][c] && this.board[r][c][0] === color)
          moves.push(...this.legalMoves(r, c));
    return moves;
  }

  notation(move) {
    const piece = this.board[move.from[0]][move.from[1]];
    const files = 'abcdefgh', ranks = '87654321';
    const from = files[move.from[1]] + ranks[move.from[0]];
    const to   = files[move.to[1]]   + ranks[move.to[0]];
    let n;
    if (move.castle) n = move.castle === 'K' ? 'O-O' : 'O-O-O';
    else {
      n = (piece[1] === 'P' ? '' : piece[1]) + from + (move.capture ? '×' : '–') + to;
      if (move.promotion) n += '=' + (move.promotionPiece || 'Q');
      if (move.enPassant) n += ' e.p.';
    }
    return n;
  }

  move(from, to, promotionPiece) {
    const legal = this.legalMoves(from[0], from[1]).filter(
      m => m.to[0] === to[0] && m.to[1] === to[1]
    );
    if (legal.length === 0) return null;
    const move = legal[0];
    if (move.promotion) move.promotionPiece = promotionPiece || 'Q';

    const snapshot = {
      board: this.board.map(r => [...r]),
      turn: this.turn,
      castling: { ...this.castling },
      enPassant: this.enPassant ? [...this.enPassant] : null,
      halfmove: this.halfmove,
      fullmove: this.fullmove,
    };
    const notation = this.notation(move);

    this.applyToBoard(this.board, move);

    // Права на рокировку
    if (this.board[to[0]][to[1]] === this.turn + 'K') {
      if (this.turn === 'w') { this.castling.wK = false; this.castling.wQ = false; }
      else                   { this.castling.bK = false; this.castling.bQ = false; }
    }
    const rookLoss = (r, c) => {
      if (r === 7 && c === 0) this.castling.wQ = false;
      if (r === 7 && c === 7) this.castling.wK = false;
      if (r === 0 && c === 0) this.castling.bQ = false;
      if (r === 0 && c === 7) this.castling.bK = false;
    };
    if (this.board[to[0]][to[1]] === this.turn + 'R') rookLoss(from[0], from[1]);
    rookLoss(to[0], to[1]);

    // Взятие на проходе
    this.enPassant = move.double ? [(from[0] + to[0]) / 2, to[1]] : null;

    // Счётчик 50 ходов
    if (this.board[to[0]][to[1]][1] === 'P' || move.capture) this.halfmove = 0;
    else this.halfmove++;
    if (this.turn === 'b') this.fullmove++;

    this.history.push({ move, snapshot, notation });
    this.turn = this.opponent(this.turn);

    return { move, notation };
  }

  undo() {
    if (!this.history.length) return false;
    const last = this.history.pop();
    this.board = last.snapshot.board;
    this.turn = last.snapshot.turn;
    this.castling = last.snapshot.castling;
    this.enPassant = last.snapshot.enPassant;
    this.halfmove = last.snapshot.halfmove;
    this.fullmove = last.snapshot.fullmove;
    return true;
  }

  isInsufficientMaterial() {
    const nonKing = [];
    for (const row of this.board)
      for (const p of row)
        if (p && p[1] !== 'K') nonKing.push(p);
    if (nonKing.length === 0) return true;
    if (nonKing.length === 1) return true;
    return false;
  }

  status() {
    const legal = this.allLegalMoves();
    const inCheck = this.isInCheck(this.board, this.turn);
    if (legal.length === 0) {
      return inCheck
        ? { type: 'checkmate', winner: this.opponent(this.turn) }
        : { type: 'stalemate' };
    }
    if (this.halfmove >= 100) return { type: 'draw', reason: '50 ходов' };
    if (this.isInsufficientMaterial()) return { type: 'draw', reason: 'недостаточно материала' };
    return inCheck ? { type: 'check' } : { type: 'playing' };
  }
}

/* =========================================================
   UI
   ========================================================= */
class ChessUI {
  constructor() {
    this.game = new Chess();
    this.selected = null;
    this.legalTargets = [];
    this.flipped = false;
    this.lastMove = null;
    this._animateMove = false;
    this._pendingPromotion = null;

    this.boardEl          = document.getElementById('board');
    this.movesListEl      = document.getElementById('movesList');
    this.statusEl         = document.getElementById('statusValue');
    this.turnEl           = document.getElementById('turnIndicator');
    this.capturedWhiteEl  = document.getElementById('capturedWhite');
    this.capturedBlackEl  = document.getElementById('capturedBlack');
    this.promotionOverlay = document.getElementById('promotionOverlay');
    this.promotionPiecesEl= document.getElementById('promotionPieces');

    document.getElementById('newGameBtn').addEventListener('click', () => this.newGame());
    document.getElementById('undoBtn').addEventListener('click', () => this.undo());
    document.getElementById('flipBtn').addEventListener('click', () => this.flip());

    this.updateAll();
  }

  sameSq(a, b) { return a[0] === b[0] && a[1] === b[1]; }

  newGame() {
    this.game.reset();
    this.selected = null;
    this.legalTargets = [];
    this.lastMove = null;
    this.updateAll();
  }

  undo() {
    if (this.game.undo()) {
      this.selected = null;
      this.legalTargets = [];
      this.lastMove = null;
      this.updateAll();
    }
  }

  flip() {
    this.flipped = !this.flipped;
    this.renderBoard();
  }

  onSquareClick(r, c) {
    const st = this.game.status();
    if (st.type === 'checkmate' || st.type === 'stalemate' || st.type === 'draw') return;

    // Если выбрана фигура и клик по легальной цели
    if (this.selected && this.legalTargets.some(t => t[0] === r && t[1] === c)) {
      this.executeMove(this.selected, [r, c]);
      return;
    }

    const piece = this.game.board[r][c];

    // Клик по своей фигуре — выбрать
    if (piece && piece[0] === this.game.turn) {
      if (this.selected && this.sameSq(this.selected, [r, c])) {
        // Повторный клик — снять выделение
        this.selected = null;
        this.legalTargets = [];
      } else {
        this.selected = [r, c];
        this.legalTargets = this.game.legalMoves(r, c).map(m => m.to);
      }
      this.renderBoard();
      return;
    }

    // Клик по пустому / чужому — снять выделение
    if (this.selected) {
      this.selected = null;
      this.legalTargets = [];
      this.renderBoard();
    }
  }

  executeMove(from, to) {
    const legal = this.game.legalMoves(from[0], from[1])
      .filter(m => m.to[0] === to[0] && m.to[1] === to[1]);
    if (!legal.length) return;
    const move = legal[0];

    if (move.promotion) {
      this.showPromotion(from, to);
      return;
    }

    this.game.move(from, to);
    this.selected = null;
    this.legalTargets = [];
    this.lastMove = { from, to };
    this._animateMove = true;
    this.updateAll();
  }

  showPromotion(from, to) {
    this._pendingPromotion = { from, to };
    const color = this.game.turn;
    this.promotionPiecesEl.innerHTML = '';
    for (const type of ['Q', 'R', 'B', 'N']) {
      const btn = document.createElement('button');
      btn.className = 'promotion-piece';
      btn.textContent = GLYPHS[type];
      btn.style.color = color === 'w' ? '#fafafa' : '#1a1a1a';
      btn.style.textShadow = color === 'w'
        ? '0 1px 0 #b0b0b0, 0 2px 4px rgba(0,0,0,0.5)'
        : '0 1px 0 #555, 0 2px 4px rgba(0,0,0,0.5)';
      btn.addEventListener('click', () => this.finishPromotion(type));
      this.promotionPiecesEl.appendChild(btn);
    }
    this.promotionOverlay.classList.add('visible');
  }

  finishPromotion(type) {
    const p = this._pendingPromotion;
    if (!p) return;
    this.promotionOverlay.classList.remove('visible');
    this.game.move(p.from, p.to, type);
    this.selected = null;
    this.legalTargets = [];
    this.lastMove = { from: p.from, to: p.to };
    this._animateMove = true;
    this._pendingPromotion = null;
    this.updateAll();
  }

  renderBoard() {
    const frag = document.createDocumentFragment();
    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) {
        const r = this.flipped ? 7 - vr : vr;
        const c = this.flipped ? 7 - vc : vc;
        const sq = document.createElement('div');
        sq.className = 'square ' + ((r + c) % 2 === 0 ? 'light' : 'dark');
        sq.dataset.r = r;
        sq.dataset.c = c;

        if (this.selected && this.sameSq(this.selected, [r, c])) sq.classList.add('selected');
        if (this.lastMove &&
            (this.sameSq(this.lastMove.from, [r, c]) || this.sameSq(this.lastMove.to, [r, c]))) {
          sq.classList.add('last-move');
        }
        if (this.legalTargets.some(t => t[0] === r && t[1] === c)) {
          sq.classList.add(this.game.board[r][c] ? 'capture-target' : 'move-target');
        }

        const piece = this.game.board[r][c];
        if (piece) {
          const el = document.createElement('span');
          el.className = 'piece ' + (piece[0] === 'w' ? 'white' : 'black');
          el.textContent = GLYPHS[piece[1]];
          if (this._animateMove && this.lastMove && this.sameSq(this.lastMove.to, [r, c])) {
            el.classList.add('just-moved');
          }
          sq.appendChild(el);

          if (piece[1] === 'K' && piece[0] === this.game.turn &&
              this.game.isInCheck(this.game.board, piece[0])) {
            sq.classList.add('in-check');
          }
        }

        // Координаты
        if (vc === 0) {
          const rank = document.createElement('span');
          rank.className = 'coord coord-rank';
          rank.textContent = 8 - r;
          sq.appendChild(rank);
        }
        if (vr === 7) {
          const file = document.createElement('span');
          file.className = 'coord coord-file';
          file.textContent = 'abcdefgh'[c];
          sq.appendChild(file);
        }

        sq.addEventListener('click', () => this.onSquareClick(r, c));
        frag.appendChild(sq);
      }
    }
    this.boardEl.innerHTML = '';
    this.boardEl.appendChild(frag);
    this._animateMove = false;
  }

  renderMoves() {
    const el = this.movesListEl;
    const hist = this.game.history;
    if (!hist.length) {
      el.innerHTML = '<div class="moves-empty">Ходов пока нет</div>';
      return;
    }
    el.innerHTML = '';
    for (let i = 0; i < hist.length; i += 2) {
      const num = Math.floor(i / 2) + 1;
      const row = document.createElement('div');
      row.className = 'move-row';
      const whiteN = hist[i]?.notation || '';
      const blackN = hist[i + 1]?.notation || '';
      row.innerHTML = `<span class="move-num">${num}.</span>
                       <span class="move-white">${whiteN}</span>
                       <span class="move-black">${blackN}</span>`;
      el.appendChild(row);
    }
    el.scrollTop = el.scrollHeight;
  }

  updateStatus() {
    const s = this.game.status();
    let text = '', cls = '';
    switch (s.type) {
      case 'checkmate': text = `Мат! Победа ${s.winner === 'w' ? 'белых' : 'чёрных'}`; cls = 'status-win'; break;
      case 'stalemate': text = 'Пат — ничья'; cls = 'status-draw'; break;
      case 'draw':      text = `Ничья (${s.reason || '—'})`; cls = 'status-draw'; break;
      case 'check':     text = `Шах! Ход ${this.game.turn === 'w' ? 'белых' : 'чёрных'}`; cls = 'status-check'; break;
      default:          text = `Ход ${this.game.turn === 'w' ? 'белых' : 'чёрных'}`;
    }
    this.statusEl.textContent = text;
    this.statusEl.className = 'status-value ' + cls;

    this.turnEl.classList.toggle('white-turn', this.game.turn === 'w');
    this.turnEl.classList.toggle('black-turn', this.game.turn === 'b');
    this.turnEl.querySelector('.turn-text').textContent =
      `Ход ${this.game.turn === 'w' ? 'белых' : 'чёрных'}`;
  }

  updateCaptured() {
    const initial = { w: { P:8, R:2, N:2, B:2, Q:1 }, b: { P:8, R:2, N:2, B:2, Q:1 } };
    const current = { w: { P:0, R:0, N:0, B:0, Q:0 }, b: { P:0, R:0, N:0, B:0, Q:0 } };
    for (const row of this.game.board) {
      for (const p of row) {
        if (p && p[1] !== 'K') current[p[0]][p[1]]++;
      }
    }
    const missing = { w: {}, b: {} };
    for (const color of ['w', 'b']) {
      for (const type of ['Q','R','B','N','P']) {
        const diff = initial[color][type] - current[color][type];
        if (diff > 0) missing[color][type] = diff;
      }
    }
    this.capturedWhiteEl.innerHTML = '';
    this.capturedBlackEl.innerHTML = '';
    for (const type of ['Q','R','B','N','P']) {
      for (let i = 0; i < (missing.b[type] || 0); i++) {
        const s = document.createElement('span');
        s.className = 'captured-piece black';
        s.textContent = GLYPHS[type];
        this.capturedWhiteEl.appendChild(s);
      }
    }
    for (const type of ['Q','R','B','N','P']) {
      for (let i = 0; i < (missing.w[type] || 0); i++) {
        const s = document.createElement('span');
        s.className = 'captured-piece white';
        s.textContent = GLYPHS[type];
        this.capturedBlackEl.appendChild(s);
      }
    }
  }

  updateAll() {
    this.renderBoard();
    this.renderMoves();
    this.updateStatus();
    this.updateCaptured();
  }
}

document.addEventListener('DOMContentLoaded', () => new ChessUI());