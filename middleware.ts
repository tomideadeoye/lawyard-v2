import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { blockedCountriesFromEnv, guard } from './lib/edge-guard'

const adminRoutes = ['/admin']
const publicAdminRoutes = ['/admin/login', '/admin/auth/callback']
// Files served from the app root on every host. Without these the directory
// rewrite turns /robots.txt into /directory/robots.txt and it 404s.
const NON_DIRECTORY_PREFIXES = ['/admin', '/_next', '/api', '/ads', '/feed.xml', '/sitemap.xml', '/robots.txt', '/ads.txt', '/product-owner']
const STATIC_EXT = /\.(?:png|jpg|jpeg|gif|ico|svg|css|js|woff2?|ttf|eot|pdf|webp|avif|mp4|webm|ogg|mp3|wav)$/i

export async function middleware(request: NextRequest) {
  // Cost control first. A refused request never reaches a render, a cache walk
  // or a database call — this is the only place where saying no is free.
  const verdict = guard({
    userAgent: request.headers.get('user-agent'),
    country: request.headers.get('x-vercel-ip-country'),
    asn: request.headers.get('x-vercel-ip-as-number'),
    pathname: request.nextUrl.pathname,
    blockedCountries: blockedCountriesFromEnv(process.env.EDGE_BLOCKED_COUNTRIES),
  })
  if (verdict.block) {
    return new NextResponse('Forbidden', {
      status: 403,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'public, max-age=86400',
        'x-guard': verdict.reason,
      },
    })
  }

  const { pathname: requestPath, search } = request.nextUrl
  // `/signin` was the link the news header shipped; the route has always been
  // `/login`. Normalise it here so every branch below sees one path.
  const pathname = requestPath === '/signin' ? '/login' : requestPath
  const host = request.headers.get('host') || ''
  const forwardedHost = request.headers.get('x-forwarded-host') || ''
  // preview.lawyard.org is a review copy of the main site: the same routes as
  // lawyard-v2.vercel.app, never indexed, so a demo cannot surface in search.
  const isPreviewHost = host.startsWith('preview.') || forwardedHost.startsWith('preview.')
  const isDirectoryHost =
    host === 'directory.lawyard.org' ||
    host.endsWith('.directory.lawyard.org') ||
    forwardedHost.includes('directory.lawyard.org')
  const isLocalDev = host.startsWith('localhost')

  // One canonical hostname. WordPress canonicalised on `www` and that is what
  // the index holds; serving the apex as well would split every article across
  // two URLs at the exact moment we are trying to consolidate them.
  if (!isLocalDev && (host === 'lawyard.org' || forwardedHost === 'lawyard.org')) {
    return NextResponse.redirect(`https://www.lawyard.org${pathname}${search}`, 308)
  }

  // Any host that is not a canonical public address must stay out of the index:
  // a review copy of the news site competing with WordPress is duplicate content.
  const isReviewHost = isPreviewHost || host.endsWith('.vercel.app') || forwardedHost.endsWith('.vercel.app')

  const noIndex = (response: NextResponse) => {
    if (isReviewHost) response.headers.set('x-robots-tag', 'noindex, nofollow')
    return response
  }

  if (STATIC_EXT.test(pathname)) return NextResponse.next()

  // Search-engine files belong to a host, not to the build. One deployment does
  // two jobs: the directory answers on its own origin, the reader answers here.
  // `app/robots.ts` and `app/sitemap.ts` describe the directory, so the news host
  // is rewritten to its own pair. Without this, www publishes the marketplace's
  // sitemap and eleven thousand articles look deleted.
  if (!isDirectoryHost && !isLocalDev) {
    if (pathname === '/robots.txt') {
      const url = request.nextUrl.clone()
      url.pathname = '/robots-news.txt'
      return noIndex(NextResponse.rewrite(url))
    }
    if (pathname === '/sitemap.xml') {
      const url = request.nextUrl.clone()
      url.pathname = '/sitemap-news.xml'
      return noIndex(NextResponse.rewrite(url))
    }
  }

  if (isDirectoryHost || isLocalDev) {
    if (NON_DIRECTORY_PREFIXES.some(p => pathname.startsWith(p))) return noIndex(NextResponse.next())
    const url = request.nextUrl.clone()
    url.pathname = pathname === '/' ? '/directory' : `/directory${pathname}`
    url.search = search
    return noIndex(NextResponse.rewrite(url))
  }

  let supabaseResponse = NextResponse.next({ request })

  // Account surfaces live on the directory host. Reached from the news host they
  // are a dead end, and rewriting them locally would mint a session with the
  // wrong cookie jar — so send the browser to the origin that owns the account.
  // (`/signin` was the link the news header shipped; keep it working.)
  if (!isLocalDev && ['/login', '/signup'].some(p => pathname === p || pathname.startsWith(`${p}/`))) {
    const site = (process.env.NEXT_PUBLIC_SITE_URL ?? '').trim().replace(/\/+$/, '')
    if (site) return NextResponse.redirect(`${site}${pathname}${search}`)
  }

  if (pathname.startsWith('/directory')) {
    const url = `https://directory.lawyard.org${pathname.replace(/^\/directory/, '') || '/'}${search}`
    return NextResponse.redirect(url)
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  const isAdminRoute = adminRoutes.some(route => pathname.startsWith(route))
  const isPublicAdminRoute = publicAdminRoutes.some(route => pathname.startsWith(route))

  if (isAdminRoute && !isPublicAdminRoute) {
    if (!user) {
      const url = request.nextUrl.clone()
      url.pathname = '/admin/login'
      return NextResponse.redirect(url)
    }

    if (user.app_metadata?.role !== 'admin') {
      const url = request.nextUrl.clone()
      url.pathname = '/admin/login'
      return NextResponse.redirect(url)
    }
  }

  return noIndex(supabaseResponse)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
