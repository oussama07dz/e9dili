'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import RoleGuard from '@/components/RoleGuard';
import MobileBottomNav from '@/components/MobileBottomNav';
import { fetchChatRooms, clearAuthSession, getFileUrl } from '@/lib/api';
import {
  translations,
  Language,
  resolveLanguage,
  formatServiceName,
  formatCommuneName,
} from '@/lib/translations';

interface ChatRoomSummary {
  id: string;
  serviceSlug?: string | null;
  serviceNameFr?: string | null;
  serviceNameAr?: string | null;
  serviceName?: string | null;
  communeNameFr?: string | null;
  communeNameAr?: string | null;
  communeName?: string | null;
  partner?: {
    name?: string | null;
    avatarUrl?: string | null;
  } | null;
  lastMessage?: {
    content?: string | null;
  } | null;
}

function ChatInboxContent() {
  const params = useParams();
  const router = useRouter();
  const lang: Language = resolveLanguage(params?.lang as string);
  const t = translations[lang] || translations.ar;

  const [rooms, setRooms] = useState<ChatRoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState<'CUSTOMER' | 'PRO'>('CUSTOMER');

  useEffect(() => {
    let cancelled = false;

    const loadInbox = async () => {
      const token = localStorage.getItem('eqdili_token');
      const savedUser = localStorage.getItem('eqdili_user');
      let resolvedRole: 'CUSTOMER' | 'PRO' = 'CUSTOMER';
      if (savedUser) {
        try {
          const parsed = JSON.parse(savedUser) as { role?: string };
          if (parsed?.role === 'PRO') resolvedRole = 'PRO';
        } catch {
          // ignore invalid JSON
        }
      }

      if (!token) {
        if (!cancelled) {
          setRole(resolvedRole);
          setLoading(false);
        }
        return;
      }

      try {
        const data = await fetchChatRooms(token);
        if (!cancelled) {
          setRole(resolvedRole);
          if (Array.isArray(data)) setRooms(data as ChatRoomSummary[]);
        }
      } catch (err: unknown) {
        const status = (err as { status?: number })?.status;
        if (status === 401) {
          clearAuthSession();
          router.replace(`/${lang}/auth/login?redirect=${encodeURIComponent(`/${lang}/chat`)}`);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadInbox();
    return () => {
      cancelled = true;
    };
  }, [lang, router]);

  return (
    <div className="min-h-screen bg-surface pb-24 md:pb-12">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-primary">
              {lang === 'ar' ? 'المحادثات والرسائل' : lang === 'fr' ? 'Messagerie' : 'Messages'}
            </h1>
            <p className="text-sm text-text-secondary mt-1">
              {lang === 'ar'
                ? 'تواصل مباشرة مع الحرفيين أو الزبائن بخصوص عروض الأسعار'
                : lang === 'fr'
                ? 'Échangez directement au sujet de vos devis et interventions'
                : 'Chat directly about your quotes and repair requests'}
            </p>
          </div>
          <Link
            href={role === 'PRO' ? `/${lang}/pro` : `/${lang}`}
            className="min-h-[40px] px-4 rounded-xl border border-border-strong bg-surface-container-lowest text-sm font-semibold text-primary hover:bg-surface-subtle flex items-center"
          >
            {t.back}
          </Link>
        </div>

        {loading ? (
          <div className="p-10 text-center bg-surface-container-lowest rounded-2xl border border-border-subtle">
            <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm text-text-secondary">{t.loading}</p>
          </div>
        ) : rooms.length === 0 ? (
          <div className="bg-surface-container-lowest rounded-2xl border border-border-subtle p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-surface-tint-teal text-secondary flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-[24px]">chat_bubble_outline</span>
            </div>
            <div>
              <h2 className="text-base font-bold text-primary">
                {lang === 'ar'
                  ? 'لا توجد محادثات بعد'
                  : lang === 'fr'
                  ? 'Aucune conversation pour le moment'
                  : 'No conversations yet'}
              </h2>
              <p className="text-sm text-text-secondary mt-1 max-w-md mx-auto">
                {role === 'PRO'
                  ? lang === 'ar'
                    ? 'تفتح غرف المحادثة تلقائياً عند إرسال عرض سعر لأحد الزبائن.'
                    : lang === 'fr'
                    ? 'Les discussions s’ouvrent automatiquement lorsque vous envoyez un devis.'
                    : 'Chat rooms open automatically once you submit a quote on a lead.'
                  : lang === 'ar'
                  ? 'تفتح المحادثة تلقائياً عند تلقي عروض الأسعار من الحرفيين لطلبك.'
                  : lang === 'fr'
                  ? 'La discussion s’ouvre automatiquement dès qu’un artisan envoie un devis.'
                  : 'Chats open automatically once local artisans submit quotes on your request.'}
              </p>
            </div>
            <Link
              href={role === 'PRO' ? `/${lang}/pro` : `/${lang}/request`}
              className="inline-flex min-h-[44px] px-5 py-2.5 rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary text-sm font-semibold items-center"
            >
              {role === 'PRO'
                ? lang === 'ar'
                  ? 'تصفح الطلبات'
                  : lang === 'fr'
                  ? 'Voir les demandes'
                  : 'Browse Leads'
                : t.postNewRequest}
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {rooms.map((room) => {
              const serviceLabel =
                room.serviceSlug || room.serviceNameFr || room.serviceNameAr
                  ? formatServiceName(
                      {
                        slug: room.serviceSlug || undefined,
                        nameFr: room.serviceNameFr || room.serviceName || undefined,
                        nameAr: room.serviceNameAr || room.serviceName || undefined,
                      },
                      lang,
                    )
                  : room.serviceName;
              const communeLabel =
                room.communeNameFr || room.communeNameAr
                  ? formatCommuneName(
                      {
                        nameFr: room.communeNameFr || room.communeName || undefined,
                        nameAr: room.communeNameAr || room.communeName || undefined,
                      },
                      lang,
                    )
                  : room.communeName;

              return (
                <Link
                  key={room.id}
                  href={`/${lang}/chat/${room.id}`}
                  className="block bg-surface-container-lowest rounded-2xl border border-border-subtle p-4 hover:border-primary-container hover:bg-surface-tint-teal/40 transition-all elevation-1"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {room.partner?.avatarUrl ? (
                        <Image
                          src={getFileUrl(room.partner.avatarUrl)}
                          alt={room.partner?.name || 'Partner'}
                          width={44}
                          height={44}
                          unoptimized
                          className="w-11 h-11 rounded-full object-cover border border-border-subtle shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-secondary-container text-on-secondary-container font-bold text-sm flex items-center justify-center shrink-0">
                          {(room.partner?.name || 'E').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-primary truncate">
                          {room.partner?.name || (lang === 'ar' ? 'مستخدم اقضيلي' : 'Eqdili User')}
                        </p>
                        <p className="text-xs text-text-secondary truncate">
                          {serviceLabel}
                          {communeLabel ? ` • ${communeLabel}` : ''}
                        </p>
                        {room.lastMessage?.content && (
                          <p className="text-xs text-text-tertiary truncate mt-1">
                            {room.lastMessage.content}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-text-tertiary shrink-0">
                      chat
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <MobileBottomNav lang={lang} activeTab="messages" />
    </div>
  );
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
