'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getAnniversaryPhase, type AnniversaryPhase } from './anniversaryPhase';

export default function AnniversaryCountdown({ className = '' }: { className?: string }) {
  const [phase, setPhase] = useState<AnniversaryPhase | null>(null);

  useEffect(() => {
    setPhase(getAnniversaryPhase());
  }, []);

  if (!phase) return null;

  return (
    <Link
      href="/anniversary"
      className={`anniv-countdown ${className}`.trim()}
      aria-label={`${phase.lead} ${phase.value} ${phase.tail}，打开 500 天纪念页`}
    >
      <span className="anniv-countdown-dot" aria-hidden="true" />
      <span>{phase.lead}</span>
      <span className="anniv-countdown-value">{phase.value}</span>
      {phase.tail && <span>{phase.tail}</span>}
      <span className="anniv-countdown-arrow" aria-hidden="true">→</span>
    </Link>
  );
}
