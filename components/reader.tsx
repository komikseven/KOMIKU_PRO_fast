"use client"

import useSWR from "swr"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useMemo, useEffect, useRef, useState, useCallback } from "react"
import {
  getChapter,
  getSeriesBySlug,
  getChaptersByCategory,
  findChapterByNumber,
  chapterNumberToSlug,
  chapterSlugToNumber,
  type Chapter,
  proxyImage,
} from "@/lib/api"
import { saveHistory } from "@/lib/storage"
import { ErrorState } from "@/components/states"
import { CommentSection } from "@/components/comment-section"
import { ChevronLeft, ChevronRight, List, MessageCircle, X, Loader2 } from "lucide-react"

interface Props {
  seriesSlug: string
  chapterSlug: string   // e.g. "chapter-1", "chapter-12-5"
}

export function Reader({ seriesSlug, chapterSlug }: Props) {
  const router = useRouter()

  // ── 1. Resolve series (kita butuh categoryId) ────────────────────────────
  const { data: series } = useSWR(
    ["series-slug", seriesSlug],
    () => getSeriesBySlug(seriesSlug),
    { revalidateOnFocus: false },
  )

  const categoryId = series?.id ?? 0

  // ── 2. Semua chapter series (untuk prev/next & resolve chapterSlug → id) ──
  const { data: siblings, isLoading: siblingsLoading } = useSWR(
    categoryId ? ["siblings", categoryId] : null,
    () => getChaptersByCategory(categoryId, 100),
    { revalidateOnFocus: false },
  )

  const sortedSiblings = useMemo(() => {
    if (!siblings) return null
    return [...siblings].sort(
      (a, b) => (Number.parseFloat(a.chapterNumber) || 0) - (Number.parseFloat(b.chapterNumber) || 0),
    )
  }, [siblings])

  // ── 3. Resolve chapterSlug → Chapter object ──────────────────────────────
  const resolvedChapter = useMemo(() => {
    if (!siblings) return null
    return findChapterByNumber(siblings, chapterSlug) ?? null
  }, [siblings, chapterSlug])

  const resolvedId = resolvedChapter?.id ?? null

  // ── 4. Fetch chapter penuh (images) dari WP API ──────────────────────────
  const {
    data: firstChapter,
    error,
    isLoading: chapterLoading,
    mutate,
  } = useSWR(
    resolvedId ? ["chapter", resolvedId] : null,
    () => getChapter(resolvedId!),
    { revalidateOnFocus: false },
  )

  // ── 5. Stack chapter yang sudah dimuat (continuous reading) ───────────────
  const [loadedChapters, setLoadedChapters] = useState<Chapter[]>([])
  const [appendingAfterId, setAppendingAfterId] = useState<number | null>(null)
  const [appendError, setAppendError] = useState<string | null>(null)

  const initializedForId = useRef<number | null>(null)
  useEffect(() => {
    if (!firstChapter) return
    if (initializedForId.current === firstChapter.id) return
    initializedForId.current = firstChapter.id
    setLoadedChapters([firstChapter])
    setAppendError(null)
  }, [firstChapter])

  // ── Helper prev/next dari sortedSiblings ─────────────────────────────────
  const findNext = useCallback(
    (chId: number, chNum: string): Chapter | null => {
      if (!sortedSiblings) return null
      const idx = sortedSiblings.findIndex((c) => c.id === chId)
      if (idx >= 0) return idx < sortedSiblings.length - 1 ? sortedSiblings[idx + 1] : null
      const num = Number.parseFloat(chNum) || 0
      return sortedSiblings.find((c) => (Number.parseFloat(c.chapterNumber) || 0) > num) ?? null
    },
    [sortedSiblings],
  )

  const findPrev = useCallback(
    (chId: number): Chapter | null => {
      if (!sortedSiblings) return null
      const idx = sortedSiblings.findIndex((c) => c.id === chId)
      return idx > 0 ? sortedSiblings[idx - 1] : null
    },
    [sortedSiblings],
  )

  const lastLoaded = loadedChapters[loadedChapters.length - 1] ?? null
  const nextAfterLast = lastLoaded ? findNext(lastLoaded.id, lastLoaded.chapterNumber) : null

  // ── Helper: buat URL reader dari chapter ─────────────────────────────────
  function readerUrl(c: Chapter): string {
    // Selalu gunakan seriesSlug dari props (sudah di-resolve via route/URL),
    // bukan c.seriesSlug yang berasal dari WP post link dan bisa berbeda
    // dengan WP category slug (misal "around-forty" vs "komik-around-forty")
    return `/komik/${seriesSlug}/${chapterNumberToSlug(c.chapterNumber)}`
  }

  // ── Append chapter berikutnya (tanpa reload) ──────────────────────────────
  const handleContinue = useCallback(
    async (target: Chapter, fromChapterId: number) => {
      setAppendingAfterId(fromChapterId)
      setAppendError(null)
      try {
        const full = await getChapter(target.id)
        setLoadedChapters((prev) => {
          if (prev.some((c) => c.id === full.id)) return prev
          return [...prev, full]
        })
        // Update URL tanpa remount
        const url = readerUrl(full)
        window.history.pushState({ readerBack: true, chapterId: full.id }, "", url)
      } catch {
        setAppendError("Gagal memuat chapter berikutnya. Coba lagi.")
      } finally {
        setAppendingAfterId(null)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seriesSlug],
  )

  // ── Auto-next via scroll ──────────────────────────────────────────────────
  const endOfContentRef = useRef<HTMLDivElement>(null)
  const autoAdvanceLock = useRef<number | null>(null)

  useEffect(() => {
    const el = endOfContentRef.current
    if (!el || !lastLoaded || !nextAfterLast) return
    if (autoAdvanceLock.current === lastLoaded.id) return

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry.isIntersecting) return
        if (autoAdvanceLock.current === lastLoaded.id) return
        const scrollBottom = window.scrollY + window.innerHeight
        const docHeight = document.documentElement.scrollHeight
        if (docHeight - scrollBottom > 80) return
        autoAdvanceLock.current = lastLoaded.id
        handleContinue(nextAfterLast, lastLoaded.id)
      },
      { threshold: 0 },
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [lastLoaded, nextAfterLast, handleContinue])

  // ── Intercept back button → ke halaman detail series ─────────────────────
  useEffect(() => {
    if (!firstChapter) return
    const url = readerUrl(firstChapter)
    window.history.pushState({ readerBack: true, chapterId: firstChapter.id }, "", url)
    const handlePopState = () => {
      router.replace(`/komik/${seriesSlug}`)
    }
    window.addEventListener("popstate", handlePopState)
    return () => window.removeEventListener("popstate", handlePopState)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstChapter?.id, seriesSlug, router])

  // ── Chapter aktif di viewport ─────────────────────────────────────────────
  const [activeChapterId, setActiveChapterId] = useState<number | null>(null)
  const sectionRefs = useRef<Map<number, HTMLDivElement>>(new Map())

  useEffect(() => {
    if (loadedChapters.length === 0) return
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting)
        if (visible.length === 0) return
        visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        const chId = Number(visible[0].target.getAttribute("data-chapter-id"))
        if (chId) setActiveChapterId(chId)
      },
      { rootMargin: "-40% 0px -55% 0px", threshold: 0 },
    )
    for (const el of sectionRefs.current.values()) observer.observe(el)
    return () => observer.disconnect()
  }, [loadedChapters])

  const activeChapter = loadedChapters.find((c) => c.id === activeChapterId) ?? loadedChapters[0] ?? null

  useEffect(() => {
    if (loadedChapters.length === 1) setActiveChapterId(loadedChapters[0].id)
  }, [loadedChapters])

  // ── Simpan history ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!activeChapter) return
    saveHistory({
      seriesId: activeChapter.categoryId,
      seriesTitle: activeChapter.seriesTitle || activeChapter.title,
      seriesSlug: activeChapter.seriesSlug || seriesSlug,
      lastChapterId: activeChapter.id,
      lastChapterNumber: activeChapter.chapterNumber,
      thumbnail: activeChapter.thumbnail,
    })
  }, [activeChapter, seriesSlug])

  // ── Prev / Next floating nav ──────────────────────────────────────────────
  const prev = activeChapter ? findPrev(activeChapter.id) : null
  const next = activeChapter ? findNext(activeChapter.id, activeChapter.chapterNumber) : null

  const [navVisible, setNavVisible] = useState(true)
  const [commentOpen, setCommentOpen] = useState(false)
  const lastScrollY = useRef(0)
  const lastTapTime = useRef(0)

  const showNav = useCallback(() => setNavVisible(true), [])
  const hideNav = useCallback(() => setNavVisible(false), [])

  useEffect(() => {
    const handleScroll = () => {
      const currentY = window.scrollY
      const delta = currentY - lastScrollY.current
      if (delta < -10) showNav()
      else if (delta > 10 && currentY > 80) hideNav()
      lastScrollY.current = currentY
    }
    const handleDoubleTap = (e: TouchEvent) => {
      const now = Date.now()
      if (now - lastTapTime.current < 300) { showNav(); e.preventDefault() }
      lastTapTime.current = now
    }
    window.addEventListener("scroll", handleScroll, { passive: true })
    document.addEventListener("touchend", handleDoubleTap, { passive: false })
    return () => {
      window.removeEventListener("scroll", handleScroll)
      document.removeEventListener("touchend", handleDoubleTap)
    }
  }, [showNav, hideNav])

  const goNext = useCallback(() => {
    if (!next) return
    router.push(readerUrl(next))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next, router, seriesSlug])

  const goPrev = useCallback(() => {
    if (!prev) return
    router.push(readerUrl(prev))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prev, router, seriesSlug])

  // ── Loading / Error ───────────────────────────────────────────────────────
  const isLoading = siblingsLoading || chapterLoading || (!resolvedChapter && !siblings)

  if (isLoading) {
    return (
      <div className="space-y-2 pt-4">
        <div className="mx-auto h-6 w-2/3 animate-pulse rounded bg-muted" />
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="mx-auto aspect-[3/4] w-full max-w-3xl animate-pulse rounded bg-muted" />
        ))}
      </div>
    )
  }

  if (error || (!resolvedChapter && siblings)) {
    const msg = error
      ? (error as Error).message
      : `Chapter "${chapterSlugToNumber(chapterSlug)}" tidak ditemukan dalam series ini.`
    return (
      <div className="space-y-4 pt-4 px-4">
        <ErrorState message={msg} onRetry={() => mutate()} />
        <div className="text-center">
          <Link href={`/komik/${seriesSlug}`} className="text-sm text-primary hover:underline">
            ← Kembali ke halaman komik
          </Link>
        </div>
      </div>
    )
  }

  if (!firstChapter || loadedChapters.length === 0) {
    return (
      <div className="space-y-2 pt-4">
        <div className="mx-auto h-6 w-2/3 animate-pulse rounded bg-muted" />
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="mx-auto aspect-[3/4] w-full max-w-3xl animate-pulse rounded bg-muted" />
        ))}
      </div>
    )
  }

  const title = activeChapter?.seriesTitle || activeChapter?.title || firstChapter.seriesTitle

  return (
    <div className="relative">
      {/* ── Strip judul ATAS ─────────────────────────────────────────────── */}
      <div
        className={`fixed inset-x-0 top-0 z-50 transition-transform duration-300 ease-in-out ${
          navVisible ? "translate-y-0" : "-translate-y-full"
        }`}
      >
        <div className="bg-black/75 backdrop-blur-sm flex items-center gap-2 px-3 py-1.5">
          <Link
            href={`/komik/${seriesSlug}`}
            className="flex-shrink-0 flex items-center justify-center h-7 w-7 rounded-full bg-white/10 text-white hover:bg-white/20 transition"
            aria-label="Kembali ke detail komik"
          >
            <ChevronLeft className="h-4 w-4" />
          </Link>
          <div className="flex-1 min-w-0 text-center">
            <p className="text-[12px] font-bold text-white leading-tight truncate">{title}</p>
            <p className="text-[10px] text-white/55 leading-tight">
              Chapter {activeChapter?.chapterNumber || "?"}
            </p>
          </div>
          <div className="flex-shrink-0 w-7" />
        </div>
      </div>

      {/* ── Konten komik ─────────────────────────────────────────────────── */}
      <div className="bg-background">
        {loadedChapters.map((ch, chIdx) => {
          const isLastLoaded = chIdx === loadedChapters.length - 1
          const upcomingNext = isLastLoaded ? nextAfterLast : null

          return (
            <div
              key={ch.id}
              ref={(el) => {
                if (el) sectionRefs.current.set(ch.id, el)
                else sectionRefs.current.delete(ch.id)
              }}
              data-chapter-id={ch.id}
            >
              {chIdx > 0 && (
                <div className="flex items-center gap-3 px-4 py-5">
                  <div className="h-px flex-1 bg-border" />
                  <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap">
                    Chapter {ch.chapterNumber || "?"}
                  </span>
                  <div className="h-px flex-1 bg-border" />
                </div>
              )}

              <div className="mx-auto flex max-w-3xl flex-col">
                {ch.images.length === 0 ? (
                  <p className="p-10 text-center text-sm text-muted-foreground">
                    Tidak ada gambar pada chapter ini.
                  </p>
                ) : (
                  ch.images.map((src, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={i}
                      src={proxyImage(src) || "/placeholder.svg"}
                      alt={`${ch.seriesTitle || ch.title} - halaman ${i + 1}`}
                      loading="lazy"
                      crossOrigin="anonymous"
                      className="w-full min-h-[200px] bg-muted"
                      style={{ contentVisibility: "auto" }}
                    />
                  ))
                )}
              </div>

              {isLastLoaded && !upcomingNext && (
                <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                  Ini adalah chapter terbaru yang tersedia.
                </p>
              )}
              {isLastLoaded && upcomingNext && appendingAfterId === ch.id && (
                <div className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Memuat Chapter {upcomingNext.chapterNumber || "?"}...
                </div>
              )}
              {appendError && isLastLoaded && (
                <p className="px-4 py-4 text-center text-xs text-destructive">{appendError}</p>
              )}

              {isLastLoaded && <div ref={endOfContentRef} className="h-1" />}
            </div>
          )
        })}
      </div>

      {/* ── Drawer Komentar ──────────────────────────────────────────────── */}
      {commentOpen && activeChapter && (
        <div className="fixed inset-0 z-[60] flex flex-col justify-end">
          <div className="absolute inset-0 bg-black/50" onClick={() => setCommentOpen(false)} />
          <div className="relative bg-card rounded-t-2xl max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border flex-shrink-0">
              <span className="text-sm font-semibold text-foreground">
                Komentar Chapter {activeChapter.chapterNumber || ""}
              </span>
              <button
                onClick={() => setCommentOpen(false)}
                className="flex items-center justify-center h-7 w-7 rounded-full bg-muted text-muted-foreground hover:text-foreground transition"
                aria-label="Tutup komentar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="overflow-y-auto px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <CommentSection postId={activeChapter.id} />
            </div>
          </div>
        </div>
      )}

      {/* ── Floating nav BAWAH ───────────────────────────────────────────── */}
      <div
        className={`fixed inset-x-0 bottom-0 z-50 transition-transform duration-300 ease-in-out ${
          navVisible ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div className="bg-card/95 backdrop-blur border-t border-border shadow-[0_-4px_20px_rgba(0,0,0,0.12)]">
          <div className="mx-auto flex max-w-md items-center justify-between gap-1.5 px-3 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
            <button
              onClick={goPrev}
              disabled={!prev}
              className="flex items-center gap-0.5 rounded border border-border bg-background px-3 py-1.5 text-[12px] font-medium text-foreground transition hover:border-primary/40 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>

            <Link
              href={`/komik/${seriesSlug}`}
              className="flex items-center gap-1 rounded bg-secondary px-3 py-1.5 text-[12px] font-medium text-secondary-foreground transition hover:opacity-90"
            >
              <List className="h-3.5 w-3.5" />
              Daftar Chapter
            </Link>

            <button
              onClick={() => setCommentOpen(true)}
              aria-label="Buka komentar"
              className="flex items-center justify-center rounded border border-border bg-background p-1.5 text-foreground transition hover:border-primary/40"
            >
              <MessageCircle className="h-4 w-4" />
            </button>

            <button
              onClick={goNext}
              disabled={!next}
              className="flex items-center gap-0.5 rounded border border-border bg-background px-3 py-1.5 text-[12px] font-medium text-foreground transition hover:border-primary/40 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
