'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { getFileUrl } from '@/lib/api';
import {
  Language,
  translations,
  formatServiceName,
  formatCommuneName,
} from '@/lib/translations';
import type { ChatRoomSummary } from '@/lib/types';

type InboxFilter = 'ALL' | 'UNREAD' | 'NEGOTIATING' | 'PENDING' | 'ACCEPTED' | 'DECLINED';

interface ChatInboxListProps {
  lang: Language;
  role: 'CUSTOMER' | 'PRO';
  rooms: ChatRoomSummary[];
  activeRoomId?: string;
  loading: boolean;
}

export function getChatPartnerLabel(
  room: ChatRoomSummary,
  lang: Language,
): string {
  const t = translations[lang] || translations.ar;
  if (room.partner?.role === 'CUSTOMER' && !room.isContactUnlocked) {
    return t.chatAnonymousClient;
  }
  return room.partner?.name || (lang === 'ar' ? 'مستخدم اقضيلي' : 'Eqdili User');
}

function getStatusBadge(
  room: ChatRoomSummary,
  lang: Language,
): { label: string; className: string } {
  const t = translations[lang] || translations.ar;
  switch (room.quoteStatus) {
    case 'ACCEPTED':
      return {
        label: t.chatOfferAcceptedBadge,
        className: 'bg-secondary-container text-on-secondary-container',
      };
    case 'PENDING':
      return {
        label: t.chatFilterOfferSent,
        className: 'bg-amber-bg text-on-tertiary-fixed-variant',
      };
    case 'DECLINED':
    case 'WITHDRAWN':
      return {
        label: t.chatOfferDeclinedBadge,
        className: 'bg-error-container text-on-error-container',
      };
    default:
      return {
        label: t.chatOfferPreBadge,
        className: 'bg-surface-tint-teal text-secondary',
      };
  }
}

export default function ChatInboxList({
  lang,
  role,
  rooms,
  activeRoomId,
  loading,
}: ChatInboxListProps) {
  const t = translations[lang] || translations.ar;
  const [filter, setFilter] = useState<InboxFilter>('ALL');
  const [search, setSearch] = useState('');

  const counts = useMemo(() => {
    const unread = rooms.filter((r) => (r.unreadCount || 0) > 0).length;
    const negotiating = rooms.filter((r) => !r.quoteStatus || r.quoteStatus === 'NONE').length;
    const pending = rooms.filter((r) => r.quoteStatus === 'PENDING').length;
    const accepted = rooms.filter((r) => r.quoteStatus === 'ACCEPTED').length;
    const declined = rooms.filter(
      (r) => r.quoteStatus === 'DECLINED' || r.quoteStatus === 'WITHDRAWN',
    ).length;
    return { all: rooms.length, unread, negotiating, pending, accepted, declined };
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter((room) => {
      if (filter === 'UNREAD' && !(room.unreadCount && room.unreadCount > 0)) return false;
      if (filter === 'NEGOTIATING' && room.quoteStatus && room.quoteStatus !== 'NONE') return false;
      if (filter === 'PENDING' && room.quoteStatus !== 'PENDING') return false;
      if (filter === 'ACCEPTED' && room.quoteStatus !== 'ACCEPTED') return false;
      if (
        filter === 'DECLINED' &&
        room.quoteStatus !== 'DECLINED' &&
        room.quoteStatus !== 'WITHDRAWN'
      ) {
        return false;
      }

      if (!q) return true;
      const partner = getChatPartnerLabel(room, lang).toLowerCase();
      const service = formatServiceName(
        {
          slug: room.serviceSlug || undefined,
          nameFr: room.serviceNameFr || room.serviceName || undefined,
          nameAr: room.serviceNameAr || room.serviceName || undefined,
        },
        lang,
      ).toLowerCase();
      const commune = formatCommuneName(
        {
          nameFr: room.communeNameFr || room.communeName || undefined,
          nameAr: room.communeNameAr || room.communeName || undefined,
        },
        lang,
      ).toLowerCase();
      return partner.includes(q) || service.includes(q) || commune.includes(q);
    });
  }, [rooms, filter, search, lang]);

  const tabs: Array<{ key: InboxFilter; label: string; count: number }> = [
    { key: 'ALL', label: t.chatFilterAll, count: counts.all },
    { key: 'UNREAD', label: t.chatFilterUnread, count: counts.unread },
    { key: 'NEGOTIATING', label: t.chatFilterNegotiating, count: counts.negotiating },
    { key: 'PENDING', label: t.chatFilterOfferSent, count: counts.pending },
    { key: 'ACCEPTED', label: t.chatFilterAccepted, count: counts.accepted },
    { key: 'DECLINED', label: t.chatFilterDeclined, count: counts.declined },
  ];

  const getPreviewText = (room: ChatRoomSummary): string => {
    const msg = room.lastMessage;
    if (!msg) return t.chatWaitingFirstMsg;
    if (msg.content?.trim()) return msg.content;
    if (msg.attachmentType === 'IMAGE') return `📷 ${t.chatPhotoLabel}`;
    if (msg.attachmentType === 'VOICE_NOTE') return `🎤 ${t.chatVoiceLabel}`;
    return '';
  };

  return (
    <div className="flex flex-col h-full bg-surface-container-lowest">
      <div className="p-4 border-b border-border-subtle space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-bold text-primary leading-tight">
              {t.chatInboxTitle}
            </h1>
            <p className="text-xs text-text-secondary mt-0.5">
              {rooms.length} {t.chatAllCount}
            </p>
          </div>
          {role === 'PRO' && (
            <Link
              href={`/${lang}/pro`}
              className="min-h-[34px] px-3 rounded-lg border border-border-strong bg-surface-canvas text-xs font-semibold text-primary hover:bg-surface-subtle flex items-center gap-1 shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]">work</span>
              <span>{t.chatBrowseLeads}</span>
            </Link>
          )}
        </div>

        <div className="relative">
          <span className="material-symbols-outlined text-[18px] text-text-tertiary absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none">
            search
          </span>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.chatSearchPlaceholder}
            className="w-full min-h-[40px] ps-9 pe-3 rounded-xl bg-surface-subtle border border-border-subtle text-xs sm:text-sm text-on-surface placeholder:text-text-tertiary focus:outline-none focus:border-primary-container focus:ring-1 focus:ring-primary-container"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {tabs.map((tab) => {
            const active = filter === tab.key;
            if (tab.key !== 'ALL' && tab.count === 0 && !active) return null;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-primary-container text-on-primary'
                    : 'bg-surface-subtle text-on-surface-variant hover:bg-surface-container-high'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-border-subtle">
        {loading ? (
          <div className="p-8 text-center">
            <div className="w-7 h-7 border-3 border-primary-container border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            <p className="text-xs text-text-secondary">{t.loading}</p>
          </div>
        ) : filteredRooms.length === 0 ? (
          <div className="p-6 text-center space-y-3">
            <div className="w-11 h-11 rounded-full bg-surface-tint-teal text-secondary flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-[22px]">chat_bubble_outline</span>
            </div>
            <p className="text-sm font-bold text-primary">{t.chatNoConversations}</p>
            <p className="text-xs text-text-secondary leading-relaxed">
              {role === 'PRO' ? t.chatNoConversationsPro : t.chatNoConversationsCustomer}
            </p>
            <Link
              href={role === 'PRO' ? `/${lang}/pro` : `/${lang}/request`}
              className="inline-flex min-h-[40px] px-4 rounded-xl bg-primary-container text-on-primary text-xs font-semibold items-center"
            >
              {role === 'PRO' ? t.chatBrowseLeads : t.postNewRequest}
            </Link>
          </div>
        ) : (
          filteredRooms.map((room) => {
            const isSelected = room.id === activeRoomId;
            const partnerLabel = getChatPartnerLabel(room, lang);
            const badge = getStatusBadge(room, lang);
            const unread = room.unreadCount || 0;
            const serviceLabel = formatServiceName(
              {
                slug: room.serviceSlug || undefined,
                nameFr: room.serviceNameFr || room.serviceName || undefined,
                nameAr: room.serviceNameAr || room.serviceName || undefined,
              },
              lang,
            );
            const communeLabel = formatCommuneName(
              {
                nameFr: room.communeNameFr || room.communeName || undefined,
                nameAr: room.communeNameAr || room.communeName || undefined,
              },
              lang,
            );
            const timeValue = room.lastMessage?.createdAt || room.createdAt;
            const timeLabel = timeValue
              ? new Date(timeValue).toLocaleTimeString(
                  lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-DZ' : 'en-GB',
                  { hour: '2-digit', minute: '2-digit' },
                )
              : '';

            return (
              <Link
                key={room.id}
                href={`/${lang}/chat/${room.id}`}
                className={`block p-3.5 transition-colors ${
                  isSelected
                    ? 'bg-surface-tint-teal border-s-4 border-primary-container'
                    : 'hover:bg-surface-subtle/70 border-s-4 border-transparent'
                }`}
              >
                <div className="flex items-start gap-3">
                  {room.partner?.avatarUrl ? (
                    <Image
                      src={getFileUrl(room.partner.avatarUrl)}
                      alt={partnerLabel}
                      width={44}
                      height={44}
                      unoptimized
                      className="w-11 h-11 rounded-full object-cover border border-border-subtle shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-secondary-container text-on-secondary-container font-bold text-sm flex items-center justify-center shrink-0">
                      {room.partner?.role === 'CUSTOMER' && !room.isContactUnlocked ? (
                        <span className="material-symbols-outlined text-[20px]">person</span>
                      ) : (
                        partnerLabel.charAt(0).toUpperCase()
                      )}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-primary truncate">{partnerLabel}</p>
                      <span className="text-[11px] text-text-tertiary shrink-0">{timeLabel}</span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${badge.className}`}>
                        {badge.label}
                      </span>
                      {room.estimatedPriceMinDzd !== null && room.estimatedPriceMinDzd !== undefined && (
                        <span className="text-[11px] font-bold text-primary-container">
                          {Number(room.estimatedPriceMinDzd).toLocaleString()} {t.dzdCurrency}
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-text-secondary truncate">
                      {serviceLabel}
                      {communeLabel ? ` • ${communeLabel}` : ''}
                    </p>

                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-xs truncate ${
                          unread > 0 ? 'font-bold text-primary' : 'text-text-tertiary'
                        }`}
                      >
                        {getPreviewText(room)}
                      </p>
                      {unread > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-primary-container text-on-primary text-[10px] font-bold flex items-center justify-center shrink-0">
                          {unread > 99 ? '99+' : unread}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </Link>
            );
          })
        )}
      </div>
    </div>
  );
}
