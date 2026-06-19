import { type NextRequest, NextResponse } from "next/server"

export const runtime = "edge"

const ALLOWED_HOSTS = new Set([
  "komik7.my.id",
  "i0.wp.com", "i1.wp.com", "i2.wp.com", "i3.wp.com",
  "komiku.org", "img.komiku.org", "cdn.komiku.org",
])

export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get("url")
  if (!url) return new NextResponse("Missing url", { status: 400 })

  let target: URL
  try {
    target = new URL(url)
  } catch {
    return new NextResponse("Invalid url", { status: 400 })
  }

  if (target.protocol !== "http:" && target.protocol !== "https:") {
    return new NextResponse("Invalid protocol", { status: 400 })
  }

  const hostname = target.hostname
  const isAllowed = ALLOWED_HOSTS.has(hostname) || /^i\d+\.wp\.com$/.test(hostname)
  if (!isAllowed) return new NextResponse("Forbidden", { status: 403 })

  const referer = hostname.includes("komik7.my.id") || /^i\d+\.wp\.com$/.test(hostname)
    ? "https://komik7.my.id/"
    : "https://komiku.org/"

  try {
    const upstream = await fetch(target.toString(), {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "Referer": referer,
        "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      },
    })

    if (!upstream.ok || !upstream.body) {
      return new NextResponse("Upstream error", { status: upstream.status || 502 })
    }

    const contentType = upstream.headers.get("content-type") ?? "image/jpeg"

    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        // Cache 7 hari di browser, 30 hari di Vercel Edge CDN
        "Cache-Control": "public, max-age=604800, s-maxage=2592000, stale-while-revalidate=86400",
        "Vary": "Accept",
      },
    })
  } catch {
    return new NextResponse("Fetch failed", { status: 502 })
  }
}
