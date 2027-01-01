import React from 'react';

// Dark enough for white letters in both themes.
const COLOURS = ['#4338CA', '#0F766E', '#9D174D', '#1D4ED8', '#92400E', '#166534', '#7E22CE', '#9F1239'];
const SIZES = { sm: 'h-8 w-8 text-xs', md: 'h-10 w-10 text-sm', lg: 'h-14 w-14 text-lg' };

function initials(name) {
  const words = String(name || '').split(/\s+/).filter((w) => /^\p{L}/u.test(w));
  const letters = [words[0], words.length > 1 ? words[words.length - 1] : ''].map((w) => (w ? [...w][0] : ''));
  return letters.join('').toLocaleUpperCase() || '?';
}

/** A person's initials. The colour depends only on the name, so it stays the same everywhere. */
export default function Avatar({ name, size = 'md', className = '' }) {
  const hash = [...String(name || '')].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)) % 9973, 7);
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-bold text-white ${SIZES[size]} ${className}`}
      style={{ backgroundColor: COLOURS[hash % COLOURS.length] }}
    >
      {initials(name)}
    </span>
  );
}
