import { redirect } from "next/navigation"

// Route lama — redirect permanen ke format SEO baru
export default async function OldChapterRoute({
  params,
}: {
  params: Promise<{ slug: string; chapter: string }>
}) {
  const { slug, chapter } = await params
  redirect(`/komik/${slug}/${chapter}`)
}
