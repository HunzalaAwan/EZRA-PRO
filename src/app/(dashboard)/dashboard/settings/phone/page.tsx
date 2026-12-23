import type { Metadata } from 'next'
import { requireWorkspaceRoute } from '@/lib/workspace'

import { PhoneSettingsClient } from '@/components/dashboard/settings/channels-settings-client'

export const metadata: Metadata = {
  title: 'Phone number',
  description: 'Get or verify a business number, register it for texting, and set up calls and voicemail.',
}

export default async function PhoneSettingsPage() {
  const { tenant } = await requireWorkspaceRoute('/dashboard/settings')
  return <PhoneSettingsClient tenant={tenant} />
}
