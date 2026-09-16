import React from 'react';

const MAX_VISIBLE_PAGES = 7;

function buildPageList(currentPage, totalPages) {
  if (totalPages <= MAX_VISIBLE_PAGES) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages = new Set([1, totalPages, currentPage - 1, currentPage, currentPage + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);

  const result = [];
  let prev = 0;
  for (const page of sorted) {
    if (page - prev > 1) result.push('ellipsis');
    result.push(page);
    prev = page;
  }
  return result;
}

const PaginationBar = ({ currentPage, totalPages, onPageChange }) => {
  if (totalPages <= 1) return null;

  const pageList = buildPageList(currentPage, totalPages);

  const buttonBase = {
    padding: '6px 14px',
    borderRadius: 99,
    border: 'none',
    fontFamily: 'var(--font-display)',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'background-color 0.12s ease'
  };

  const activeStyle = {
    background: 'var(--ivgva-purple)',
    color: 'var(--ivgva-white)'
  };

  const inactiveStyle = {
    background: 'var(--ivgva-panel-muted)',
    color: 'var(--ivgva-navy)'
  };

  const disabledStyle = {
    ...inactiveStyle,
    cursor: 'default',
    opacity: 0.4
  };

  return (
    <div style={{
      display: 'flex',
      justifyContent: 'center',
      gap: 4,
      marginTop: 16,
      alignItems: 'center',
      flexWrap: 'wrap'
    }}>
      <button
        onClick={() => onPageChange(1)}
        style={{ ...buttonBase, ...(currentPage === 1 ? disabledStyle : inactiveStyle) }}
        disabled={currentPage === 1}
        aria-label="First page"
      >
        First
      </button>

      <button
        onClick={() => onPageChange(currentPage - 1)}
        style={{ ...buttonBase, ...(currentPage <= 1 ? disabledStyle : inactiveStyle) }}
        disabled={currentPage <= 1}
        aria-label="Previous page"
      >
        Prev
      </button>

      {pageList.map((item, idx) =>
        item === 'ellipsis' ? (
          <span key={`ellipsis-${idx}`} style={{ padding: '6px 12px', color: 'var(--ivgva-muted)' }}>…</span>
        ) : (
          <button
            key={item}
            onClick={() => onPageChange(item)}
            style={{ ...buttonBase, ...(currentPage === item ? activeStyle : inactiveStyle) }}
            aria-label={`Page ${item}`}
          >
            {item}
          </button>
        )
      )}

      <button
        onClick={() => onPageChange(currentPage + 1)}
        style={{ ...buttonBase, ...(currentPage >= totalPages ? disabledStyle : inactiveStyle) }}
        disabled={currentPage >= totalPages}
        aria-label="Next page"
      >
        Next
      </button>

      <button
        onClick={() => onPageChange(totalPages)}
        style={{ ...buttonBase, ...(currentPage >= totalPages ? disabledStyle : inactiveStyle) }}
        disabled={currentPage >= totalPages}
        aria-label="Last page"
      >
        Last
      </button>
    </div>
  );
};

export default PaginationBar;