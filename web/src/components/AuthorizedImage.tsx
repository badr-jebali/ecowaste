'use client';

import { useEffect, useState } from 'react';
import { API_ORIGIN, getToken } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Icon } from './Icon';
import { cn } from './ui';

interface AuthorizedImageProps {
  /** Relative protected path returned by the API, e.g. /api/v1/files/x.png */
  src: string | null | undefined;
  alt: string;
  /** Classes for the sizing/rounding wrapper (e.g. "h-12 w-12 rounded-lg"). */
  className?: string;
  /** Extra classes for the <img> element. */
  imgClassName?: string;
  /** Makes the image clickable (e.g. to open a lightbox). */
  onClick?: () => void;
}

/**
 * Uploaded files are protected: they are fetched from the API origin with the
 * `Authorization: Bearer <token>` header (never a token in the URL), converted to
 * an object URL and revoked on unmount / src change.
 */
export function AuthorizedImage({ src, alt, className, imgClassName, onClick }: AuthorizedImageProps) {
  const { token } = useAuth();
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');

  useEffect(() => {
    if (!src) {
      setObjectUrl(null);
      setStatus('error');
      return;
    }

    let active = true;
    let createdUrl: string | null = null;
    const controller = new AbortController();
    setObjectUrl(null);
    setStatus('loading');

    const absoluteUrl = /^https?:\/\//i.test(src)
      ? src
      : `${API_ORIGIN}${src.startsWith('/') ? '' : '/'}${src}`;
    const authToken = token ?? getToken();

    (async () => {
      try {
        const headers: Record<string, string> = {};
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        const res = await fetch(absoluteUrl, { headers, signal: controller.signal, cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
        setStatus('loaded');
      } catch (err) {
        if (!active || (err instanceof DOMException && err.name === 'AbortError')) return;
        setStatus('error');
      }
    })();

    return () => {
      active = false;
      controller.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [src, token]);

  const clickable = Boolean(onClick);
  const Tag = clickable ? 'button' : 'div';

  return (
    <Tag
      type={clickable ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'relative block shrink-0 overflow-hidden bg-slate-100',
        clickable && 'cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2',
        className,
      )}
      aria-label={clickable ? `${alt} — enlarge` : undefined}
    >
      {status === 'loading' && <span className="absolute inset-0 animate-pulse bg-slate-200" aria-hidden="true" />}
      {status === 'loaded' && objectUrl && (
        <img src={objectUrl} alt={alt} className={cn('h-full w-full object-cover', imgClassName)} draggable={false} />
      )}
      {status === 'error' && (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-slate-100 text-slate-400" title="Image unavailable">
          <Icon name="image" size={Math.min(28, 22)} />
          <span className="sr-only">Image unavailable</span>
        </span>
      )}
    </Tag>
  );
}
