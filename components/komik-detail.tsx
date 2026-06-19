"use client"

import useSWR from "swr"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useEffect, useRef } from "react"
import {
  getSeriesBySlug,
  getChaptersByCategory,
  MANGA_TYPES,
  type Chapter,
  type Genre,
  formatDate,
  proxyImage,
  chapterNumberToSlug,
} from "@/lib/api"
import { useFavorites, useHistory } from "@/lib/storage"
import { ErrorState } from "@/components/states"
import { CommentSection } from "@/components/comment-section"
import { ChevronLeft, ChevronRight, Clock, BookOpen, Flame, Star, Tag, CheckCircle2 } from "lucide-react"

interface Props {
  seriesSlug: string
}

export function ComikDetail({ seriesSlug }: Props) {
  const router = useRouter()

  const { data: series, error: seriesError } = useSWR(
    ["series-slug", seriesSlug],
    () => getSeriesBySlug(seriesSlug),
    { revalidateOnFocus: false },
  )

  const seriesId = series?.id ?? 0

  const { data: chapters, isLoading: chaptersLoading } = useSWR(
    seriesId ? ["chapters", seriesId] : null,
    () => getChaptersByCategory(seriesId),
    { revalidateOnFocus: false },
  )

  const genres: Genre[] = series?.genres ?? []

  const list: Chapter[] = chapters ?? []
  const thumbnail = series?.thumbnail || list[0]?.thumbnail
  // list di-sort desc (terbaru duluan), jadi chapter pertama = index terakhir
  const firstChapter = list[list.length - 1]
  const lastChapter = list[0]

  const isLoading = !series && !seriesError

  const { isFavorite, toggleFavorite, ready: favReady } = useFavorites()
  const bookmarked = favReady && series ? isFavorite(series.id) : false
  function onToggleFav(e: React.MouseEvent) {
    e.preventDefault()
    if (!series) return
    toggleFavorite({ id: series.id, name: series.name, slug: series.slug, thumbnail, count: series.count })
  }

  // Intercept hardware back → ke Home
  useEffect(() => {
    window.history.pushState({ komikDetail: true }, "")
    const handlePopState = () => router.replace("/")
    window.addEventListener("popstate", handlePopState)
    return () => window.removeEventListener("popstate", handlePopState)
  }, [router])

  // Helper — buat href reader dari chapter
  // Selalu pakai seriesSlug dari props (slug WP category yang benar),
  // bukan c.seriesSlug dari WP post link yang bisa berbeda.
  function chapterHref(c: Chapter): string {
    return `/komik/${seriesSlug}/${chapterNumberToSlug(c.chapterNumber)}`
  }

  if (seriesError) {
    return <ErrorState message={(seriesError as Error).message} onRetry={() => {}} />
  }

  return (
    <>
      {/* Back button */}
      <div className="fixed top-0 inset-x-0 z-40 pointer-events-none">
        <div className="pointer-events-auto inline-flex p-3">
          <button
            onClick={() => router.replace("/")}
            className="flex items-center justify-center h-8 w-8 rounded-full bg-black/50 text-white backdrop-blur-sm"
            aria-label="Kembali"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        </div>
      </div>

      <section className="pb-28">
        {isLoading ? (
          <HeroSkeleton />
        ) : (
          <>
            {/* ── BANNER ── */}
            <div className="w-full bg-muted h-36 md:h-44 overflow-hidden">
              <div className="relative mx-auto h-full max-w-2xl overflow-hidden">
                {thumbnail && (
                  <>
                    <img
                      src={proxyImage(thumbnail)}
                      alt=""
                      aria-hidden
                      crossOrigin="anonymous"
                      className="absolute inset-0 h-full w-full object-cover scale-110 blur-sm opacity-40"
                    />
                    <img
                      src={proxyImage(thumbnail)}
                      alt=""
                      aria-hidden
                      crossOrigin="anonymous"
                      className="absolute inset-0 h-full w-full object-contain"
                    />
                  </>
                )}
                <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-background" />
              </div>
            </div>

            {/* ── KONTEN ── */}
            <div className="mx-auto w-full max-w-2xl relative px-4 -mt-10 space-y-4">

              {/* Cover + title row */}
              <div className="flex gap-4 items-end">
                <div className="relative h-28 w-20 md:h-36 md:w-24 shrink-0 overflow-hidden rounded-xl border-2 border-background shadow-xl bg-muted">
                  {thumbnail ? (
                    <img src={proxyImage(thumbnail)} alt={series?.name} crossOrigin="anonymous" className="h-full w-full object-cover" />
                  ) : (
                    <div className="h-full w-full animate-pulse bg-muted" />
                  )}
                </div>

                <div className="flex flex-1 flex-col gap-1.5 min-w-0 pb-1">
                  <h1 className="text-base md:text-xl font-bold leading-snug text-foreground line-clamp-2">
                    {series?.name ?? "Memuat..."}
                  </h1>
                  <MangaTypeBadge mangaType={series?.mangaType} genres={genres ?? []} />
                  <div className="flex flex-wrap gap-1 mt-0.5">
                    {genres && genres.length > 0 &&
                      genres
                        .filter((g) => !MANGA_TYPES.some((t) => t.slug === g.slug.toLowerCase()))
                        .slice(0, 2)
                        .map((g) => (
                          <Link key={g.id} href={`/genre/${g.slug}`} className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-secondary-foreground">
                            {g.name}
                          </Link>
                        ))
                    }
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onToggleFav}
                  aria-label={bookmarked ? "Hapus dari favorit" : "Tambah ke favorit"}
                  aria-pressed={bookmarked}
                  className={`mb-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all shadow-sm ${bookmarked ? "bg-[#1C3A6B] text-white" : "bg-card border border-border text-muted-foreground hover:text-[#1C3A6B]"}`}
                >
                  <Flame className={`h-4 w-4 ${bookmarked ? "fill-[#E8B423] text-[#E8B423]" : ""}`} strokeWidth={2} />
                </button>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-3 gap-2">
                {[
                  { icon: <Star className="h-4 w-4 text-yellow-400" />, label: "Rating", value: series?.score ?? "–" },
                  { icon: <Clock className="h-4 w-4 text-primary" />, label: "Status", value: series?.status ?? "–" },
                  { icon: <BookOpen className="h-4 w-4 text-muted-foreground" />, label: "Chapter", value: `${series?.count || list.length}` },
                ].map((s) => (
                  <div key={s.label} className="flex flex-col items-center gap-1 rounded-xl bg-muted/60 py-3 px-2 text-center border border-border">
                    {s.icon}
                    <span className="text-[10px] text-muted-foreground">{s.label}</span>
                    <span className="text-sm font-bold text-foreground">{s.value}</span>
                  </div>
                ))}
              </div>

              {/* Sinopsis */}
              <SynopsisBlock text={series?.description || ""} />

              {/* Genres */}
              {genres && genres.length > 0 && (
                <div>
                  <div className="flex items-center gap-1.5 mb-2">
                    <Tag className="h-3.5 w-3.5 text-primary" />
                    <span className="text-xs font-semibold text-foreground uppercase tracking-wide">Genre</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {genres.map((g) => (
                      <Link key={g.id} href={`/genre/${g.slug}`} className="rounded-full border border-border bg-muted/60 px-3 py-1 text-xs font-medium text-foreground hover:border-primary/40 hover:text-primary transition-colors">
                        {g.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Daftar Chapter */}
              <ChapterListBlock
                list={list}
                isLoading={chaptersLoading}
                seriesSlug={seriesSlug}
                chapterHref={chapterHref}
              />

              {/* Komentar series */}
              <div className="pt-2 border-t border-border">
                <p className="text-xs text-muted-foreground mb-3">
                  Diskusi tentang komik <span className="font-medium text-foreground">{series?.name}</span> secara umum.
                </p>
                <CommentSection postId={series?.wpPostId} />
              </div>
            </div>
          </>
        )}
      </section>

      {/* ── Floating bottom bar ── */}
      {series && list.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-50 bg-card border-t border-border shadow-[0_-2px_12px_rgba(15,23,42,0.08)]">
          <div className="mx-auto flex max-w-2xl gap-2 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <Link
              href={firstChapter ? chapterHref(firstChapter) : "#"}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-border bg-background py-2.5 text-sm font-medium text-foreground transition hover:border-primary/40"
            >
              <BookOpen className="h-4 w-4" />
              Baca Ch. 1
            </Link>
            <Link
              href={lastChapter ? chapterHref(lastChapter) : "#"}
              className="flex flex-[2] items-center justify-center gap-2 rounded-lg bg-primary py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
            >
              <ChevronRight className="h-4 w-4" />
              Baca Terbaru
            </Link>
          </div>
        </div>
      )}
    </>
  )
}


// ── MangaTypeBadge ──────────────────────────────────────────────────────────
function MangaTypeBadge({ mangaType, genres }: { mangaType?: string; genres: Genre[] }) {
  const typeFromCategory = mangaType
    ? MANGA_TYPES.find((t) => mangaType.toLowerCase().includes(t.slug))
    : undefined

  const typeFromTags = !typeFromCategory
    ? MANGA_TYPES.find((t) =>
        genres.some((g) =>
          g.slug.includes(t.slug) || g.name.toLowerCase().includes(t.slug)
        )
      )
    : undefined

  const type = typeFromCategory ?? typeFromTags
  if (!type) return null

  const countryCode = type.slug === "manga" ? "jp" : type.slug === "manhwa" ? "kr" : "cn"

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
      <img
        src={`https://flagcdn.com/w40/${countryCode}.png`}
        alt={type.label}
        width={18}
        height={12}
        className="rounded-sm object-cover"
      />
      {type.label}
    </span>
  )
}

// ── SynopsisBlock ───────────────────────────────────────────────────────────
function SynopsisBlock({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isEmpty = !text || text.trim().length === 0

  function handleExpand() {
    setExpanded(true)
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => setExpanded(false), 5000)
  }

  function handleCollapse() {
    if (timerRef.current) clearTimeout(timerRef.current)
    setExpanded(false)
  }

  useEffect(() => {
    return () => { if (timerRef.current) clearTimeout(timerRef.current) }
  }, [])

  return (
    <div>
      <div className="flex items-center gap-1.5 mb-2">
        <Tag className="h-3.5 w-3.5 text-primary" />
        <span className="text-xs font-semibold text-foreground uppercase tracking-wide">Sinopsis</span>
      </div>
      {isEmpty ? (
        <p className="text-sm leading-relaxed text-muted-foreground italic">Sinopsis belum tersedia.</p>
      ) : (
        <>
          <p className={`text-sm leading-relaxed text-muted-foreground transition-all duration-300 ${expanded ? "" : "line-clamp-2"}`}>
            {text}
          </p>
          <button
            onClick={expanded ? handleCollapse : handleExpand}
            className="mt-1 text-xs font-medium text-primary hover:underline"
          >
            {expanded ? "Sembunyikan" : "Baca selengkapnya"}
          </button>
        </>
      )}
    </div>
  )
}

// ── ChapterListBlock ─────────────────────────────────────────────────────────
function ChapterListBlock({
  list,
  isLoading,
  seriesSlug,
  chapterHref,
}: {
  list: Chapter[]
  isLoading: boolean
  seriesSlug: string
  chapterHref: (c: Chapter) => string
}) {
  const [showAll, setShowAll] = useState(false)
  const MAX_VISIBLE = 5
  const visible = showAll ? list : list.slice(0, MAX_VISIBLE)

  const { history, ready: historyReady } = useHistory()
  // Tandai chapter yang sudah dibaca berdasarkan seriesSlug + chapterNumber
  const readNumbers = new Set<string>()
  if (historyReady) {
    const entry = history.find((h) => h.seriesSlug === seriesSlug || h.seriesId === list[0]?.seriesId)
    if (entry) {
      // Mark semua chapter dengan number <= lastChapterNumber sebagai sudah dibaca
      const lastNum = parseFloat(entry.lastChapterNumber) || 0
      list.forEach((c) => {
        if ((parseFloat(c.chapterNumber) || 0) <= lastNum) {
          readNumbers.add(c.chapterNumber)
        }
      })
    }
  }

  return (
    <div>
      <div className="text-sm font-semibold text-foreground mb-3 pt-1">Daftar Chapter</div>
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <p className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
          Belum ada chapter.
        </p>
      ) : (
        <>
          <div className="space-y-2">
            {visible.map((c) => {
              const isRead = readNumbers.has(c.chapterNumber)
              return (
                <Link
                  key={c.id}
                  href={chapterHref(c)}
                  className={`group flex items-center justify-between gap-3 rounded-xl border px-4 py-3.5 transition hover:shadow-sm ${
                    isRead
                      ? "border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-500/50"
                      : "border-border bg-card hover:border-primary/40"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isRead && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />}
                    <span className={`font-medium text-sm ${isRead ? "text-emerald-600 dark:text-emerald-400" : "text-foreground group-hover:text-primary"}`}>
                      Chapter {c.chapterNumber || "?"}
                    </span>
                  </div>
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground shrink-0">
                    <Clock className="h-3.5 w-3.5" />
                    {formatDate(c.date)}
                  </span>
                </Link>
              )
            })}
          </div>
          {list.length > MAX_VISIBLE && (
            <button
              onClick={() => setShowAll(!showAll)}
              className="mt-3 w-full rounded-xl border border-border bg-muted/60 py-3 text-sm font-medium text-foreground hover:border-primary/40 hover:text-primary transition-colors"
            >
              {showAll ? "Sembunyikan chapter" : `Lihat semua ${list.length} chapter`}
            </button>
          )}
        </>
      )}
    </div>
  )
}

function HeroSkeleton() {
  return (
    <div>
      <div className="h-36 w-full animate-pulse bg-muted" />
      <div className="px-4 -mt-10 space-y-4">
        <div className="flex gap-4 items-end">
          <div className="h-28 w-20 shrink-0 animate-pulse rounded-xl bg-muted border-2 border-background" />
          <div className="flex flex-1 flex-col gap-2 pb-1">
            <div className="h-5 w-3/4 animate-pulse rounded bg-muted" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-muted" />
          </div>
          <div className="mb-1 h-9 w-9 animate-pulse rounded-full bg-muted shrink-0" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-muted" />)}
        </div>
        <div className="h-16 animate-pulse rounded-xl bg-muted" />
      </div>
    </div>
  )
}
