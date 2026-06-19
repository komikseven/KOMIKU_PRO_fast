import type { Metadata } from "next"
import { ComikDetail } from "@/components/komik-detail"

const SITE_BASE = "https://komik7.my.id"
const APP_DOMAIN = process.env.NEXT_PUBLIC_APP_URL || "https://komiku.vercel.app"

async function fetchSeriesMeta(slug: string) {
  try {
    // Fetch dari WP categories API untuk nama series
    const res = await fetch(
      `${SITE_BASE}/wp-json/wp/v2/categories?slug=${encodeURIComponent(slug)}&_fields=id,name,slug,description&per_page=1`,
      { headers: { "User-Agent": "Mozilla/5.0" }, next: { revalidate: 3600 } }
    )
    if (!res.ok) return null
    const data = await res.json()
    if (!Array.isArray(data) || data.length === 0) return null
    return data[0] as { id: number; name: string; slug: string; description?: string }
  } catch {
    return null
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const series = await fetchSeriesMeta(slug)

  const title = series
    ? `${series.name} - Baca Komik Online | KOMIKU`
    : "Baca Komik Online | KOMIKU"

  const description = series?.description
    ? series.description.replace(/<[^>]+>/g, "").slice(0, 160)
    : `Baca komik ${slug.replace(/-/g, " ")} bahasa Indonesia lengkap dan gratis di KOMIKU.`

  const url = `${APP_DOMAIN}/komik/${slug}`

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: "KOMIKU",
      type: "website",
      locale: "id_ID",
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  }
}

export default async function KomikPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  return (
    <div className="min-h-screen bg-background">
      <ComikDetail seriesSlug={slug} />
    </div>
  )
}
