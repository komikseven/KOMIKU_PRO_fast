import { NextRequest, NextResponse } from "next/server"
import { cached, TTL } from "@/lib/redis"

export const runtime = "nodejs"

const SITE_BASE = "https://komik7.my.id"

function decodeHtml(text: string): string {
  return (text || "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
    .replace(/&#8217;/g, "'").replace(/&#8211;/g, "-").replace(/&nbsp;/g, " ")
}

async function scrapeList(targetUrl: string) {
  const res = await fetch(targetUrl, {
    headers: { "User-Agent": "Mozilla/5.0" },
    next: { revalidate: 1800 },
  })
  if (!res.ok) return { series: [], totalPages: 1 }
  const html = await res.text()

  const seen = new Set<string>()
  const series: Array<{
    id: number; name: string; slug: string; count: number;
    thumbnail?: string; mangaType?: string
  }> = []

  function extractImgSrc(imgTag: string): string | undefined {
    const dataSrc = imgTag.match(/data-src="([^"]+)"/)
    if (dataSrc) return dataSrc[1]
    const src = imgTag.match(/\bsrc="([^"]+)"/)
    return src ? src[1] : undefined
  }

  const cardBlockRegex = /href="https?:\/\/komik7\.my\.id\/manga\/([^/]+)\/"[^>]*>([\s\S]{0,2000}?)<\/a>/gi
  let m: RegExpExecArray | null
  while ((m = cardBlockRegex.exec(html)) !== null) {
    const slug = m[1]
    const block = m[2]
    if (!slug || slug === "manga" || seen.has(slug)) continue

    const titleMatch = block.match(/<img[^>]+title="([^"]+)"/)
    if (!titleMatch) continue
    const rawName = decodeHtml(titleMatch[1])

    const imgTagMatch = block.match(/<img[^>]+>/)
    const thumbnail = imgTagMatch ? extractImgSrc(imgTagMatch[0]) : undefined

    const typeMatch = block.match(/\?[^"]*type=(Manga|Manhwa|Manhua)/i)
    const mangaType = typeMatch ? typeMatch[1] : undefined

    seen.add(slug)
    series.push({
      id: series.length + 1,
      name: rawName.replace(/^Komik\s+/i, ""),
      slug,
      count: 0,
      thumbnail,
      mangaType,
    })
  }

  if (series.length === 0) {
    const hrefMatches = [...html.matchAll(/href="(https?:\/\/komik7\.my\.id\/manga\/([^/]+)\/)"[^>]*>\s*(<img[^>]+>)/gi)]
    for (const hm of hrefMatches) {
      const slug = hm[2]
      const imgTag = hm[3]
      const titleMatch = imgTag.match(/title="([^"]+)"/)
      if (!titleMatch) continue
      const rawName = decodeHtml(titleMatch[1])
      if (!slug || slug === "manga" || seen.has(slug)) continue
      seen.add(slug)
      series.push({
        id: series.length + 1,
        name: rawName.replace(/^Komik\s+/i, ""),
        slug,
        count: 0,
        thumbnail: extractImgSrc(imgTag),
      })
    }
  }

  const pageNums = [...html.matchAll(/\/page\/(\d+)\//g)].map(pm => parseInt(pm[1]))
  const maxPage = pageNums.length > 0 ? Math.max(...pageNums) : 1
  const currentPageMatch = targetUrl.match(/\/page\/(\d+)/)
  const currentPage = currentPageMatch ? parseInt(currentPageMatch[1]) : 1
  const totalPages = Math.max(maxPage, currentPage)

  return { series, totalPages }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const targetUrl = searchParams.get("url")
  if (!targetUrl) return NextResponse.json({ series: [], totalPages: 1 })

  try {
    // Cache key berdasarkan URL target
    const cacheKey = `komiku:list:v1:${Buffer.from(targetUrl).toString("base64").slice(0, 80)}`
    const result = await cached(cacheKey, TTL.series, () => scrapeList(targetUrl))
    return NextResponse.json(result)
  } catch (e) {
    console.error("scrape-list error:", e)
    return NextResponse.json({ series: [], totalPages: 1 })
  }
}
