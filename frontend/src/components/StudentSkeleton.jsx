import React from 'react';

export default function StudentSkeleton() {
  return (
    <div className="max-w-md md:max-w-5xl mx-auto space-y-4 animate-pulse" aria-busy="true" aria-label="Loading student attendance data">
      {/* Pocket Pass Hero Skeleton */}
      <div className="rounded-3xl bg-pass/90 p-5 sm:p-7 space-y-5">
        <div className="flex justify-between items-center">
          <div className="h-3.5 w-32 bg-white/15 rounded-full"></div>
          <div className="h-5 w-24 bg-white/15 rounded-full"></div>
        </div>
        <div className="flex justify-between items-end">
          <div className="space-y-2">
            <div className="h-3.5 w-28 bg-white/15 rounded"></div>
            <div className="h-12 w-36 bg-white/20 rounded-xl"></div>
          </div>
          <div className="space-y-1.5 text-right">
            <div className="h-3 w-24 bg-white/15 rounded ml-auto"></div>
            <div className="h-4 w-20 bg-white/20 rounded ml-auto"></div>
          </div>
        </div>
        <div className="pt-3 border-t border-white/15 space-y-2">
          <div className="h-2 w-full bg-white/15 rounded-full"></div>
          <div className="flex justify-between">
            <div className="h-2.5 w-6 bg-white/15 rounded"></div>
            <div className="h-2.5 w-20 bg-white/15 rounded"></div>
            <div className="h-2.5 w-8 bg-white/15 rounded"></div>
          </div>
        </div>
      </div>

      {/* Quick-Check Pill Skeleton */}
      <div className="h-11 w-full rounded-full bg-paper border border-hairline"></div>

      {/* 2-Column Bento Skeleton */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="rounded-2xl bg-paper border border-hairline p-3.5 space-y-3">
            <div className="flex justify-between items-center">
              <div className="h-3 w-16 bg-sand rounded"></div>
              <div className="size-2 rounded-full bg-sand"></div>
            </div>
            <div className="h-3.5 w-28 bg-sand rounded"></div>
            <div className="h-7 w-16 bg-sand rounded"></div>
          </div>
        ))}
      </div>
    </div>
  );
}
