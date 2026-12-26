import type { IntegrationStatus, ProviderStatus } from './types'

const STATUS_TIMEOUT_MS = 8_000

/** Short label for how Gemini AI and Sarvam AI are staffed right now. */
export function collaborationEnvironmentLabel(providers: ProviderStatus): string {
  switch (providers.environment) {
    case 'duet':
      return 'Gemini × Sarvam'
    case 'gemini-only':
      return 'Gemini AI'
    case 'sarvam-only':
      return 'Sarvam AI'
    default:
      return 'No AI provider'
  }
}

/**
 * Client-side fetch for /api/system/status. Aborts instead of waiting forever,
 * so the header pill can never stay stuck on "Checking backend".
 */
export async function fetchIntegrationStatus(url: string): Promise<IntegrationStatus> {
  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(STATUS_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`Status request failed (HTTP ${response.status})`)
  return (await response.json()) as IntegrationStatus
}
