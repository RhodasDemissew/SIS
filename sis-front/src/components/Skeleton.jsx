import React from 'react';

/** A quiet placeholder in the shape of what is loading. */
export function Skeleton({ className = '' }) {
  return <span aria-hidden="true" className={`block animate-pulse rounded-md bg-sunken motion-reduce:animate-none ${className}`} />;
}

export function SkeletonRows({ rows = 4, label }) {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="flex items-center gap-4">
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-16" />
        </span>
      ))}
    </div>
  );
}

export function DashboardSkeleton({ label = 'Loading…' }) {
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">{label}</span>
      <span className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 !rounded-2xl" />)}
      </span>
      <Skeleton className="h-72 !rounded-2xl" />
    </div>
  );
}
