import { redirect } from 'next/navigation'

/** Domains & numbers became two pages: Domains & email, and Phone number. Old links land on the first. */
export default function ChannelsSettingsPage() {
  redirect('/dashboard/settings/domains')
}
