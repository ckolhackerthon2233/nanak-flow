'use client';

import { useEffect, useState } from 'react';

/** Current time and date. Renders after mount so server and client markup match. */
export function LiveClock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);

  if (!now) return <div className="h-9 w-28" aria-hidden />;

  return (
    <div className="text-right leading-tight">
      <time dateTime={now.toISOString()} className="block text-sm font-semibold tabular-nums">
        {now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
      </time>
      <span className="text-xs text-muted-foreground">
        {now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
      </span>
    </div>
  );
}
