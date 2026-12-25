'use client';

import React, { Suspense } from 'react';
import { useParams } from 'next/navigation';
import RoleGuard from '@/components/RoleGuard';
import ChatWorkspace from '@/components/chat/ChatWorkspace';
import { Language, resolveLanguage } from '@/lib/translations';

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  const params = useParams();
  const lang: Language = resolveLanguage(params?.lang as string);

  return (
    <RoleGuard allowedRoles={['CUSTOMER', 'PRO']}>
      <Suspense
        fallback={
          <div className="h-dvh flex items-center justify-center bg-surface">
            <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
          </div>
        }
      >
        <ChatWorkspace lang={lang} />
        {children}
      </Suspense>
    </RoleGuard>
  );
}
