import type { Metadata } from 'next'
import { HistoryView } from '@/components/history/history-view'

export const metadata: Metadata = {
  title: 'Execution History',
  description: 'Every instruction, execution status, verification verdict and generated deliverable — saved and reopenable.',
}

export default function HistoryPage() {
  return <HistoryView />
}
