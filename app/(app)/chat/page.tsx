import type { Metadata } from 'next'
import { ChatView } from '@/components/chat/chat-view'

export const metadata: Metadata = {
  title: 'MissionZero Chat',
  description: 'Private conversational AI chat powered by Sarvam AI inside MissionZero.',
}

export default function ChatPage() {
  return <ChatView />
}
