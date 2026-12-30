import {
  findKingSquare,
  isKingInCheck,
  isSquareAttacked,
  makeMove,
  oppositeColor,
  squareToAlgebraic,
  squareToRowCol,
} from './chessEngine';
import {
  Color,
  GameState,
  Move,
  Piece,
  PIECE_NAMES_ID,
  PIECE_VALUES,
  PieceType,
  Square,
} from './types';

export type ExplanationKind = 'enemy' | 'hint' | 'player';

export interface MoveExplanation {
  kind: ExplanationKind;
  move: Move;
  san: string;
  pieceName: string;
  fromAlg: string;
  toAlg: string;
  headline: string;
  whySquare: string;
  whyPiece: string;
  /** Forecast of where the moved enemy piece wants to go next and what it targets */
  enemyPlan?: string;
  warning?: string;
  isUrgent?: boolean;
}

const CENTER_SQUARES = new Set(['d4', 'e4', 'd5', 'e5']);
const EXTENDED_CENTER = new Set(['c3', 'd3', 'e3', 'f3', 'c4', 'f4', 'c5', 'f5', 'c6', 'd6', 'e6', 'f6']);

const KNIGHT_OFFSETS: readonly [number, number][] = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];
const BISHOP_DIRS: readonly [number, number][] = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ROOK_DIRS: readonly [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const KING_OFFSETS: readonly [number, number][] = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

/** Return all board squares currently attacked by the piece standing on `sq`. */
function getAttackedSquaresByPiece(board: (Piece | null)[], sq: Square): Square[] {
  const piece = board[sq];
  if (!piece) return [];
  const { row, col } = squareToRowCol(sq);
  const out: Square[] = [];

  if (piece.type === 'p') {
    const dr = piece.color === 'w' ? -1 : 1;
    const nr = row + dr;
    if (nr >= 0 && nr < 8) {
      if (col > 0) out.push((nr << 3) | (col - 1));
      if (col < 7) out.push((nr << 3) | (col + 1));
    }
    return out;
  }

  if (piece.type === 'n') {
    for (const [dr, dc] of KNIGHT_OFFSETS) {
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) out.push((nr << 3) | nc);
    }
    return out;
  }

  if (piece.type === 'k') {
    for (const [dr, dc] of KING_OFFSETS) {
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) out.push((nr << 3) | nc);
    }
    return out;
  }

  const dirs =
    piece.type === 'b'
      ? BISHOP_DIRS
      : piece.type === 'r'
        ? ROOK_DIRS
        : [...BISHOP_DIRS, ...ROOK_DIRS];

  for (const [dr, dc] of dirs) {
    let nr = row + dr;
    let nc = col + dc;
    while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      const idx = (nr << 3) | nc;
      out.push(idx);
      if (board[idx]) break;
      nr += dr;
      nc += dc;
    }
  }
  return out;
}

function isFileOpenForColor(board: (Piece | null)[], col: number, color: Color): boolean {
  for (let row = 0; row < 8; row++) {
    const p = board[(row << 3) | col];
    if (p && p.type === 'p' && p.color === color) return false;
  }
  return true;
}

/**
 * Predict where a piece standing at `sq` could move next and which opponent piece
 * or strategic square it is aiming to target.
 */
function predictPieceNextPlan(
  board: (Piece | null)[],
  sq: Square,
  color: Color,
  pieceType: PieceType,
  isEnemyView: boolean,
): string | undefined {
  const enemy = oppositeColor(color);
  const { row, col } = squareToRowCol(sq);
  const targetOwner = isEnemyView ? 'Anda' : 'lawan';

  // 1. Collect immediate targets currently lined up from `sq`
  const directHits: { name: string; alg: string; value: number; isKing: boolean }[] = [];
  for (const tSq of getAttackedSquaresByPiece(board, sq)) {
    const t = board[tSq];
    if (!t || t.color !== enemy) continue;
    directHits.push({
      name: PIECE_NAMES_ID[t.type],
      alg: squareToAlgebraic(tSq),
      value: t.type === 'k' ? 100 : PIECE_VALUES[t.type],
      isKing: t.type === 'k',
    });
  }
  directHits.sort((a, b) => b.value - a.value);

  // 2. Collect candidate next squares (pseudo-legal empty or capturable squares for that piece)
  const candidates: Square[] = [];
  if (pieceType === 'p') {
    const dir = color === 'w' ? -1 : 1;
    const nextRow = row + dir;
    if (nextRow >= 0 && nextRow < 8) {
      const fwd = (nextRow << 3) | col;
      if (!board[fwd]) candidates.push(fwd);
      if (col > 0) {
        const capL = (nextRow << 3) | (col - 1);
        if (board[capL]?.color === enemy) candidates.push(capL);
      }
      if (col < 7) {
        const capR = (nextRow << 3) | (col + 1);
        if (board[capR]?.color === enemy) candidates.push(capR);
      }
    }
  } else {
    for (const cSq of getAttackedSquaresByPiece(board, sq)) {
      const occupant = board[cSq];
      if (!occupant || occupant.color !== color) {
        candidates.push(cSq);
      }
    }
  }

  // 3. Score each next destination by threat created against opponent
  let bestScore = -1;
  let bestDesc: string | undefined;

  for (const nextSq of candidates) {
    const nextAlg = squareToAlgebraic(nextSq);
    const { row: nRow } = squareToRowCol(nextSq);

    // Simulate moving only this piece to `nextSq` to inspect resulting threats
    const sim = board.slice();
    const capturedPiece = sim[nextSq];
    const movingPiece = sim[sq];
    if (!movingPiece) continue;
    sim[sq] = null;
    sim[nextSq] = movingPiece;

    const nextSafe = !isSquareAttacked(sim, nextSq, enemy) || (capturedPiece && PIECE_VALUES[capturedPiece.type] >= PIECE_VALUES[pieceType]);
    let score = 0;
    const goals: string[] = [];

    // Check threat
    const hits = getAttackedSquaresByPiece(sim, nextSq);
    const nextTargets: { name: string; alg: string; value: number; isKing: boolean; undefended: boolean }[] = [];
    for (const hSq of hits) {
      const t = sim[hSq];
      if (!t || t.color !== enemy) continue;
      nextTargets.push({
        name: PIECE_NAMES_ID[t.type],
        alg: squareToAlgebraic(hSq),
        value: t.type === 'k' ? 100 : PIECE_VALUES[t.type],
        isKing: t.type === 'k',
        undefended: !isSquareAttacked(sim, hSq, enemy),
      });
    }
    nextTargets.sort((a, b) => b.value - a.value);

    const promoRow = color === 'w' ? 0 : 7;
    if (pieceType === 'p' && nRow === promoRow) {
      score += 90;
      goals.push(`promosi menjadi Menteri`);
    }

    const checksKing = nextTargets.some((t) => t.isKing);
    if (checksKing && nextSafe) {
      score += 60;
      const kingT = nextTargets.find((t) => t.isKing)!;
      goals.push(`memberi skak ke Raja ${targetOwner} (${kingT.alg})`);
    }

    const nonKingTargets = nextTargets.filter((t) => !t.isKing && (t.undefended || t.value >= PIECE_VALUES[pieceType]));
    if (nonKingTargets.length >= 2 && nextSafe) {
      score += 45 + nonKingTargets[0].value;
      goals.push(
        `mengincar ${nonKingTargets[0].name} (${nonKingTargets[0].alg}) & ${nonKingTargets[1].name} (${nonKingTargets[1].alg})`,
      );
    } else if (nonKingTargets.length === 1 && nextSafe) {
      score += 20 + nonKingTargets[0].value * 3;
      const tag = nonKingTargets[0].undefended ? ' yang kosong penjagaannya' : '';
      goals.push(`membidik ${nonKingTargets[0].name} ${targetOwner} di ${nonKingTargets[0].alg}${tag}`);
    }

    if (CENTER_SQUARES.has(nextAlg) && goals.length === 0) {
      score += 12;
      goals.push(`menguasai petak pusat ${nextAlg}`);
    } else if (pieceType === 'p' && ((color === 'w' && nRow <= 2) || (color === 'b' && nRow >= 5)) && goals.length === 0) {
      score += 14;
      goals.push(`mendorong ancaman promosi pion`);
    } else if (goals.length === 0 && (color === 'w' ? nRow <= 3 : nRow >= 4) && nextSafe) {
      score += 6;
      goals.push(`memperluas tekanan di area ${targetOwner}`);
    }

    if (score > bestScore && goals.length > 0) {
      bestScore = score;
      bestDesc = `Berikutnya berpotensi menuju ${nextAlg} untuk ${goals.slice(0, 2).join(' sekaligus ')}.`;
    }
  }

  // Combine immediate aim + next move plan cleanly
  if (directHits.length > 0 && bestDesc) {
    const first = directHits[0];
    const directLabel = first.isKing
      ? `Langsung membidik Raja ${targetOwner} (${first.alg}).`
      : `Sedang mengincar ${first.name} ${targetOwner} (${first.alg}).`;
    return `${directLabel} ${bestDesc}`;
  }
  if (directHits.length > 0) {
    const listed = directHits
      .slice(0, 2)
      .map((t) => `${t.name} (${t.alg})`)
      .join(' dan ');
    return `Saat ini membidik langsung ${listed} milik ${targetOwner}.`;
  }
  if (bestDesc) {
    return bestDesc;
  }

  if (pieceType === 'p') {
    const dir = color === 'w' ? -1 : 1;
    const nextRow = row + dir;
    if (nextRow >= 0 && nextRow < 8) {
      const nextAlg = squareToAlgebraic((nextRow << 3) | col);
      return `Bersiap maju perlahan ke ${nextAlg} sambil menjaga petak diagonal di depannya.`;
    }
  }
  if (pieceType === 'k') {
    return `Tetap bertahan mengamankan posisi Raja sambil memantau petak sekitar ${squareToAlgebraic(sq)}.`;
  }
  return `Menjaga fleksibilitas dari ${squareToAlgebraic(sq)} dan menunggu celah untuk menyerang sisi ${targetOwner}.`;
}

function describePieceRole(type: PieceType): string {
  switch (type) {
    case 'p':
      return 'Pion bernilai kecil sehingga aman dipakai membuka jalan, menekan, atau mengorbankan diri demi posisi';
    case 'n':
      return 'Kuda bisa melompati bidak lain sehingga efektif masuk ke petak strategis sejak awal';
    case 'b':
      return 'Luncur kuat menguasai garis diagonal panjang tanpa perlu maju terlalu dekat ke bahaya';
    case 'r':
      return 'Benteng sangat ampuh menjaga baris serta menekan lajur lurus yang sudah terbuka';
    case 'q':
      return 'Menteri adalah bidak terkuat yang menggabungkan serangan diagonal dan lurus sekaligus';
    case 'k':
      return 'Raja harus selalu dijaga keselamatannya dan baru ikut aktif ketika papan sudah lebih sepi';
  }
}

/**
 * Generate a clear, human-readable Indonesian tactical & positional explanation for a move:
 * - Why move to that target square (`whySquare`)
 * - Why use that specific piece (`whyPiece`)
 * - Optional warning when the move creates a direct threat (`warning`)
 */
export function explainMove(
  beforeState: GameState,
  move: Move,
  kind: ExplanationKind,
): MoveExplanation {
  const result = makeMove(beforeState, move);
  const movedPiece = beforeState.board[move.from];
  const color: Color = movedPiece?.color ?? beforeState.turn;
  const enemy: Color = oppositeColor(color);
  const pieceType: PieceType = movedPiece?.type ?? move.piece;
  const pieceName = PIECE_NAMES_ID[pieceType];
  const fromAlg = squareToAlgebraic(move.from);
  const toAlg = squareToAlgebraic(move.to);
  const { row: fromRow } = squareToRowCol(move.from);
  const { row: toRow, col: toCol } = squareToRowCol(move.to);
  const backRow = color === 'w' ? 7 : 0;

  const afterState = result?.nextState ?? beforeState;
  const san = result?.nextState.history.at(-1)?.san ?? `${fromAlg}${toAlg}`;
  const isCheckAfter = isKingInCheck(afterState.board, enemy);
  const isMateAfter = afterState.status === 'checkmate';
  const wasInCheckBefore = isKingInCheck(beforeState.board, color);

  const actorLabel = kind === 'enemy' ? 'Lawan' : 'Anda';
  const otherLabel = kind === 'enemy' ? 'Anda' : 'lawan';

  const destAttackedByEnemy = isSquareAttacked(afterState.board, move.to, enemy);
  const destDefendedByAlly = isSquareAttacked(afterState.board, move.to, color);
  const wasFromAttacked = isSquareAttacked(beforeState.board, move.from, enemy);
  const wasFromDefended = isSquareAttacked(beforeState.board, move.from, color);

  // Inspect new threats created from move.to against opponent pieces
  const attackedAfter = getAttackedSquaresByPiece(afterState.board, move.to);
  const threatenedTargets: { name: string; alg: string; value: number; undefended: boolean }[] = [];
  for (const sq of attackedAfter) {
    const target = afterState.board[sq];
    if (!target || target.color !== enemy || target.type === 'k') continue;
    const targetDefended = isSquareAttacked(afterState.board, sq, enemy);
    const higherValue = PIECE_VALUES[target.type] > PIECE_VALUES[pieceType];
    if (!targetDefended || higherValue) {
      threatenedTargets.push({
        name: PIECE_NAMES_ID[target.type],
        alg: squareToAlgebraic(sq),
        value: PIECE_VALUES[target.type],
        undefended: !targetDefended,
      });
    }
  }
  threatenedTargets.sort((a, b) => b.value - a.value);

  // Inspect allied pieces newly defended from move.to that were previously under attack
  const savedAllies: { name: string; alg: string }[] = [];
  for (const sq of attackedAfter) {
    const ally = afterState.board[sq];
    if (!ally || ally.color !== color || ally.type === 'k') continue;
    if (isSquareAttacked(beforeState.board, sq, enemy)) {
      savedAllies.push({ name: PIECE_NAMES_ID[ally.type], alg: squareToAlgebraic(sq) });
    }
  }

  // Primary reasons for choosing the destination square
  const reasons: string[] = [];
  let whyPiece = '';
  let warning: string | undefined;
  let isUrgent = false;

  if (isMateAfter) {
    isUrgent = true;
    reasons.push(`Menutup seluruh jalan keluar Raja ${otherLabel} dan menghasilkan skakmat.`);
    whyPiece = `${pieceName} memiliki jangkauan tepat untuk mengunci Raja ${otherLabel} di petak ${toAlg}.`;
    warning = kind === 'enemy' ? `Permainan berakhir dengan skakmat dari ${pieceName} lawan.` : undefined;
  } else if (wasInCheckBefore) {
    isUrgent = true;
    if (pieceType === 'k') {
      reasons.push(`Raja sedang skak sehingga harus bergeser ke petak ${toAlg} yang aman dari serangan.`);
      whyPiece = `Menggeser Raja adalah langkah terbaik untuk memutus ancaman langsung tanpa mengorbankan bidak lain.`;
    } else if (move.captured) {
      const capName = PIECE_NAMES_ID[move.captured];
      reasons.push(`Memakan ${capName} di ${toAlg} untuk menghentikan serangan skak sekaligus menyelamatkan Raja.`);
      whyPiece = `Memakai ${pieceName} untuk menyingkirkan penyerang jauh lebih aman daripada membiarkan Raja terus tertekan.`;
    } else {
      reasons.push(`Menutup jalur serangan di ${toAlg} agar Raja ${actorLabel} terlepas dari posisi skak.`);
      whyPiece = `${pieceName} paling pas dipakai sebagai tameng karena bisa memblokir garis serang secara legal.`;
    }
  }

  if (move.promotion && !isMateAfter) {
    isUrgent = true;
    const promoName = PIECE_NAMES_ID[move.promotion];
    reasons.push(`Pion mencapai ujung papan dan promosi menjadi ${promoName} untuk mendongkrak kekuatan serangan.`);
    whyPiece = `Hanya Pion yang bisa berpromosi—mengubahnya menjadi ${promoName} memberi lonjakan nilai material terbesar.`;
    if (kind === 'enemy') {
      warning = `Lawan baru saja mendapatkan ${promoName} tambahan di ${toAlg}.`;
    }
  }

  if (move.isCastle && !isMateAfter) {
    const side = move.isCastle === 'k' ? 'pendek (sisi raja)' : 'panjang (sisi menteri)';
    reasons.push(`Rokade ${side} mengamankan Raja di balik barisan pion sekaligus membawa Benteng aktif ke tengah.`);
    whyPiece = `Langkah khusus Raja dan Benteng ini dilakukan bersamaan agar Raja terlindung dan Benteng cepat ikut bermain.`;
  }

  if (move.captured && !wasInCheckBefore && !isMateAfter) {
    const capName = PIECE_NAMES_ID[move.captured];
    const gained = PIECE_VALUES[move.captured] - PIECE_VALUES[pieceType];
    if (move.isEnPassant) {
      reasons.push(`Melakukan tangkapan en passant terhadap Pion ${otherLabel} agar jalur pion tidak terbuka bebas.`);
      whyPiece = `Pion ini satu-satunya bidak yang bisa menangkap pion lawan lewat aturan en passant.`;
    } else if (!destAttackedByEnemy) {
      reasons.push(`Memakan ${capName} ${otherLabel} di ${toAlg} yang tidak terjaga (keuntungan gratis).`);
      whyPiece = `${pieceName} dipilih karena bisa mengambil ${capName} secara aman tanpa bisa langsung dibalas.`;
    } else if (gained > 0) {
      reasons.push(`Menukar ${pieceName} dengan ${capName} ${otherLabel} yang nilainya lebih tinggi di ${toAlg}.`);
      whyPiece = `Menggunakan ${pieceName} (nilai ${PIECE_VALUES[pieceType]}) memberi untung material saat mengambil ${capName} (nilai ${PIECE_VALUES[move.captured]}).`;
    } else if (gained === 0) {
      reasons.push(`Memakan ${capName} ${otherLabel} di ${toAlg} untuk menyamakan material dan menyederhanakan posisi.`);
      whyPiece = `${pieceName} punya nilai seimbang sehingga aman dipakai beradu di petak ${toAlg}.`;
    } else {
      reasons.push(`Memakan ${capName} ${otherLabel} di ${toAlg} untuk membuka pertahanan atau membalas ancaman taktis.`);
      whyPiece = `${pieceName} dipakai menembus petak ${toAlg} meski ada risiko ditukar demi merusak susunan ${otherLabel}.`;
    }
  }

  // Escaping danger
  if (wasFromAttacked && !wasInCheckBefore && !move.captured && !destAttackedByEnemy) {
    const urgentSave = !wasFromDefended || pieceType === 'q' || pieceType === 'r';
    if (urgentSave) {
      reasons.push(`Menghindar dari ancaman di ${fromAlg} menuju petak ${toAlg} yang lebih aman.`);
      if (!whyPiece) {
        whyPiece = `${pieceName} yang sebelumnya terancam di ${fromAlg} harus dipindahkan agar tidak hilang percuma.`;
      }
    }
  }

  // Check & fork threats
  if (isCheckAfter && !isMateAfter) {
    isUrgent = true;
    const enemyKingSq = findKingSquare(afterState.board, enemy);
    const checkHint =
      enemyKingSq !== -1 ? `Raja ${otherLabel} di ${squareToAlgebraic(enemyKingSq)}` : `Raja ${otherLabel}`;
    if (threatenedTargets.length > 0) {
      const t = threatenedTargets[0];
      reasons.push(`Garpuan maut! Memberi skak pada ${checkHint} sekaligus mengancam ${t.name} di ${t.alg}.`);
      if (kind === 'enemy') {
        warning = `Waspada: ${pieceName} lawan melakukan skak sambil mengincar ${t.name} Anda di ${t.alg}.`;
      }
    } else {
      reasons.push(`Memberikan skak langsung kepada ${checkHint} sehingga memaksa ${otherLabel} bereaksi.`);
      if (kind === 'enemy') {
        warning = `Raja Anda sedang skak—segera geser, blokir, atau makan ${pieceName} lawan di ${toAlg}.`;
      }
    }
    if (!whyPiece) {
      whyPiece = `${pieceName} punya jalur tepat dari ${toAlg} untuk menekan Raja ${otherLabel} secara langsung.`;
    }
  } else if (threatenedTargets.length >= 2 && !isMateAfter) {
    const t1 = threatenedTargets[0];
    const t2 = threatenedTargets[1];
    reasons.push(`Membuat garpuan dengan mengancam ${t1.name} (${t1.alg}) dan ${t2.name} (${t2.alg}) bersamaan.`);
    if (kind === 'enemy') {
      warning = `Waspada garpuan: lawan mengincar ${t1.name} (${t1.alg}) dan ${t2.name} (${t2.alg}) sekaligus.`;
    }
    if (!whyPiece) {
      whyPiece = `${pieceName} ditempatkan di ${toAlg} karena dari sana ia bisa menyerang dua bidak sekaligus.`;
    }
  } else if (threatenedTargets.length === 1 && !isMateAfter) {
    const t = threatenedTargets[0];
    const tag = t.undefended ? 'yang belum dijaga' : 'yang nilainya lebih besar';
    reasons.push(`Langsung mengancam ${t.name} ${otherLabel} di ${t.alg} ${tag}.`);
    if (kind === 'enemy') {
      warning = `Waspada: ${t.name} Anda di ${t.alg} sedang diincar—pertimbangkan menjaga atau memindahkannya.`;
    }
  }

  // Saving/defending ally
  if (savedAllies.length > 0 && !isMateAfter) {
    const ally = savedAllies[0];
    reasons.push(`Turut menjaga ${ally.name} di ${ally.alg} yang sebelumnya terancam.`);
    if (!whyPiece) {
      whyPiece = `${pieceName} dipilih karena dari ${toAlg} ia bisa memperkuat pertahanan ${ally.name} di ${ally.alg}.`;
    }
  }

  // Positional development / center control / open file / pawn push
  if (reasons.length === 0) {
    if (pieceType === 'p' && CENTER_SQUARES.has(toAlg)) {
      reasons.push(`Menguasai petak pusat ${toAlg} dan membuka ruang gerak bagi Luncur serta Menteri.`);
    } else if ((pieceType === 'n' || pieceType === 'b') && fromRow === backRow && toRow !== backRow) {
      reasons.push(`Mengembangkan ${pieceName} keluar dari baris awal agar lebih aktif menekan ke tengah papan.`);
    } else if (pieceType === 'r' && isFileOpenForColor(afterState.board, toCol, color)) {
      reasons.push(`Menempatkan Benteng di lajur terbuka untuk mengontrol jalur panjang dan menekan pertahanan ${otherLabel}.`);
    } else if (pieceType === 'p' && ((color === 'w' && toRow <= 2) || (color === 'b' && toRow >= 5))) {
      reasons.push(`Mendorong Pion lebih dekat ke baris promosi untuk memberi tekanan terus-menerus.`);
    } else if (CENTER_SQUARES.has(toAlg) || EXTENDED_CENTER.has(toAlg)) {
      reasons.push(`Meningkatkan kendali area tengah papan di sekitar ${toAlg} agar posisi lebih fleksibel.`);
    } else if (pieceType === 'k' && destDefendedByAlly) {
      reasons.push(`Menempatkan Raja di posisi yang lebih aman dan lebih dekat ke perlindungan bidak kawan.`);
    } else {
      reasons.push(`Menata posisi ${pieceName} di ${toAlg} agar lebih aktif dan siap menghadapi langkah berikutnya.`);
    }
  }

  // Build concise piece selection reason if not yet populated
  if (!whyPiece) {
    if (pieceType === 'p' && CENTER_SQUARES.has(toAlg)) {
      whyPiece = `Pion adalah pilihan terbaik untuk mengklaim pusat tanpa membahayakan bidak besar lebih awal.`;
    } else if ((pieceType === 'n' || pieceType === 'b') && fromRow === backRow) {
      whyPiece = `${pieceName} masih di posisi awal—mengembangkannya sekarang membuat kerja sama antar bidak jauh lebih efektif.`;
    } else if (pieceType === 'r' && isFileOpenForColor(afterState.board, toCol, color)) {
      whyPiece = `Benteng paling maksimal jika diarahkan ke lajur yang bebas dari pion sendiri.`;
    } else {
      whyPiece = describePieceRole(pieceType) + '.';
    }
  }

  // Also warn about leaving moved piece undefended if player asked for hint? (Hints shouldn't hang pieces, so skip noise.)
  const headline =
    kind === 'enemy'
      ? isCheckAfter
        ? 'Skak dari Musuh'
        : move.captured
          ? 'Musuh Memakan Bidak'
          : 'Langkah Musuh'
      : kind === 'hint'
        ? 'Saran Langkah Terbaik'
        : 'Langkah Anda';

  // Forecast where the enemy piece wants to go next & what it targets (shown for enemy moves & hints)
  const enemyPlan =
    !isMateAfter && (kind === 'enemy' || kind === 'hint')
      ? predictPieceNextPlan(afterState.board, move.to, color, pieceType, kind === 'enemy')
      : undefined;

  return {
    kind,
    move,
    san,
    pieceName,
    fromAlg,
    toAlg,
    headline,
    whySquare: reasons.slice(0, 2).join(' '),
    whyPiece,
    enemyPlan,
    warning,
    isUrgent,
  };
}
