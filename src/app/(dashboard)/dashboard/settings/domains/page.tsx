import type { Metadata } from 'next'
import { requireWorkspaceRoute } from '@/lib/workspace'

import { DomainsSettingsClient } from '@/components/dashboard/settings/channels-settings-client'

export const metadata: Metadata = {
  title: 'Domains & email',
  description: 'Send email from your own domain and put the storefront on your own web address.',
}

export default async function DomainsSettingsPage() {
  const { tenant } = await requireWorkspaceRoute('/dashboard/settings')
  return <DomainsSettingsClient tenant={tenant} />
}
