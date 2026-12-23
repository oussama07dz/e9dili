'use client';

import React, { Suspense } from 'react';
import { useParams } from 'next/navigation';
import RoleGuard from '@/components/RoleGuard';
import ChatWorkspace from '@/components/chat/ChatWorkspace';
import { Language, resolveLanguage } from '@/lib/translations';

function ChatInboxContent() {
  const params = useParams();
  const lang: Language = resolveLanguage(params?.lang as string);
  return <ChatWorkspace lang={lang} />;
}

export default function ChatInboxPage() {
  return (
    <RoleGuard allowedRoles={['CUSTOMER', 'PRO']}>
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center">
            <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <ChatInboxContent />
      </Suspense>
    </RoleGuard>
  );
}
