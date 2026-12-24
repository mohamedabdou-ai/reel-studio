/** The page area of the number board, in the 1080 x 1920 frame. `rule` is the line above the recorded caption (MAGAZINE_CAPTION.takeoverTop). */
export const SLOT = {top: 296, bottom: 1150, rule: 1300, clear: 28, strip: 44, foot: 104, column: 950} as const;

export type SlotBoard = {cell: number; size: number; row: number; window: number; height: number; titleTop: number; top: number};

/**
 * The size and place of the departures board and its title. The digits are as big as their cells allow; only a board that would run into the caption
 * rule under a long title gets smaller. `title` is the height of the title, `gap` the space under it, `widest` the width of the widest digit at 100 px.
 */
export function slotBoard({digits, widest, title, gap, unit}: {digits: number; widest: number; title: number; gap: number; unit: boolean}): SlotBoard {
  const cell = Math.min(300, Math.floor(SLOT.column / digits));
  const at = (size: number) => {
    const row = Math.round(size * 1.02), window = Math.round(row * 1.28), height = SLOT.strip + window + (unit ? SLOT.foot : 0);
    const titleTop = SLOT.top + Math.max(0, SLOT.bottom - SLOT.top - title - gap - height) * 0.45;
    return {cell, size, row, window, height, titleTop, top: titleTop + title + gap};
  };
  const end = (board: SlotBoard): number => board.top + board.height;
  let board = at(Math.min(480, Math.floor(100 * cell * 0.8 / widest)));
  if (end(board) > SLOT.rule) while (board.size > 160 && end(board) > SLOT.rule - SLOT.clear) board = at(board.size - 2);
  return board;
}
