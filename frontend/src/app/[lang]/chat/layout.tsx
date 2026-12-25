'use client';

import React, { Suspense } from 'react';
import { useParams } from 'next/navigation';
import RoleGuard from '@/components/RoleGuard';
import ChatWorkspace from '@/components/chat/ChatWorkspace';
import { Language, resolveLanguage } from '@/lib/translations';

function ChatLayoutContent({ children }: { children: React.ReactNode }) {
  const params = useParams();
  const lang: Language = resolveLanguage(params?.lang as string);
  const rawRoomId = params?.roomId;
  const activeRoomId =
    typeof rawRoomId === 'string' && rawRoomId.trim() ? rawRoomId : undefined;

  return (
    <>
      <ChatWorkspace lang={lang} activeRoomId={activeRoomId} />
      {children}
    </>
  );
}

export default function ChatLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <RoleGuard allowedRoles={['CUSTOMER', 'PRO']}>
      <Suspense
        fallback={
          <div className="min-h-[60vh] flex items-center justify-center">
            <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <ChatLayoutContent>{children}</ChatLayoutContent>
      </Suspense>
    </RoleGuard>
  );
}
