import React from 'react';

/** The SIS mark: grade bars rising from an open book. The same drawing is in public/favicon.svg. */
export default function Logo({ size = 40, className = '' }) {
  return <img src="/favicon.svg" width={size} height={size} alt="" className={`shrink-0 ${className}`} />;
}
