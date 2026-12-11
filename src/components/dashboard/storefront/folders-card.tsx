'use client'

import * as React from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowUp, ChevronDown, ExternalLink, FolderPlus, FolderTree, ImagePlus, Plus, Sparkles, Trash2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Field } from '@/components/ui/field'
import { IconButton } from '@/components/ui/icon-button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { toast } from '@/components/ui/toaster'
import { useStorefrontSettings } from '@/hooks/use-storefront-settings'
import { ACTIVITY_KINDS, STOREFRONT_GROUPS, sharedKindOf } from '@/lib/activity-kinds'
import { DEMO_FOLDERS, readStorefrontSettingsRaw, type StorefrontFolder } from '@/lib/storefront-settings'
import { isDataImage, shrinkImage } from '@/lib/image-file'
import { cn, pluralize } from '@/lib/utils'
import type { ActivityKind, Tenant } from '@/types'

/* ==========================================================================
   Storefront folders — the business groups its activities into folders
   ("Trail rides", "Lessons", "Gift cards") with a photo and a line each;
   a folder can hold folders. With "Show folders" on, the storefront's
   catalogue opens on the top folders. Saved with the storefront settings
   as it is typed, like the rest of this page.
   ========================================================================== */

export interface FolderActivity {
  id: string
  name: string
  kind: ActivityKind
  image?: string
}

const MAX_DEPTH = 3
const newId = () => `fold_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`

export function StorefrontFoldersCard({ tenant, activities, publicPath }: { tenant: Tenant; activities: FolderActivity[]; publicPath: string }) {
  const { settings, update } = useStorefrontSettings(tenant.slug, tenant.vertical)
  const folders = settings.folders
  const [open, setOpen] = React.useState<Record<string, boolean>>({})
  const [uploading, setUploading] = React.useState<string | null>(null)
  const fileRef = React.useRef<HTMLInputElement>(null)
  const uploadFor = React.useRef<string | null>(null)

  /** A photo from the phone or computer, shrunk and kept with the folder. */
  const upload = async (file: File | undefined) => {
    const id = uploadFor.current
    if (!file || !id) return
    if (!file.type.startsWith('image/')) {
      toast.error('Pick a photo', { description: 'A JPG, PNG or WebP image.' })
      return
    }
    setUploading(id)
    try {
      const image = await shrinkImage(file, { max: 1400, quality: 0.8 })
      update({ folders: settings.folders.map((folder) => (folder.id === id ? { ...folder, image } : folder)) })
      // Saved only if the browser had room for it.
      if (readStorefrontSettingsRaw(tenant.slug).includes(image.slice(-64))) toast.success('Photo added')
      else toast.error('No room to save that photo', { description: 'This browser’s storage is full. Try a smaller photo or a photo link.' })
    } catch {
      toast.error('That photo could not be read', { description: 'Try another one.' })
    } finally {
      setUploading(null)
    }
  }

  const save = (next: StorefrontFolder[]) => update({ folders: next })
  const setFolder = (id: string, patch: Partial<StorefrontFolder>) => save(folders.map((folder) => (folder.id === id ? { ...folder, ...patch } : folder)))
  const childrenOf = (id: string | null) => folders.filter((folder) => folder.parentId === id)

  const add = (parentId: string | null) => {
    const id = newId()
    save([...folders, { id, name: '', parentId, activityIds: [] }])
    setOpen((current) => ({ ...current, [id]: true, ...(parentId ? { [parentId]: true } : {}) }))
  }
  /** A folder and every folder inside it go; the activities stay on the storefront. */
  const remove = (id: string) => {
    const gone = new Set<string>([id])
    let grew = true
    while (grew) {
      grew = false
      for (const folder of folders) if (folder.parentId && gone.has(folder.parentId) && !gone.has(folder.id)) {
        gone.add(folder.id)
        grew = true
      }
    }
    save(folders.filter((folder) => !gone.has(folder.id)))
    toast('Folder removed', { description: 'Its activities are still on your storefront.' })
  }
  /** Up or down among the folders beside it. */
  const move = (id: string, by: -1 | 1) => {
    const folder = folders.find((entry) => entry.id === id)
    if (!folder) return
    const siblings = childrenOf(folder.parentId)
    const index = siblings.findIndex((entry) => entry.id === id)
    const other = siblings[index + by]
    if (!other) return
    const a = folders.indexOf(folder)
    const b = folders.indexOf(other)
    const next = [...folders]
    next[a] = other
    next[b] = folder
    save(next)
  }
  /** One folder per kind of activity on sale, filled in, as a start. */
  const startByKind = () => {
    const kinds = ACTIVITY_KINDS.filter((kind) => sharedKindOf(kind) === kind)
    const made: StorefrontFolder[] = kinds.flatMap((kind) => {
      const inside = activities.filter((activity) => sharedKindOf(activity.kind) === kind)
      if (inside.length === 0) return []
      return [{ id: newId() + kind, name: STOREFRONT_GROUPS[kind].label, tagline: STOREFRONT_GROUPS[kind].blurb, parentId: null, activityIds: inside.map((activity) => activity.id) }]
    })
    update({ folders: made, browse: 'folders' })
    toast.success(`${made.length} ${pluralize(made.length, 'folder')} made`, { description: 'Rename them, move activities around or add folders inside.' })
  }

  const filed = new Set(folders.flatMap((folder) => folder.activityIds))
  const loose = activities.filter((activity) => !filed.has(activity.id)).length
  const top = childrenOf(null)

  const renderFolder = (folder: StorefrontFolder, depth: number): React.ReactNode => {
    const expanded = open[folder.id] ?? false
    const kids = childrenOf(folder.id)
    const siblings = childrenOf(folder.parentId)
    const index = siblings.indexOf(folder)
    const photos = [...new Set(folder.activityIds.map((id) => activities.find((activity) => activity.id === id)?.image).filter((url): url is string => Boolean(url)))]
    return (
      <li key={folder.id} className="flex flex-col gap-2">
        <div className={cn('rounded-xl border border-line bg-surface', expanded && 'border-line-strong')}>
          <div className="flex items-center gap-2 px-3 py-2.5">
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setOpen((current) => ({ ...current, [folder.id]: !expanded }))}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <ChevronDown className={cn('size-4 shrink-0 text-subtle transition-transform', !expanded && '-rotate-90')} aria-hidden="true" />
              <span className="min-w-0">
                <span className={cn('block truncate text-sm font-semibold', folder.name.trim() ? 'text-foreground' : 'text-muted italic')}>{folder.name.trim() || 'Untitled folder'}</span>
                <span className="block text-xs text-subtle">
                  {folder.activityIds.length} {pluralize(folder.activityIds.length, 'activity', 'activities')}
                  {kids.length > 0 ? ` · ${kids.length} ${pluralize(kids.length, 'folder')} inside` : ''}
                </span>
              </span>
            </button>
            <IconButton variant="ghost" size="sm" aria-label={`Move ${folder.name || 'folder'} up`} disabled={index <= 0} onClick={() => move(folder.id, -1)}>
              <ArrowUp />
            </IconButton>
            <IconButton variant="ghost" size="sm" aria-label={`Move ${folder.name || 'folder'} down`} disabled={index >= siblings.length - 1} onClick={() => move(folder.id, 1)}>
              <ArrowDown />
            </IconButton>
            <IconButton variant="ghost" size="sm" aria-label={`Remove ${folder.name || 'folder'}`} className="text-muted hover:text-danger" onClick={() => remove(folder.id)}>
              <Trash2 />
            </IconButton>
          </div>

          {expanded ? (
            <div className="flex flex-col gap-4 border-t border-line-subtle px-3 pt-3 pb-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Name" labelSize="sm" required>
                  {(control) => <Input {...control} size="sm" value={folder.name} placeholder="Trail rides" onChange={(event) => setFolder(folder.id, { name: event.target.value })} />}
                </Field>
                <Field label="A line under the name" labelSize="sm" optional>
                  {(control) => <Input {...control} size="sm" value={folder.tagline ?? ''} placeholder="One to three hours in the hills" onChange={(event) => setFolder(folder.id, { tagline: event.target.value })} />}
                </Field>
              </div>

              <div className="flex flex-col gap-2">
                <p className="text-xs font-medium text-muted">Photo</p>
                <div className="flex flex-wrap items-center gap-2">
                  <PhotoChoice selected={!folder.image} onClick={() => setFolder(folder.id, { image: undefined })} label="First activity’s photo">
                    <span className="text-center text-xs leading-tight text-muted">Auto</span>
                  </PhotoChoice>
                  {folder.image && !photos.includes(folder.image) ? (
                    <PhotoChoice selected onClick={() => undefined} label={isDataImage(folder.image) ? 'Your uploaded photo' : 'Your photo link'}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={folder.image} alt="" className="size-full object-cover" />
                    </PhotoChoice>
                  ) : null}
                  {photos.slice(0, 6).map((url) => (
                    <PhotoChoice key={url} selected={folder.image === url} onClick={() => setFolder(folder.id, { image: url })} label="Use this photo">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" className="size-full object-cover" />
                    </PhotoChoice>
                  ))}
                  <button
                    type="button"
                    disabled={uploading === folder.id}
                    onClick={() => {
                      uploadFor.current = folder.id
                      fileRef.current?.click()
                    }}
                    className="flex size-14 flex-col items-center justify-center gap-0.5 rounded-lg border-2 border-dashed border-line-strong text-muted transition-colors hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <ImagePlus className="size-4" aria-hidden="true" />
                    <span className="text-xs leading-none">{uploading === folder.id ? '…' : 'Upload'}</span>
                  </button>
                </div>
                {isDataImage(folder.image) ? (
                  <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    A photo uploaded from your device.
                    <button type="button" className="font-medium text-danger hover:underline" onClick={() => setFolder(folder.id, { image: undefined })}>
                      Remove it
                    </button>
                  </p>
                ) : (
                  <Input
                    size="sm"
                    aria-label="Photo link"
                    value={folder.image && !photos.includes(folder.image) ? folder.image : ''}
                    placeholder="Or paste a photo link"
                    onChange={(event) => setFolder(folder.id, { image: event.target.value.trim() || undefined })}
                  />
                )}
              </div>

              <div className="flex flex-col gap-2">
                <p className="text-xs font-medium text-muted">Activities in this folder</p>
                <ul className="grid list-none gap-1.5 p-0 sm:grid-cols-2">
                  {activities.map((activity) => {
                    const chosen = folder.activityIds.includes(activity.id)
                    return (
                      <li key={activity.id}>
                        <label className={cn('flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-sm', chosen ? 'border-primary/40 bg-primary-soft/30' : 'border-line')}>
                          <Checkbox
                            checked={chosen}
                            onCheckedChange={(checked) =>
                              setFolder(folder.id, { activityIds: checked === true ? [...folder.activityIds, activity.id] : folder.activityIds.filter((id) => id !== activity.id) })
                            }
                          />
                          {activity.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={activity.image} alt="" className="size-7 shrink-0 rounded-md object-cover" />
                          ) : null}
                          <span className="min-w-0 truncate">{activity.name}</span>
                        </label>
                      </li>
                    )
                  })}
                </ul>
              </div>

              {depth < MAX_DEPTH ? (
                <Button size="sm" variant="ghost" leftIcon={<FolderPlus />} className="self-start" onClick={() => add(folder.id)}>
                  Add a folder inside
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
        {kids.length > 0 ? <ul className="ml-5 flex list-none flex-col gap-2 border-l border-line-subtle pl-3">{kids.map((kid) => renderFolder(kid, depth + 1))}</ul> : null}
      </li>
    )
  }

  return (
    <Card id="folders" className="scroll-mt-20">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          void upload(event.target.files?.[0])
          event.target.value = ''
        }}
      />
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2">
            <FolderTree className="size-4 text-primary" aria-hidden="true" />
            Folders
          </CardTitle>
          <CardDescription>Group activities into folders guests open, like Trail rides or Lessons. A folder can hold folders.</CardDescription>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Switch
            checked={settings.browse === 'folders'}
            onCheckedChange={(on) => {
              update({ browse: on ? 'folders' : 'list' })
              toast(on ? 'The storefront opens on your folders' : 'The storefront lists every activity')
            }}
            aria-label="Show folders on the storefront"
          />
          Show folders
        </label>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 pt-0">
        {top.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center">
            <p className="text-sm text-muted">No folders yet. Start with one per kind of activity, or make your own.</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {DEMO_FOLDERS[tenant.slug] ? (
                <Button
                  size="sm"
                  leftIcon={<FolderTree />}
                  onClick={() => {
                    update({ folders: DEMO_FOLDERS[tenant.slug].map((folder) => ({ ...folder, activityIds: [...folder.activityIds] })), browse: 'folders' })
                    toast.success('Example folders added', { description: 'Open the storefront to see them.' })
                  }}
                >
                  Use the example folders
                </Button>
              ) : null}
              <Button size="sm" variant={DEMO_FOLDERS[tenant.slug] ? 'secondary' : 'primary'} leftIcon={<Sparkles />} onClick={startByKind}>
                One folder per kind
              </Button>
              <Button size="sm" variant="secondary" leftIcon={<Plus />} onClick={() => add(null)}>
                Make a folder
              </Button>
            </div>
          </div>
        ) : (
          <>
            <ul className="flex list-none flex-col gap-2 p-0">{top.map((folder) => renderFolder(folder, 1))}</ul>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button size="sm" variant="secondary" leftIcon={<Plus />} onClick={() => add(null)}>
                Add a folder
              </Button>
              <Button size="sm" variant="ghost" rightIcon={<ExternalLink />} asChild>
                <Link href={`${publicPath}#experiences`}>See it on the storefront</Link>
              </Button>
            </div>
            <p className="text-xs text-subtle">
              {loose === 0 ? 'Every activity is in a folder.' : `${loose} ${pluralize(loose, 'activity', 'activities')} in no folder ${loose === 1 ? 'shows' : 'show'} under “More to book”.`}
              {settings.browse !== 'folders' ? ' Switch on “Show folders” to use them on the storefront.' : ''}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function PhotoChoice({ selected, onClick, label, children }: { selected: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      onClick={onClick}
      className={cn(
        'grid size-14 place-items-center overflow-hidden rounded-lg border-2 bg-surface-sunken transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        selected ? 'border-primary' : 'border-transparent hover:border-line-strong',
      )}
    >
      {children}
    </button>
  )
}
