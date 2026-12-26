'use client';

import { useEffect } from 'react';
import { Button, Card } from '@/components/ui';
import { Icon } from '@/components/Icon';

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Surface the error in the browser console for debugging.
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-16">
      <Card className="w-full max-w-md p-8 text-center">
        <span className="mx-auto mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <Icon name="alert" size={26} />
        </span>
        <h1 className="text-xl font-bold text-slate-900">Something went wrong</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          An unexpected error interrupted this page. You can try again — if the problem persists, check that the API server is
          running and reachable.
        </p>
        {error.digest && <p className="mt-3 text-[11px] font-mono text-slate-400">Reference: {error.digest}</p>}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button icon="refresh" onClick={() => reset()}>
            Try again
          </Button>
          <Button variant="secondary" onClick={() => window.location.assign('/')}>
            Back to home
          </Button>
        </div>
      </Card>
    </div>
  );
}
