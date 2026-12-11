import type { Tenant, VerticalKey } from '@/types'

/* ==========================================================================
   Storefront settings — what an operator's public booking site shows, and
   how the experiences are laid out on a phone and on a desktop.

   Kept in the browser (localStorage, one key per tenant) because the demo
   has no backend: the dashboard writes, the storefront reads, and both stay
   in step across tabs through the `storage` event. Defaults come from the
   trade: only tour operators start with the "Next departures" strip on.
   ========================================================================== */

export type StorefrontSectionKey =
  | 'departures'
  | 'about'
  | 'reviews'
  | 'contact'
  /* restaurants */
  | 'menu'
  | 'reserve'
  | 'tastings'
  /* hotels */
  | 'rooms'
  | 'dining'
  | 'experiences'
/** How the hero photograph is toned down for the headline. */
export type HeroOverlay = 'deep' | 'brand' | 'soft'
export type HeroHeight = 'compact' | 'standard' | 'tall'

/**
 * The operator's look, chosen on the Storefront page. Every field is optional:
 * anything unset falls back to the tenant record, so an old save never loses
 * the published branding.
 */
export interface StorefrontBrand {
  primaryColor?: string
  accentColor?: string
  /** The wordmark in the header, the footer and every receipt. */
  logoText?: string
  /** A data URL from the uploader, or a hosted image. */
  logoImage?: string | null
  coverImage?: string
  heroEyebrow?: string
  heroTitle?: string
  heroSubtitle?: string
  heroOverlay: HeroOverlay
  heroHeight: HeroHeight
  ctaLabel?: string
}

export type MobileLayout = 'cards' | 'grid' | 'list'
export type DesktopLayout = 'grid' | 'list'

/**
 * A folder on the storefront: a photo tile that opens to its activities and
 * its own subfolders ("Trail rides" → "Private rides"). Order is list order.
 */
export interface StorefrontFolder {
  id: string
  name: string
  /** One short line under the name. */
  tagline?: string
  /** A photo URL. Absent: the first activity's photo inside it. */
  image?: string
  /** The folder it sits in; null at the top. */
  parentId: string | null
  /** Activity ids, in the order they show. */
  activityIds: string[]
}

/** How the storefront lists activities: shelves by kind, or the business's own folders. */
export type StorefrontBrowse = 'list' | 'folders'

export interface StorefrontSettings {
  version: 1
  /** Which optional sections the homepage shows. The hero and the experiences always show. */
  sections: Record<StorefrontSectionKey, boolean>
  mobileLayout: MobileLayout
  desktopLayout: DesktopLayout
  brand: StorefrontBrand
  browse: StorefrontBrowse
  folders: StorefrontFolder[]
}

export const SECTION_META: { key: StorefrontSectionKey; label: string; hint: string }[] = [
  { key: 'departures', label: 'Next time slots', hint: 'A live strip of the next six time slots. Good for activities with set start times.' },
  { key: 'about', label: 'About and team', hint: 'Your story, the numbers, and the people on the day.' },
  { key: 'reviews', label: 'Guest reviews', hint: 'Six recent reviews with the overall rating.' },
  { key: 'contact', label: 'Contact and directions', hint: 'Phone, email, hours and the meeting point.' },
]

/** The sections a restaurant storefront can switch on and off. The menu always shows. */
export const RESTAURANT_SECTION_META: { key: StorefrontSectionKey; label: string; hint: string }[] = [
  { key: 'tastings', label: 'Tasting menus and events', hint: 'Prepaid seatings with their own dates and deposits.' },
  { key: 'about', label: 'About the kitchen', hint: 'Your story and the people behind the pass.' },
  { key: 'reviews', label: 'Guest reviews', hint: 'Six recent reviews with the overall rating.' },
  { key: 'contact', label: 'Hours and directions', hint: 'Service hours, delivery zones, phone and the map.' },
]

/** The sections a hotel storefront can switch on and off. Rooms always show. */
export const HOTEL_SECTION_META: { key: StorefrontSectionKey; label: string; hint: string }[] = [
  { key: 'dining', label: 'Menu and room service', hint: 'The kitchen’s menu, orderable to the room or for pickup.' },
  { key: 'experiences', label: 'Experiences', hint: 'Dinners, walks and the spa, bookable by guests and visitors.' },
  { key: 'about', label: 'About the house', hint: 'Your story and the people at the desk.' },
  { key: 'reviews', label: 'Guest reviews', hint: 'Six recent reviews with the overall rating.' },
  { key: 'contact', label: 'Location and contact', hint: 'Address, check-in hours, phone and the map.' },
]

export function sectionMetaFor(vertical: VerticalKey) {
  if (vertical === 'restaurants') return RESTAURANT_SECTION_META
  if (vertical === 'hotels') return HOTEL_SECTION_META
  return SECTION_META
}

export const MOBILE_LAYOUTS: { value: MobileLayout; label: string; hint: string }[] = [
  { value: 'cards', label: 'Cards', hint: 'One tall photo card each.' },
  { value: 'grid', label: 'Grid', hint: 'Two compact cards per row.' },
  { value: 'list', label: 'List', hint: 'Photo on the left, details on the right.' },
]

export const DESKTOP_LAYOUTS: { value: DesktopLayout; label: string; hint: string }[] = [
  { value: 'grid', label: 'Grid', hint: 'Three cards per row.' },
  { value: 'list', label: 'List', hint: 'One wide row each.' },
]

/**
 * Demo businesses that open on folders, so the layout can be seen without
 * setting it up: Blue Horizon's activities, sorted the way a watersports
 * business might, with folders inside folders. The day pass is left out on
 * purpose, to show "More to book".
 */
export const DEMO_FOLDERS: Record<string, StorefrontFolder[]> = {
  'blue-horizon': [
    { id: 'demo_water', name: 'On the water', tagline: 'Snorkel, dive and sail the Maui coast.', parentId: null, activityIds: [] },
    {
      id: 'demo_snorkel',
      name: 'Snorkel & dive',
      tagline: 'Reefs, turtles and mantas, with gear and a guide.',
      parentId: 'demo_water',
      activityIds: ['act_molokini-crater-dawn-patrol', 'act_family-reef-snorkel', 'act_turtle-town-kayak-snorkel', 'act_night-manta-ray-dive', 'act_lanai-coast-snorkel-sail'],
    },
    {
      id: 'demo_sails',
      name: 'Sails & cruises',
      tagline: 'Sunset sails and a day across the channel.',
      parentId: 'demo_water',
      activityIds: ['act_sunset-catamaran-sail-snorkel', 'act_molokai-channel-crossing'],
    },
    {
      id: 'demo_rentals',
      name: 'Rentals',
      tagline: 'Take it out yourself, by the hour or the day.',
      parentId: null,
      activityIds: ['act_boat-rental', 'act_jet-ski-rental', 'act_kayak-sup-rental', 'act_e-bike-rental', 'act_island-jeep-rental'],
    },
    { id: 'demo_lessons', name: 'Lessons', tagline: 'Stand up on your first wave, or start the day on a board.', parentId: null, activityIds: ['act_beginner-surf-lesson', 'act_sunrise-sup-yoga'] },
    { id: 'demo_thrills', name: 'Thrills', tagline: 'Fast, high and loud.', parentId: null, activityIds: ['act_jet-ski-safari', 'act_west-maui-parasail-flight'] },
    { id: 'demo_land', name: 'On land', tagline: 'Ranch rides and the best of the island in a day.', parentId: null, activityIds: ['act_upcountry-horseback-ride', 'act_maui-bucket-list'] },
    {
      id: 'demo_private',
      name: 'Private charters',
      tagline: 'The whole boat, just for your group.',
      parentId: null,
      activityIds: ['act_private-catamaran-charter', 'act_private-sportfishing-charter'],
    },
  ],
}

export function defaultStorefrontSettings(vertical: VerticalKey, slug?: string): StorefrontSettings {
  const demo = slug ? DEMO_FOLDERS[slug] : undefined
  return {
    version: 1,
    sections: {
      departures: vertical === 'tours',
      about: true,
      reviews: true,
      contact: true,
      menu: true,
      reserve: true,
      tastings: true,
      rooms: true,
      dining: true,
      experiences: true,
    },
    mobileLayout: 'cards',
    desktopLayout: 'grid',
    brand: defaultBrand(),
    browse: demo ? 'folders' : 'list',
    folders: demo ? demo.map((folder) => ({ ...folder, activityIds: [...folder.activityIds] })) : [],
  }
}

/** Saved folders without broken entries, and none that points at a folder that is gone. */
export function cleanFolders(value: unknown): StorefrontFolder[] {
  if (!Array.isArray(value)) return []
  const folders = value.flatMap((raw): StorefrontFolder[] => {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return []
    const entry = raw as Partial<StorefrontFolder>
    return [
      {
        id: entry.id!,
        name: typeof entry.name === 'string' ? entry.name : '',
        ...(typeof entry.tagline === 'string' && entry.tagline.trim() ? { tagline: entry.tagline } : {}),
        ...(typeof entry.image === 'string' && entry.image.trim() ? { image: entry.image } : {}),
        parentId: typeof entry.parentId === 'string' ? entry.parentId : null,
        activityIds: Array.isArray(entry.activityIds) ? entry.activityIds.filter((id): id is string => typeof id === 'string') : [],
      },
    ]
  })
  const ids = new Set(folders.map((folder) => folder.id))
  return folders.map((folder) => (folder.parentId && !ids.has(folder.parentId) ? { ...folder, parentId: null } : folder))
}

export function defaultBrand(): StorefrontBrand {
  return { heroOverlay: 'deep', heroHeight: 'standard' }
}

/** The look the storefront actually shows: the operator's choices over the tenant record. */
export interface ResolvedBrand {
  primaryColor: string
  accentColor: string
  logoText: string
  logoImage: string | null
  coverImage: string | undefined
  heroEyebrow: string | undefined
  heroTitle: string | undefined
  heroSubtitle: string | undefined
  heroOverlay: HeroOverlay
  heroHeight: HeroHeight
  ctaLabel: string | undefined
  /** True when a colour differs from the published tenant record. */
  recoloured: boolean
}

const text = (value: string | undefined) => (value && value.trim() ? value.trim() : undefined)

export function resolveBrand(tenant: Pick<Tenant, 'branding'>, brand: StorefrontBrand): ResolvedBrand {
  const primaryColor = text(brand.primaryColor) ?? tenant.branding.primaryColor
  const accentColor = text(brand.accentColor) ?? tenant.branding.accentColor
  return {
    primaryColor,
    accentColor,
    logoText: text(brand.logoText) ?? tenant.branding.logoText,
    logoImage: brand.logoImage ?? null,
    coverImage: text(brand.coverImage) ?? tenant.branding.coverImage,
    heroEyebrow: text(brand.heroEyebrow),
    heroTitle: text(brand.heroTitle),
    heroSubtitle: text(brand.heroSubtitle),
    heroOverlay: brand.heroOverlay ?? 'deep',
    heroHeight: brand.heroHeight ?? 'standard',
    ctaLabel: text(brand.ctaLabel),
    recoloured: primaryColor.toLowerCase() !== tenant.branding.primaryColor.toLowerCase() || accentColor.toLowerCase() !== tenant.branding.accentColor.toLowerCase(),
  }
}

export const STOREFRONT_SETTINGS_EVENT = 'ezra:storefront-settings'

export function storefrontSettingsKey(slug: string) {
  return `ezra:storefront-settings:${slug}`
}

/** Parse a stored value over the defaults, so a new field never breaks an old save. */
export function mergeStorefrontSettings(defaults: StorefrontSettings, raw: string): StorefrontSettings {
  if (!raw) return defaults
  try {
    const parsed = JSON.parse(raw) as Partial<StorefrontSettings>
    return {
      ...defaults,
      ...parsed,
      version: 1,
      sections: { ...defaults.sections, ...(parsed.sections ?? {}) },
      brand: { ...defaults.brand, ...(parsed.brand ?? {}) },
      // Saved before folders existed: the business's defaults (a demo's example folders).
      browse: parsed.browse === 'folders' || parsed.browse === 'list' ? parsed.browse : defaults.browse,
      folders: Array.isArray(parsed.folders) ? cleanFolders(parsed.folders) : defaults.folders,
    }
  } catch {
    return defaults
  }
}

export function readStorefrontSettingsRaw(slug: string): string {
  try {
    return window.localStorage.getItem(storefrontSettingsKey(slug)) ?? ''
  } catch {
    return ''
  }
}

export function writeStorefrontSettings(slug: string, settings: StorefrontSettings | null) {
  try {
    const key = storefrontSettingsKey(slug)
    if (settings) window.localStorage.setItem(key, JSON.stringify(settings))
    else window.localStorage.removeItem(key)
  } catch {
    /* private mode or blocked storage: the page simply keeps its defaults */
  }
  window.dispatchEvent(new Event(STOREFRONT_SETTINGS_EVENT))
}
