'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { fetchMe } from '@/lib/api';
import { resolvePostLoginPath, sanitizeNextPath } from '@/lib/auth-redirect';

/**
 * Bridge after API-side OAuth redirects.
 * JWT cookies live on the API host; middleware needs `sw_gate` on the web origin.
 */
function AuthCompleteContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [message, setMessage] = useState('Finishing sign-in…');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await fetchMe({ strictGate: true });
        if (cancelled) return;
        const next = sanitizeNextPath(searchParams.get('next'));
        router.replace(resolvePostLoginPath(me.role, next));
        router.refresh();
      } catch (err) {
        if (cancelled) return;
        console.warn(err instanceof Error ? err.message : err);
        setMessage('Sign-in failed. Redirecting…');
        const next = sanitizeNextPath(searchParams.get('next'));
        const login =
          next?.startsWith('/platform')
            ? '/platform/login'
            : next?.startsWith('/provider')
              ? '/staff/login'
              : '/admin/login';
        router.replace(next ? `${login}?next=${encodeURIComponent(next)}` : login);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router, searchParams]);

  return (
    <main className="flex min-h-[50vh] items-center justify-center px-4">
      <p className="text-sm text-text-muted">{message}</p>
    </main>
  );
}

export default function AuthCompletePage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-[50vh] items-center justify-center px-4">
          <p className="text-sm text-text-muted">Finishing sign-in…</p>
        </main>
      }
    >
      <AuthCompleteContent />
    </Suspense>
  );
}
