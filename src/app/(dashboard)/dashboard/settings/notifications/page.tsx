import type { Metadata } from 'next'
import { requireWorkspaceRoute } from '@/lib/workspace'

import { NotificationsSettingsClient } from '@/components/dashboard/settings/notifications-settings-client'

export const metadata: Metadata = {
  title: 'Notifications',
  description: 'Choose what your team hears about, and how: email, text, push and the bell.',
}

export default async function NotificationsSettingsPage() {
  const { tenant } = await requireWorkspaceRoute('/dashboard/settings')
  return <NotificationsSettingsClient tenant={tenant} />
}
