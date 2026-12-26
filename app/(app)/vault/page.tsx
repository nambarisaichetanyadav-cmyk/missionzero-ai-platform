import type { Metadata } from 'next'
import { VaultView } from '@/components/vault/vault-view'

export const metadata: Metadata = {
  title: 'File Vault',
  description: 'Generated documents, presentations, reports and checklists — search, preview and download them.',
}

export default function VaultPage() {
  return <VaultView />
}
