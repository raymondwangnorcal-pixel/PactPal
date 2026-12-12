import { Suspense } from 'react';
import ChatScreen, { ChatShell } from '@/components/chat/ChatScreen';
import './chat.css';

export const metadata = { title: 'Chat · PactPal' };

export default function ChatPage() {
  return (
    <Suspense fallback={<ChatShell loading />}>
      <ChatScreen />
    </Suspense>
  );
}
