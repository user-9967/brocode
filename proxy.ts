import { next, rewrite } from '@vercel/functions';

export default function proxy(request: Request) {
  const accept = request.headers.get('accept') ?? '';
  if (accept.includes('text/markdown')) {
    return rewrite(new URL('/api/markdown', request.url));
  }
  return next({ headers: { Vary: 'Accept' } });
}
