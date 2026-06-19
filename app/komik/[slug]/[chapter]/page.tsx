import type { Metadata } from "next"
import { Reader } from "@/components/reader"

const APP_DOMAIN = process.env.NEXT_PUBLIC_APP_URL || "https://komiku.vercel.app"

function formatChapterTitle(slug: string, chapterSlug: string): string {
  const seriesName = slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ")
  const chapterNum = chapterSlug.replace(/^chapter-/i, "")
  return `${seriesName} Chapter ${chapterNum}`
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; chapter: string }>
}): Promise<Metadata> {
  const { slug, chapter } = await params
  const chapterTitle = formatChapterTitle(slug, chapter)
  const title = `${chapterTitle} - Baca Online | KOMIKU`
  const description = `Baca ${chapterTitle} bahasa Indonesia lengkap dan gratis di KOMIKU.`
  const url = `${APP_DOMAIN}/komik/${slug}/${chapter}`

  return {
    title,
    description,
    alternates: { canonical: url },
    robots: {
      index: true,
      follow: true,
    },
    openGraph: {
      title,
      description,
      url,
      siteName: "KOMIKU",
      type: "article",
      locale: "id_ID",
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  }
}

export default async function ChapterPage({
  params,
}: {
  params: Promise<{ slug: string; chapter: string }>
}) {
  const { slug, chapter } = await params
  return (
    <div className="min-h-screen bg-background">
      <Reader seriesSlug={slug} chapterSlug={chapter} />
    </div>
  )
}
