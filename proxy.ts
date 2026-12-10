import { NextResponse } from 'next/server';
import { NextRequest } from 'next/server';

import { getCanonicalOrigin } from './utils/origin';

const isDev = process.env.NODE_ENV !== 'production';
const REQUIRED_ENV_VARS = ['DATABASE_URL', 'SESSION_SECRET'];
const INTERNAL_SETUP_CHECK_MESSAGE = 'orbit-setup-check';
const SESSION_OK_COOKIE = 'orbit_session_ok';
const SESSION_OK_TTL_SECONDS = 15;
const SETUP_CACHE_DURATION = 60 * 1000;

const PUBLIC_ROUTES = [
  '/welcome',
  '/login',
  '/api',
  '/env-error',
  '/forgot-password',
  '/400',
  '/500',
];

function isPublic(pathname: string) {
  return PUBLIC_ROUTES.some((route) => pathname.startsWith(route));
}

function internalUrl(path: string): string {
  if (process.env.PLANETARY_CLOUD_URL) {
    return `http://127.0.0.1:${process.env.PORT ?? 3000}${path}`;
  }

  const origin = getCanonicalOrigin();
  if (origin) return `${origin}${path}`;

  return `http://127.0.0.1:${process.env.PORT ?? 3000}${path}`;
}

function getMissingEnvVars(): string[] {
  return REQUIRED_ENV_VARS.filter((v) => !process.env[v]);
}

async function hmacHex(message: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );
}

async function internalSetupCheckHeader(): Promise<string> {
  return hmacHex(INTERNAL_SETUP_CHECK_MESSAGE, process.env.SESSION_SECRET ?? '');
}

async function sessionOkValue(token: string): Promise<string> {
  const digest = await hmacHex(`session_ok:${token}`, process.env.SESSION_SECRET ?? '');
  return digest.slice(0, 32);
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

let setupCache: {
  isSetup: boolean;
  timestamp: number;
} | null = null;

async function checkSetup(force = false): Promise<boolean> {
  if (!force && setupCache && Date.now() - setupCache.timestamp < SETUP_CACHE_DURATION) {
    return setupCache.isSetup;
  }

  try {
    const url = internalUrl('/api/admin/first-setup/config');

    const res = await fetch(url, {
      cache: 'no-store',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-setup-check': await internalSetupCheckHeader(),
      },
    });

    if (res.ok) {
      const data = await res.json();
      const isSetup = data.userCount > 0;

      setupCache = {
        isSetup,
        timestamp: Date.now(),
      };

      return isSetup;
    }

    console.log(`[Middleware] Setup check failed with status: ${res.status}`);
  } catch (error) {
    console.error('[Middleware] Failed to check setup:', error);
  }

  return setupCache?.isSetup ?? false;
}

function applySecurityHeaders(response: NextResponse) {
  response.headers.set(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'" + (isDev ? " 'unsafe-eval'" : ''),
      "script-src-elem 'self' 'unsafe-inline' https://static.cloudflareinsights.com" +
        (isDev ? " 'unsafe-eval'" : ''),
      "script-src-attr 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "connect-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "media-src 'self' https://audio-ssl.itunes.apple.com",
    ].join('; '),
  );
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
}

function clearSessionOk(response: NextResponse) {
  response.cookies.set(SESSION_OK_COOKIE, '', {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: !isDev,
    maxAge: 0,
  });
}

export default async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon.ico') ||
    pathname.includes('.')
  ) {
    return NextResponse.next();
  }

  if (pathname.startsWith('/api')) return NextResponse.next();

  const missingVars = getMissingEnvVars();
  if (missingVars.length > 0) {
    if (pathname !== '/env-error') {
      return NextResponse.redirect(new URL('/env-error', request.url));
    }
    return NextResponse.next();
  }

  const appSetupCookie = request.cookies.get('app_setup')?.value;
  const cookieIsSetup = appSetupCookie === 'true';
  const forceSetupCheck = pathname === '/welcome' || pathname === '/';

  const isActuallySetup = await checkSetup(forceSetupCheck);

  const needsCookieUpdate = cookieIsSetup !== isActuallySetup;

  if (!isActuallySetup && pathname !== '/welcome') {
    const res = NextResponse.redirect(new URL('/welcome', request.url));
    res.cookies.set('app_setup', 'false', {
      path: '/',
      httpOnly: true,
      sameSite: 'strict',
      secure: !isDev,
    });
    return res;
  }

  if (isActuallySetup && pathname === '/welcome') {
    const res = NextResponse.redirect(new URL('/', request.url));
    res.cookies.set('app_setup', 'true', {
      path: '/',
      httpOnly: true,
      sameSite: 'strict',
      secure: !isDev,
    });
    return res;
  }

  let markSessionOk = false;

  if (isActuallySetup && !isPublic(pathname)) {
    const token = request.cookies.get('session_token')?.value;
    if (!token) {
      const res = NextResponse.redirect(new URL('/login', request.url));
      res.cookies.set('app_setup', 'true', {
        path: '/',
        httpOnly: true,
        sameSite: 'strict',
        secure: !isDev,
      });
      clearSessionOk(res);
      return res;
    }

    const expectedOk = await sessionOkValue(token);
    const providedOk = request.cookies.get(SESSION_OK_COOKIE)?.value ?? '';
    const recentOk = providedOk.length > 0 && timingSafeEqual(providedOk, expectedOk);

    if (!recentOk) {
      try {
        const url = internalUrl('/api/auth/session/validate');

        const res = await fetch(url, {
          redirect: 'error',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });

        if (!res.ok) {
          const response = NextResponse.redirect(new URL('/login', request.url));
          response.cookies.set('app_setup', 'true', {
            path: '/',
            httpOnly: true,
            sameSite: 'strict',
            secure: !isDev,
          });
          clearSessionOk(response);
          return response;
        }

        markSessionOk = true;
      } catch (error) {
        console.error('[Middleware] Session validation failed:', error);
        const response = NextResponse.redirect(new URL('/login', request.url));
        response.cookies.set('app_setup', 'true', {
          path: '/',
          httpOnly: true,
          sameSite: 'strict',
          secure: !isDev,
        });
        clearSessionOk(response);
        return response;
      }
    }
  }

  const response = NextResponse.next();

  if (needsCookieUpdate) {
    response.cookies.set('app_setup', String(isActuallySetup), {
      path: '/',
      httpOnly: true,
      sameSite: 'strict',
      secure: !isDev,
    });
  }

  if (markSessionOk) {
    const token = request.cookies.get('session_token')?.value;
    if (token) {
      response.cookies.set(SESSION_OK_COOKIE, await sessionOkValue(token), {
        path: '/',
        httpOnly: true,
        sameSite: 'lax',
        secure: !isDev,
        maxAge: SESSION_OK_TTL_SECONDS,
      });
    }
  }

  applySecurityHeaders(response);
  return response;
}
