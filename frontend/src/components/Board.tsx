import React from 'react';
import type { Mark } from '../types/game';


interface BoardProps {
    board: Mark[];
    winningCells: number[];
    isMyTurn: boolean;
    myMark: Mark;
    status: string;
    onCellClick: (index: number) => void;
}

const MARK_SYMBOLS: Record<string, string> = {
    X: '✕',
    O: '◯',
};

const Board: React.FC<BoardProps> = ({ board, winningCells, isMyTurn, myMark, status, onCellClick }) => {
    const isDisabled = !isMyTurn || status !== 'playing';

    return (
        <div className="w-full max-w-sm mx-auto">
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: '12px',
                }}
            >
                {board.map((cell, index) => {
                    const isWinning = winningCells.includes(index);
                    const isOccupied = cell !== null;
                    const cellClass = [
                        'cell',
                        cell === 'X' ? 'x-mark' : cell === 'O' ? 'o-mark' : '',
                        isWinning ? 'winning' : '',
                        isOccupied ? 'occupied' : '',
                        isDisabled || isOccupied ? 'disabled' : '',
                    ]
                        .filter(Boolean)
                        .join(' ');

                    // Hover preview mark
                    const showHoverMark = !isOccupied && isMyTurn && status === 'playing';

                    return (
                        <button
                            key={index}
                            id={`cell-${index}`}
                            className={cellClass}
                            onClick={() => !isDisabled && !isOccupied && onCellClick(index)}
                            style={{ minHeight: '100px' }}
                            title={showHoverMark ? `Play ${myMark} here` : undefined}
                        >
                            {cell && (
                                <span className="cell-mark">
                                    {MARK_SYMBOLS[cell] || cell}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            {/* Board grid lines hint */}
            <div style={{ textAlign: 'center', marginTop: '12px', color: 'var(--text-secondary)', fontSize: '0.75rem' }}>
                {isMyTurn && status === 'playing' ? (
                    <span style={{ color: myMark === 'X' ? 'var(--accent-x)' : 'var(--accent-o)' }}>
                        ↑ Click a cell to place your {myMark === 'X' ? '✕' : '◯'}
                    </span>
                ) : status === 'playing' ? (
                    <span>Waiting for opponent's move...</span>
                ) : null}
            </div>
        </div>
    );
};

export default Board;
