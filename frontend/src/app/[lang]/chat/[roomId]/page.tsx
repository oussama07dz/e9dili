'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  translations,
  Language,
  resolveLanguage,
  formatServiceName,
  formatCommuneName,
} from '@/lib/translations';
import { useChatSocket } from '@/hooks/useSocket';
import {
  fetchChatRoomMessages,
  fetchChatRooms,
  sendChatMessageRest,
  clearAuthSession,
} from '@/lib/api';
import {
  AuthUser,
  ChatMessageDto,
  ChatRoomSummary,
  getErrorMessage,
  getErrorStatus,
} from '@/lib/types';
import RoleGuard from '@/components/RoleGuard';

function ChatRoomContent() {
  const params = useParams();
  const rawLang = params?.lang as string;
  const roomId = params?.roomId as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.ar;
  const router = useRouter();

  const [token, setToken] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [roomMeta, setRoomMeta] = useState<ChatRoomSummary | null>(null);
  const [loadingRoom, setLoadingRoom] = useState(true);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [accessStatus, setAccessStatus] = useState<number | null>(null);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const {
    isConnected,
    messages,
    setMessages,
    isTyping,
    sendMessage,
    sendTyping,
  } = useChatSocket(accessError ? '' : roomId, accessError ? '' : token);

  useEffect(() => {
    const savedToken = localStorage.getItem('eqdili_token');
    const savedUser = localStorage.getItem('eqdili_user');

    if (!savedToken) {
      clearAuthSession();
      router.replace(
        `/${lang}/auth/login?redirect=${encodeURIComponent(`/${lang}/chat/${roomId}`)}`,
      );
      return;
    }

    let parsedUser: AuthUser | null = null;
    if (savedUser) {
      try {
        parsedUser = JSON.parse(savedUser) as AuthUser;
      } catch {
        // ignore
      }
    }

    Promise.all([
      fetchChatRoomMessages(roomId, savedToken),
      fetchChatRooms(savedToken).catch(() => []),
    ])
      .then(([history, rooms]: [ChatMessageDto[], ChatRoomSummary[]]) => {
        setToken(savedToken);
        if (parsedUser) setCurrentUser(parsedUser);
        setAccessError(null);
        setAccessStatus(null);
        if (Array.isArray(history)) {
          setMessages(
            history.map((m) => ({
              id: m.id,
              senderId: m.senderId,
              senderRole: m.sender?.role || m.senderRole,
              sender: m.sender,
              content: m.content || '',
              attachmentUrl: m.attachmentUrl,
              isRead: m.isRead,
              createdAt: m.createdAt,
            })),
          );
        }
        if (Array.isArray(rooms)) {
          const found = rooms.find((r) => r.id === roomId);
          if (found) setRoomMeta(found);
        }
      })
      .catch((err: unknown) => {
        const status = getErrorStatus(err) ?? 500;
        if (status === 401) {
          clearAuthSession();
          router.replace(
            `/${lang}/auth/login?redirect=${encodeURIComponent(`/${lang}/chat/${roomId}`)}`,
          );
          return;
        }
        setAccessStatus(status);
        if (status === 400) {
          setAccessError(
            lang === 'ar'
              ? 'معرّف المحادثة غير صالح. يرجى فتح المحادثة من قائمة طلباتك.'
              : lang === 'fr'
              ? 'Identifiant de conversation invalide. Ouvrez le chat depuis vos demandes.'
              : 'Invalid chat room ID. Please open the chat from your requests.'
          );
          return;
        }
        if (status === 404) {
          setAccessError(
            lang === 'ar'
              ? 'لم يتم العثور على هذه المحادثة.'
              : lang === 'fr'
              ? 'Conversation introuvable.'
              : 'Chat room not found.'
          );
          return;
        }
        if (status === 403) {
          setAccessError(
            lang === 'ar'
              ? 'لا تملك صلاحية الوصول إلى هذه المحادثة.'
              : lang === 'fr'
              ? 'Vous n’êtes pas autorisé à accéder à cette conversation.'
              : 'You are not authorized to access this chat room.'
          );
          return;
        }
        setAccessError(
          lang === 'ar'
            ? 'تعذر تحميل المحادثة حالياً. يرجى المحاولة لاحقاً.'
            : lang === 'fr'
            ? 'Impossible de charger la conversation pour le moment.'
            : 'Unable to load this chat room right now.'
        );
      })
      .finally(() => setLoadingRoom(false));
  }, [lang, roomId, router, setMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || sending || !token || accessError) return;

    setInputText('');
    sendTyping(false);

    const sentViaSocket = sendMessage(trimmed);
    if (!sentViaSocket) {
      setSending(true);
      try {
        const saved = await sendChatMessageRest(roomId, trimmed, token);
        setMessages((prev) => {
          if (saved?.id && prev.some((m) => m.id === saved.id)) return prev;
          return [
            ...prev,
            {
              id: saved?.id || 'msg_' + Date.now(),
              senderId: saved?.senderId || currentUser?.id,
              senderRole: saved?.sender?.role || currentUser?.role,
              content: saved?.content || trimmed,
              createdAt: saved?.createdAt || new Date().toISOString(),
            },
          ];
        });
      } catch (err: unknown) {
        setInputText(trimmed);
        alert(getErrorMessage(err, 'Failed to send message'));
      } finally {
        setSending(false);
      }
    }
  };

  if (loadingRoom) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6">
        <div className="w-9 h-9 border-4 border-primary-container border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs font-semibold text-text-secondary">
          {lang === 'ar' ? 'جاري تحميل المحادثة...' : lang === 'fr' ? 'Chargement du chat...' : 'Loading chat...'}
        </p>
      </div>
    );
  }

  if (accessError) {
    const isNotFoundOrBad = accessStatus === 400 || accessStatus === 404;
    const isServerErr = (accessStatus ?? 0) >= 500;
    const heading = isNotFoundOrBad
      ? lang === 'ar'
        ? 'محادثة غير متاحة'
        : lang === 'fr'
        ? 'Conversation introuvable'
        : 'Conversation Unavailable'
      : isServerErr
      ? lang === 'ar'
        ? 'خطأ في التحميل'
        : lang === 'fr'
        ? 'Erreur de chargement'
        : 'Unable to Load Chat'
      : lang === 'ar'
      ? 'وصول غير مصرح به'
      : lang === 'fr'
      ? 'Accès non autorisé'
      : 'Unauthorized Access';

    return (
      <div className="min-h-[70vh] bg-background flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-surface-container-lowest rounded-2xl p-6 sm:p-8 border border-border-subtle elevation-1 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-error-container text-on-error-container flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-[26px]">
              {isNotFoundOrBad ? 'chat_error' : isServerErr ? 'cloud_off' : 'lock'}
            </span>
          </div>
          <h1 className="text-lg font-bold text-primary">{heading}</h1>
          <p className="text-sm text-text-secondary leading-relaxed">{accessError}</p>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => router.back()}
              className="flex-1 min-h-[44px] rounded-xl border border-border-strong text-primary font-semibold text-sm hover:bg-surface-subtle cursor-pointer"
            >
              {t.back}
            </button>
            <Link
              href={currentUser?.role === 'PRO' ? `/${lang}/pro` : `/${lang}`}
              className="flex-1 min-h-[44px] rounded-xl bg-primary-container text-on-primary font-semibold text-sm flex items-center justify-center"
            >
              {t.returnHome}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const partnerName =
    roomMeta?.partner?.name ||
    (lang === 'ar' ? 'محادثة العرض' : lang === 'fr' ? 'Négociation du devis' : 'Quote Chat');
  const partnerPhone: string | null = roomMeta?.partner?.phoneNumber || null;

  return (
    <div className="min-h-[calc(100vh-0px)] md:min-h-[calc(100vh-4rem)] bg-background flex justify-center">
      <div className="w-full max-w-2xl h-screen md:h-[calc(100vh-4rem)] bg-background flex flex-col relative md:border-x md:border-border-subtle">
        {/* 1. Compact Sticky Chat Header */}
        <header className="sticky top-0 z-30 bg-surface-container-lowest shadow-sm px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => router.back()}
              aria-label={t.back}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-primary hover:bg-surface-container-low active:scale-95 transition-all cursor-pointer"
            >
              <span className="material-symbols-outlined text-[24px]">
                {lang === 'ar' ? 'arrow_forward' : 'arrow_back'}
              </span>
            </button>

            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold text-primary truncate">
                  {partnerName}
                </h1>
                <span className="inline-flex items-center gap-1 bg-amber-bg text-on-tertiary-fixed-variant px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0">
                  <span
                    className="material-symbols-outlined text-amber-star text-[14px]"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    verified
                  </span>
                  <span>{t.verified}</span>
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-text-secondary">
                <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-secondary' : 'bg-amber-star'}`} />
                <span>
                  {isConnected
                    ? lang === 'ar'
                      ? 'متصل الآن'
                      : lang === 'fr'
                      ? 'En ligne'
                      : 'Online'
                    : lang === 'ar'
                    ? 'جاري الاتصال...'
                    : lang === 'fr'
                    ? 'Connexion...'
                    : 'Connecting...'}
                </span>
              </div>
            </div>
          </div>

          {partnerPhone && (
            <a
              href={`tel:${partnerPhone}`}
              className="min-h-[42px] px-4 rounded-full bg-surface-tint-teal text-primary-container hover:bg-secondary-container transition-all flex items-center justify-center gap-1.5 shrink-0 font-bold text-sm"
            >
              <span className="material-symbols-outlined text-[20px]">call</span>
              <span>{lang === 'ar' ? 'اتصال' : lang === 'fr' ? 'Appeler' : 'Call'}</span>
            </a>
          )}
        </header>

        {/* 2. Compact Request & Quote Status Bar */}
        <section className="bg-surface-container-lowest border-b border-border-subtle px-4 py-2.5 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 bg-secondary-container text-on-secondary-fixed px-2.5 py-1 rounded-full text-xs font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
            <span>
              {roomMeta?.serviceSlug || roomMeta?.serviceNameFr || roomMeta?.serviceNameAr || roomMeta?.serviceName
                ? (() => {
                    const srv =
                      roomMeta?.serviceSlug || roomMeta?.serviceNameFr || roomMeta?.serviceNameAr
                        ? formatServiceName(
                            {
                              slug: roomMeta?.serviceSlug,
                              nameFr: roomMeta?.serviceNameFr || roomMeta?.serviceName,
                              nameAr: roomMeta?.serviceNameAr || roomMeta?.serviceName,
                            },
                            lang,
                          )
                        : roomMeta?.serviceName;
                    const com =
                      roomMeta?.communeNameFr || roomMeta?.communeNameAr
                        ? formatCommuneName(
                            {
                              nameFr: roomMeta?.communeNameFr || roomMeta?.communeName,
                              nameAr: roomMeta?.communeNameAr || roomMeta?.communeName,
                            },
                            lang,
                          )
                        : roomMeta?.communeName;
                    return `${srv}${com ? ` • ${com}` : ''}`;
                  })()
                : lang === 'ar'
                ? 'محادثة مباشرة'
                : lang === 'fr'
                ? 'Discussion directe'
                : 'Direct Chat'}
            </span>
          </span>
          {partnerPhone && (
            <span dir="ltr" className="text-xs font-bold text-primary-container font-mono">
              {partnerPhone}
            </span>
          )}
        </section>

        {/* 3. Small Safety Reminder Banner */}
        <div className="px-4 pt-3">
          <div className="bg-surface-warm border border-border-subtle rounded-xl px-3.5 py-2.5 flex items-start gap-2.5">
            <span className="material-symbols-outlined text-guarantee-blue text-[18px] mt-0.5 shrink-0">
              shield
            </span>
            <p className="text-xs text-on-surface-variant leading-relaxed">
              {lang === 'ar'
                ? 'لضمان حقك، أبقِ تفاصيل الموعد والسعر المتفق عليه واضحة في المحادثة.'
                : lang === 'fr'
                ? 'Pour votre sécurité, gardez les détails du rendez-vous et le prix clairs dans la conversation.'
                : 'For your protection, keep appointment details and agreed pricing clear in the chat.'}
            </p>
          </div>
        </div>

        {/* 4. Calm Conversation Thread */}
        <main className="flex-1 overflow-y-auto no-scrollbar px-4 py-4 flex flex-col gap-3">
          <div className="flex items-center justify-center my-1">
            <span className="bg-surface-subtle text-text-secondary px-3 py-1 rounded-full text-[11px] font-semibold">
              {lang === 'ar' ? 'اليوم' : lang === 'fr' ? 'Aujourd’hui' : 'Today'}
            </span>
          </div>

          {messages.length === 0 ? (
            <div className="text-center py-10 text-xs text-text-tertiary">
              {lang === 'ar'
                ? 'ابدأ المحادثة لتحديد وقت التدخل والتفاصيل.'
                : lang === 'fr'
                ? 'Démarrez la discussion pour convenir de l’horaire d’intervention.'
                : 'Start the conversation to coordinate arrival time and details.'}
            </div>
          ) : (
            messages.map((msg, idx) => {
              const msgRole = msg.sender?.role || msg.senderRole;
              const isMe =
                (currentUser?.id && msg.senderId === currentUser.id) ||
                (!msg.senderId && msgRole === currentUser?.role);

              return (
                <div
                  key={msg.id || idx}
                  className={`flex flex-col max-w-[82%] ${
                    isMe ? 'items-end self-end' : 'items-start self-start'
                  }`}
                >
                  <div
                    className={`rounded-xl px-4 py-2.5 shadow-sm text-sm leading-relaxed ${
                      isMe
                        ? 'bg-primary-container text-on-primary rounded-tl-sm'
                        : 'bg-surface-container-lowest border border-border-subtle text-on-surface rounded-tr-sm'
                    }`}
                  >
                    <p>{msg.content}</p>
                  </div>
                  <span className="text-[11px] text-text-tertiary mt-1 px-1">
                    {msg.createdAt
                      ? new Date(msg.createdAt).toLocaleTimeString(
                          lang === 'ar' ? 'ar-DZ' : 'fr-DZ',
                          { hour: '2-digit', minute: '2-digit' },
                        )
                      : ''}
                  </span>
                </div>
              );
            })
          )}

          {isTyping && (
            <div className="flex items-start max-w-[75%]">
              <div className="bg-surface-container-lowest border border-border-subtle text-text-secondary rounded-xl px-4 py-2 text-xs italic">
                {t.typingIndicator}
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </main>

        {/* 5. Compose Area */}
        <footer className="bg-surface-container-lowest border-t border-border-subtle px-3 py-3 z-30">
          <form onSubmit={handleSend} className="flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <label className="sr-only" htmlFor="message-input">
                {t.messagePlaceholder}
              </label>
              <input
                id="message-input"
                type="text"
                autoComplete="off"
                value={inputText}
                onChange={(e) => {
                  setInputText(e.target.value);
                  sendTyping(e.target.value.length > 0);
                }}
                placeholder={t.messagePlaceholder}
                className="w-full min-h-[44px] bg-surface-subtle border border-border-subtle rounded-full px-4 text-sm text-on-surface placeholder:text-text-tertiary focus:outline-none focus:border-primary-container focus:ring-1 focus:ring-primary-container"
              />
            </div>

            <button
              type="submit"
              aria-label={t.sendMsg}
              disabled={!inputText.trim() || sending}
              className="min-w-[44px] min-h-[44px] rounded-full bg-primary-container text-on-primary hover:bg-brand-emerald active:scale-95 transition-all flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]">send</span>
            </button>
          </form>
        </footer>
      </div>
    </div>
  );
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
