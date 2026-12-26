import type { Metadata } from 'next'
import { ApprovalsView } from '@/components/approvals/approvals-view'

export const metadata: Metadata = {
  title: 'Approval Centre',
  description: 'Review every action an agent wants your permission for, read exactly what it will do, then approve or reject it.',
}

export default function ApprovalsPage() {
  return <ApprovalsView />
}
