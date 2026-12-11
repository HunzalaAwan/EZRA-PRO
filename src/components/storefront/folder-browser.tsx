'use client'

import * as React from 'react'
import Image from 'next/image'
import { ArrowRight, ChevronRight, FolderOpen, Home } from 'lucide-react'

import { Reveal } from '@/components/motion/reveal'
import { StaggerGroup, StaggerItem } from '@/components/motion/stagger'
import type { StorefrontFolder } from '@/lib/storefront-settings'
import { cn, formatNumber, pluralize } from '@/lib/utils'
import type { Activity } from '@/types'

/* ==========================================================================
   Folder browser — the storefront's activities in the business's own
   folders. The top shows its folders as photo tiles; a folder opens to its
   subfolders and its activities, with a trail back up. Activities in no
   folder show under "More to book", so nothing goes missing. The open
   folder lives in the URL (?folder=), so a folder can be linked to and the
   browser's Back button steps back out.
   ========================================================================== */

export interface FolderBrowserProps {
  folders: StorefrontFolder[]
  activities: Activity[]
  /** The usual activity grid, as the catalogue draws it. */
  grid: (items: Activity[], key: string) => React.ReactNode
  /** An activity's first photo, for a folder without its own. */
  imageOf: (activity: Activity) => string | undefined
}

const readFolder = () => {
  try {
    return new URLSearchParams(window.location.search).get('folder')
  } catch {
    return null
  }
}

export function FolderBrowser({ folders, activities, grid, imageOf }: FolderBrowserProps) {
  const sectionRef = React.useRef<HTMLDivElement>(null)
  const [openId, setOpenId] = React.useState<string | null>(null)
  React.useEffect(() => {
    setOpenId(readFolder())
    const onPop = () => setOpenId(readFolder())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const byId = React.useMemo(() => new Map(activities.map((activity) => [activity.id, activity])), [activities])
  const childrenOf = (id: string | null) => folders.filter((folder) => folder.parentId === id && folder.name.trim())
  const current = openId ? folders.find((folder) => folder.id === openId) : undefined

  /** Every activity in a folder and the folders inside it, once each. */
  const deepActivities = React.useCallback(
    (folder: StorefrontFolder, seen = new Set<string>()): Activity[] => {
      if (seen.has(folder.id)) return []
      seen.add(folder.id)
      const own = folder.activityIds.map((id) => byId.get(id)).filter((activity): activity is Activity => Boolean(activity))
      const inner = folders.filter((entry) => entry.parentId === folder.id).flatMap((entry) => deepActivities(entry, seen))
      return [...new Map([...own, ...inner].map((activity) => [activity.id, activity])).values()]
    },
    [byId, folders],
  )

  const open = (id: string | null) => {
    setOpenId(id)
    try {
      const url = new URL(window.location.href)
      if (id) url.searchParams.set('folder', id)
      else url.searchParams.delete('folder')
      url.hash = 'experiences'
      window.history.pushState(null, '', url)
    } catch {
      /* the folder still opens without the URL */
    }
    const top = sectionRef.current?.getBoundingClientRect().top ?? 0
    if (top < 0) sectionRef.current?.scrollIntoView({ block: 'start' })
  }

  // The trail from the top to the open folder.
  const trail: StorefrontFolder[] = []
  for (let step = current; step && trail.length < 8; step = step.parentId ? folders.find((folder) => folder.id === step!.parentId) : undefined) trail.unshift(step)

  const tiles = childrenOf(current?.id ?? null)
  const here = current ? current.activityIds.map((id) => byId.get(id)).filter((activity): activity is Activity => Boolean(activity)) : []
  const filed = new Set(folders.flatMap((folder) => folder.activityIds))
  const loose = current ? [] : activities.filter((activity) => !filed.has(activity.id))

  return (
    <div ref={sectionRef} className="scroll-mt-28">
      {/* ---------- the trail ---------- */}
      {current ? (
        <nav aria-label="Folders" className="mt-8 flex flex-wrap items-center gap-1 text-sm">
          <button
            type="button"
            onClick={() => open(null)}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-medium text-primary hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-primary"
          >
            <Home className="size-4" aria-hidden="true" />
            All
          </button>
          {trail.map((folder, index) => (
            <React.Fragment key={folder.id}>
              <ChevronRight className="size-4 text-subtle" aria-hidden="true" />
              {index === trail.length - 1 ? (
                <span aria-current="page" className="px-2 py-1 font-medium text-foreground">
                  {folder.name}
                </span>
              ) : (
                <button type="button" onClick={() => open(folder.id)} className="rounded-lg px-2 py-1 font-medium text-primary hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-primary">
                  {folder.name}
                </button>
              )}
            </React.Fragment>
          ))}
        </nav>
      ) : null}

      {current ? (
        <Reveal className="mt-4 max-w-2xl">
          <h3 className="font-display text-2xl font-semibold tracking-tight text-foreground">{current.name}</h3>
          {current.tagline?.trim() ? <p className="mt-1.5 text-base text-muted">{current.tagline}</p> : null}
        </Reveal>
      ) : null}

      {/* ---------- folders ---------- */}
      {tiles.length > 0 ? (
        <StaggerGroup stagger={0.05} className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {tiles.map((folder) => {
            const inside = deepActivities(folder)
            const cover = folder.image?.trim() || inside.map(imageOf).find(Boolean)
            const subfolders = childrenOf(folder.id).length
            return (
              <StaggerItem key={folder.id} direction="up" className="h-full">
                <button
                  type="button"
                  onClick={() => open(folder.id)}
                  className={cn(
                    'group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-sm',
                    'transition-[transform,box-shadow,border-color] duration-500 ease-[var(--ease-out-expo)] hover:-translate-y-1 hover:border-primary/40 hover:shadow-xl',
                    'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                  )}
                >
                  <span className="relative block aspect-[4/3] w-full overflow-hidden bg-surface-sunken">
                    {cover ? (
                      <Image
                        src={cover}
                        alt=""
                        fill
                        sizes="(min-width: 1024px) 28rem, (min-width: 640px) 45vw, 92vw"
                        // A photo link the business typed can be from any site.
                        unoptimized={Boolean(folder.image?.trim())}
                        className="object-cover transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                      />
                    ) : (
                      <span className="grid size-full place-items-center text-subtle">
                        <FolderOpen className="size-10" aria-hidden="true" />
                      </span>
                    )}
                  </span>
                  <span className="flex flex-1 flex-col p-5">
                    <span className="font-display text-lg font-semibold tracking-tight text-foreground">{folder.name}</span>
                    {folder.tagline?.trim() ? <span className="mt-1 line-clamp-2 text-sm text-muted">{folder.tagline}</span> : null}
                    <span className="mt-auto flex items-center justify-between gap-3 pt-4">
                      <span className="text-xs font-medium text-subtle">
                        {formatNumber(inside.length)} {pluralize(inside.length, 'activity', 'activities')}
                        {subfolders > 0 ? ` · ${subfolders} ${pluralize(subfolders, 'folder')}` : ''}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-on-primary transition-colors group-hover:bg-primary/90">
                        View
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </span>
                    </span>
                  </span>
                </button>
              </StaggerItem>
            )
          })}
        </StaggerGroup>
      ) : null}

      {/* ---------- what is in this folder ---------- */}
      {here.length > 0 ? <div className={cn(tiles.length > 0 ? 'mt-12' : 'mt-6')}>{grid(here, `folder-${current?.id}`)}</div> : null}

      {current && tiles.length === 0 && here.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-line-strong px-5 py-8 text-center text-sm text-muted">Nothing here yet. Have a look at the others.</p>
      ) : null}

      {/* ---------- the rest, at the top ---------- */}
      {loose.length > 0 ? (
        <section aria-labelledby="more-to-book" className="mt-14">
          <h3 id="more-to-book" className="mb-5 border-b border-line-subtle pb-4 font-display text-xl font-semibold tracking-tight text-foreground">
            More to book
          </h3>
          {grid(loose, 'loose')}
        </section>
      ) : null}
    </div>
  )
}
