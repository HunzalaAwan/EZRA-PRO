/* ==========================================================================
   LEADS — where the public forms send what people type.

   Both /contact and /demo submit through `submitLead`, so there is one place
   to connect a real destination (a CRM, an inbox, a webhook). Until that is
   wired, it only waits briefly and resolves: nothing leaves the browser.
   ========================================================================== */

export type LeadKind = 'contact' | 'careers' | 'demo'

export interface LeadFields {
  name: string
  email: string
  company?: string
  /** Country dial code and number, e.g. "+1 808 555 0142". Demo requests only. */
  phone?: string
  /** Optional: operators without a site can leave it empty. Demo requests only. */
  website?: string
  vertical?: string
  volume?: string
  /** The booking system they use today. Demo requests only. */
  currentSystem?: string
  message?: string
  /** `?topic=` on /contact. */
  topic?: string
}

export async function submitLead(kind: LeadKind, fields: LeadFields): Promise<void> {
  // TODO: send `{ kind, fields }` to the team's lead destination when it exists.
  void kind
  void fields
  await new Promise((resolve) => setTimeout(resolve, 850))
}
