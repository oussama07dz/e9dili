'use client';

import React, { Suspense } from 'react';
import { useParams } from 'next/navigation';
import RoleGuard from '@/components/RoleGuard';
import ChatWorkspace from '@/components/chat/ChatWorkspace';
import { Language, resolveLanguage } from '@/lib/translations';

function ChatRoomContent() {
  const params = useParams();
  const lang: Language = resolveLanguage(params?.lang as string);
  const roomId = params?.roomId as string;
  return <ChatWorkspace lang={lang} activeRoomId={roomId} />;
}

export default function ChatRoomPage() {
  return (
    <RoleGuard allowedRoles={['CUSTOMER', 'PRO']}>
      <Suspense
        fallback={
          <div className="min-h-[60vh] flex items-center justify-center">
            <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <ChatRoomContent />
      </Suspense>
    </RoleGuard>
  );
}
