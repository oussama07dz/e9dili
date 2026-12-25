'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  Language,
  translations,
  formatServiceName,
  formatCommuneName,
} from '@/lib/translations';
import {
  fetchChatRoomById,
  fetchChatRoomMessages,
  markChatRoomRead,
  sendChatMessageRest,
  uploadFile,
  acceptQuote,
  declineQuote,
  getFileUrl,
} from '@/lib/api';
import {
  isSupabaseRealtimeConfigured,
  subscribeToRefreshTopic,
  type RealtimeRefreshSignal,
} from '@/lib/supabase-realtime';
import { useChatSocket, type ChatMessage } from '@/hooks/useSocket';
import { useAudioRecorder } from '@/hooks/useAudioRecorder';
import {
  AuthUser,
  ChatRoomSummary,
  getErrorMessage,
  getErrorStatus,
} from '@/lib/types';
import { getChatPartnerLabel } from './ChatInboxList';
import ChatOfferModal from './ChatOfferModal';

interface ChatThreadViewProps {
  lang: Language;
  roomId: string;
  token: string;
  currentUser: AuthUser | null;
  initialRoomMeta?: ChatRoomSummary | null;
  getCachedMessages?: (roomId: string) => ChatMessage[] | undefined;
  onMessagesUpdated?: (roomId: string, messages: ChatMessage[]) => void;
  onRoomUpdated?: (room: ChatRoomSummary) => void;
  onUnauthorized?: () => void;
}

export default function ChatThreadView({
  lang,
  roomId,
  token,
  currentUser,
  initialRoomMeta,
  getCachedMessages,
  onMessagesUpdated,
  onRoomUpdated,
  onUnauthorized,
}: ChatThreadViewProps) {
  const t = translations[lang] || translations.ar;

  const [initialCachedMessages] = useState<ChatMessage[] | undefined>(() =>
    getCachedMessages?.(roomId),
  );
  const [roomMeta, setRoomMeta] = useState<ChatRoomSummary | null>(
    () => initialRoomMeta || null,
  );
  const [loadingRoom, setLoadingRoom] = useState<boolean>(
    () => !(initialRoomMeta && initialCachedMessages !== undefined),
  );
  const [accessError, setAccessError] = useState<string | null>(null);
  const [accessStatus, setAccessStatus] = useState<number | null>(null);

  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [selectedImagePreview, setSelectedImagePreview] = useState<string | null>(null);

  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [offerActionLoading, setOfferActionLoading] = useState<'accept' | 'decline' | null>(null);
  const [supabaseConnected, setSupabaseConnected] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const lastMessageAtRef = useRef<string | undefined>(undefined);
  const lastActivityRef = useRef<number>(0);
  const syncingRef = useRef<boolean>(false);
  const initialRoomMetaRef = useRef<ChatRoomSummary | null | undefined>(initialRoomMeta);

  const {
    isRecording,
    recordingDuration,
    audioBlob,
    audioUrl,
    startRecording,
    stopRecording,
    resetRecording,
    error: recorderError,
  } = useAudioRecorder(30);

  const handleSocketRoomUpdated = useCallback(
    (updated: ChatRoomSummary) => {
      setRoomMeta(updated);
      onRoomUpdated?.(updated);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('chat-unread-refresh'));
      }
    },
    [onRoomUpdated],
  );

  const {
    isConnected,
    messages,
    setMessages,
    isTyping,
    sendMessage,
    sendTyping,
  } = useChatSocket(
    accessError ? '' : roomId,
    accessError ? '' : token,
    currentUser?.id,
    handleSocketRoomUpdated,
    initialCachedMessages,
  );

  const reloadRoomMeta = useCallback(async () => {
    if (!roomId || !token) return;
    try {
      const fresh = (await fetchChatRoomById(roomId, token)) as ChatRoomSummary;
      setRoomMeta(fresh);
      onRoomUpdated?.(fresh);
    } catch {
      // ignore background refresh failures
    }
  }, [roomId, token, onRoomUpdated]);

  const syncNewMessages = useCallback(
    async (includeMeta = false, refreshReadState = false) => {
      if (!roomId || !token || accessError || syncingRef.current) return;
      syncingRef.current = true;
      try {
        const after = refreshReadState ? undefined : lastMessageAtRef.current;
        const [incoming] = await Promise.all([
          fetchChatRoomMessages(roomId, token, 50, after) as Promise<ChatMessage[]>,
          includeMeta ? reloadRoomMeta() : Promise.resolve(),
        ]);

        if (Array.isArray(incoming) && incoming.length > 0) {
          if (refreshReadState) {
            setMessages(incoming);
          } else {
            setMessages((prev) => {
              const seen = new Set(prev.map((m) => m.id));
              const additions = incoming.filter((m) => m.id && !seen.has(m.id));
              if (additions.length === 0) return prev;
              return [...prev, ...additions];
            });
            lastActivityRef.current = Date.now();
          }

          const hasIncomingFromPartner =
            Boolean(currentUser?.id) &&
            incoming.some((m) => m.senderId !== currentUser!.id && !m.isRead);
          if (hasIncomingFromPartner && document.visibilityState === 'visible') {
            await markChatRoomRead(roomId, token).catch(() => {});
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new Event('chat-unread-refresh'));
            }
          }
        }
      } catch {
        // non-fatal background sync failure
      } finally {
        syncingRef.current = false;
      }
    },
    [roomId, token, accessError, currentUser, reloadRoomMeta, setMessages],
  );

  // Track latest message timestamp for incremental `?after=` queries and keep cache warm.
  useEffect(() => {
    const latest = messages[messages.length - 1];
    lastMessageAtRef.current = latest?.createdAt || undefined;
    if (!loadingRoom && !accessError) {
      onMessagesUpdated?.(roomId, messages);
    }
  }, [messages, loadingRoom, accessError, roomId, onMessagesUpdated]);

  // Signal-only Supabase Realtime Broadcast subscription (zero PII, ~100-200ms).
  useEffect(() => {
    const topic = roomMeta?.realtimeTopic;
    if (!topic || !isSupabaseRealtimeConfigured() || accessError) {
      queueMicrotask(() => setSupabaseConnected(false));
      return;
    }

    const unsubscribe = subscribeToRefreshTopic(
      topic,
      (signal: RealtimeRefreshSignal) => {
        if (signal.type === 'room_state') {
          void reloadRoomMeta();
          void syncNewMessages(false, false);
        } else if (signal.type === 'read') {
          void syncNewMessages(false, true);
        } else {
          void syncNewMessages(true, false);
        }
      },
      (connected) => {
        setSupabaseConnected(connected);
      },
    );

    return () => {
      unsubscribe();
    };
  }, [roomMeta?.realtimeTopic, accessError, reloadRoomMeta, syncNewMessages]);

  const isLiveConnected = supabaseConnected || isConnected;

  // Smart fallback: tab-focus catch-up always, and adaptive polling (3s active -> 10s idle)
  // ONLY when neither Supabase Realtime nor Socket.io is connected.
  useEffect(() => {
    if (!roomId || !token || accessError) return;

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncNewMessages(true, true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    if (isLiveConnected) {
      return () => {
        document.removeEventListener('visibilitychange', handleVisibility);
      };
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (cancelled) return;
      const idleMs = Date.now() - lastActivityRef.current;
      const delayMs = idleMs < 30_000 ? 3_000 : 10_000;
      timer = setTimeout(async () => {
        if (cancelled) return;
        if (document.visibilityState === 'visible') {
          await syncNewMessages(true, false);
        }
        schedule();
      }, delayMs);
    };
    schedule();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [roomId, token, accessError, isLiveConnected, syncNewMessages]);

  useEffect(() => {
    if (!roomId || !token) return;
    let cancelled = false;
    const cached = getCachedMessages?.(roomId);
    const hasWarmCache = Boolean(initialRoomMetaRef.current && cached !== undefined);
    const afterCursor =
      cached && cached.length > 0 ? cached[cached.length - 1]?.createdAt : undefined;

    if (!hasWarmCache) {
      queueMicrotask(() => {
        if (!cancelled) {
          setLoadingRoom(true);
          setAccessError(null);
          setAccessStatus(null);
          setComposerError(null);
        }
      });
    }

    Promise.all([
      fetchChatRoomById(roomId, token),
      fetchChatRoomMessages(roomId, token, 50, hasWarmCache ? afterCursor : undefined),
    ])
      .then(([meta, history]: [ChatRoomSummary, ChatMessage[]]) => {
        if (cancelled) return;
        setRoomMeta(meta);
        onRoomUpdated?.(meta);
        if (Array.isArray(history)) {
          if (hasWarmCache && afterCursor) {
            if (history.length > 0) {
              setMessages((prev) => {
                const seen = new Set(prev.map((m) => m.id));
                const additions = history.filter((m) => m.id && !seen.has(m.id));
                return additions.length > 0 ? [...prev, ...additions] : prev;
              });
            }
          } else {
            setMessages(history);
          }
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('chat-unread-refresh'));
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const status = getErrorStatus(err) ?? 500;
        if (status === 401) {
          onUnauthorized?.();
          return;
        }
        setAccessStatus(status);
        if (status === 400) {
          setAccessError(
            lang === 'ar'
              ? 'معرّف المحادثة غير صالح.'
              : lang === 'fr'
              ? 'Identifiant de conversation invalide.'
              : 'Invalid chat room ID.',
          );
        } else if (status === 404) {
          setAccessError(
            lang === 'ar'
              ? 'لم يتم العثور على هذه المحادثة.'
              : lang === 'fr'
              ? 'Conversation introuvable.'
              : 'Chat room not found.',
          );
        } else if (status === 403) {
          setAccessError(
            lang === 'ar'
              ? 'لا تملك صلاحية الوصول إلى هذه المحادثة.'
              : lang === 'fr'
              ? 'Vous n’êtes pas autorisé à accéder à cette conversation.'
              : 'You are not authorized to access this chat room.',
          );
        } else {
          setAccessError(
            lang === 'ar'
              ? 'تعذر تحميل المحادثة حالياً.'
              : lang === 'fr'
              ? 'Impossible de charger la conversation.'
              : 'Unable to load this chat room right now.',
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingRoom(false);
      });

    return () => {
      cancelled = true;
    };
  }, [roomId, token, lang, getCachedMessages, onRoomUpdated, onUnauthorized, setMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  useEffect(() => {
    return () => {
      if (selectedImagePreview) URL.revokeObjectURL(selectedImagePreview);
    };
  }, [selectedImagePreview]);

  const clearSelectedImage = () => {
    if (selectedImagePreview) URL.revokeObjectURL(selectedImagePreview);
    setSelectedImageFile(null);
    setSelectedImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleImagePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setComposerError(
        lang === 'ar'
          ? 'حجم الصورة يجب ألا يتجاوز 4 ميغابايت'
          : lang === 'fr'
          ? 'La taille maximale de l’image est de 4 Mo'
          : 'Image size must be 4 MB or less',
      );
      return;
    }
    setComposerError(null);
    if (selectedImagePreview) URL.revokeObjectURL(selectedImagePreview);
    setSelectedImageFile(file);
    setSelectedImagePreview(URL.createObjectURL(file));
  };

  const dispatchOutgoing = async (payload: {
    content?: string;
    attachmentUrl?: string;
    attachmentType?: 'IMAGE' | 'VOICE_NOTE';
  }): Promise<boolean> => {
    const ack = await sendMessage(payload);
    if (ack.viaSocket) {
      if (!ack.ok) {
        setComposerError(ack.error || 'Failed to send message');
        await reloadRoomMeta();
        return false;
      }
      lastActivityRef.current = Date.now();
      await reloadRoomMeta();
      return true;
    }

    // Fallback to REST when socket is temporarily disconnected
    try {
      const saved = (await sendChatMessageRest(roomId, payload, token)) as ChatMessage;
      setMessages((prev) => {
        if (saved?.id && prev.some((m) => m.id === saved.id)) return prev;
        return [...prev, saved];
      });
      lastActivityRef.current = Date.now();
      await reloadRoomMeta();
      return true;
    } catch (err: unknown) {
      setComposerError(getErrorMessage(err, 'Failed to send message'));
      await reloadRoomMeta();
      return false;
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || uploadingMedia || !token || accessError || isRecording) return;

    const trimmed = inputText.trim();
    const hasImage = Boolean(selectedImageFile);
    const hasVoice = Boolean(audioBlob);
    if (!trimmed && !hasImage && !hasVoice) return;

    setComposerError(null);
    setSending(true);
    sendTyping(false);

    try {
      if (hasImage && selectedImageFile) {
        setUploadingMedia(true);
        const uploaded = await uploadFile(selectedImageFile, 'image', token);
        setUploadingMedia(false);
        const ok = await dispatchOutgoing({
          content: trimmed || undefined,
          attachmentUrl: uploaded.url,
          attachmentType: 'IMAGE',
        });
        if (ok) {
          setInputText('');
          clearSelectedImage();
        }
        return;
      }

      if (hasVoice && audioBlob) {
        setUploadingMedia(true);
        const baseMime = (audioBlob.type || 'audio/webm').split(';')[0].trim().toLowerCase();
        const ext = baseMime.includes('mp4')
          ? 'mp4'
          : baseMime.includes('ogg')
          ? 'ogg'
          : baseMime.includes('wav')
          ? 'wav'
          : 'webm';
        const voiceFile = new File([audioBlob], `voice-note.${ext}`, {
          type: baseMime || 'audio/webm',
        });
        const uploaded = await uploadFile(voiceFile, 'audio', token);
        setUploadingMedia(false);
        const ok = await dispatchOutgoing({
          content: trimmed || undefined,
          attachmentUrl: uploaded.url,
          attachmentType: 'VOICE_NOTE',
        });
        if (ok) {
          setInputText('');
          resetRecording();
        }
        return;
      }

      const ok = await dispatchOutgoing({ content: trimmed });
      if (ok) {
        setInputText('');
      }
    } catch (err: unknown) {
      setComposerError(getErrorMessage(err, 'Failed to upload attachment'));
    } finally {
      setUploadingMedia(false);
      setSending(false);
    }
  };

  const handleAcceptOffer = async () => {
    if (!roomMeta?.quoteId || offerActionLoading) return;
    if (!confirm(t.chatAcceptConfirm)) return;
    setOfferActionLoading('accept');
    try {
      await acceptQuote(roomMeta.quoteId, token);
      await reloadRoomMeta();
    } catch (err: unknown) {
      setComposerError(getErrorMessage(err, 'Failed to accept offer'));
    } finally {
      setOfferActionLoading(null);
    }
  };

  const handleDeclineOffer = async () => {
    if (!roomMeta?.quoteId || offerActionLoading) return;
    if (!confirm(t.chatDeclineConfirm)) return;
    setOfferActionLoading('decline');
    try {
      await declineQuote(roomMeta.quoteId, token);
      await reloadRoomMeta();
    } catch (err: unknown) {
      setComposerError(getErrorMessage(err, 'Failed to decline offer'));
    } finally {
      setOfferActionLoading(null);
    }
  };

  if (loadingRoom) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 bg-background">
        <div className="w-9 h-9 border-4 border-primary-container border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-xs font-semibold text-text-secondary">{t.loading}</p>
      </div>
    );
  }

  if (accessError) {
    const isNotFoundOrBad = accessStatus === 400 || accessStatus === 404;
    const isServerErr = (accessStatus ?? 0) >= 500;
    return (
      <div className="flex-1 bg-background flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-surface-container-lowest rounded-2xl p-6 border border-border-subtle elevation-1 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-error-container text-on-error-container flex items-center justify-center mx-auto">
            <span className="material-symbols-outlined text-[26px]">
              {isNotFoundOrBad ? 'chat_error' : isServerErr ? 'cloud_off' : 'lock'}
            </span>
          </div>
          <p className="text-sm font-semibold text-primary leading-relaxed">{accessError}</p>
          <div className="flex gap-2.5">
            <Link
              href={`/${lang}/chat`}
              className="flex-1 min-h-[42px] rounded-xl bg-primary-container text-on-primary text-sm font-semibold flex items-center justify-center"
            >
              {t.chatBackToInbox}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isPro = currentUser?.role === 'PRO';
  const partnerLabel = roomMeta ? getChatPartnerLabel(roomMeta, lang) : '';
  const partnerPhone = roomMeta?.isContactUnlocked ? roomMeta.partner?.phoneNumber : null;
  const serviceLabel = roomMeta
    ? formatServiceName(
        {
          slug: roomMeta.serviceSlug || undefined,
          nameFr: roomMeta.serviceNameFr || roomMeta.serviceName || undefined,
          nameAr: roomMeta.serviceNameAr || roomMeta.serviceName || undefined,
        },
        lang,
      )
    : '';
  const communeLabel = roomMeta
    ? formatCommuneName(
        {
          nameFr: roomMeta.communeNameFr || roomMeta.communeName || undefined,
          nameAr: roomMeta.communeNameAr || roomMeta.communeName || undefined,
        },
        lang,
      )
    : '';

  const quoteStatus = roomMeta?.quoteStatus || 'NONE';
  const isDeclined = quoteStatus === 'DECLINED' || quoteStatus === 'WITHDRAWN';
  const isRequestClosed =
    roomMeta?.requestStatus === 'CANCELLED' || roomMeta?.requestStatus === 'EXPIRED';
  const waitingForProFirstMsg = !isPro && messages.length === 0;
  const canSend =
    !isDeclined && !isRequestClosed && !waitingForProFirstMsg && roomMeta?.canSendMessage !== false;

  const lockBannerText = isDeclined
    ? isPro
      ? t.chatDeclinedLockedPro
      : t.chatDeclinedLockedCustomer
    : isRequestClosed
    ? t.chatClosedLocked
    : waitingForProFirstMsg
    ? t.chatWaitingFirstMsg
    : !canSend
    ? t.chatClosedLocked
    : null;

  return (
    <div className="flex flex-col h-full bg-background">
      {/* 1. Thread Header */}
      <header className="sticky top-0 z-20 bg-surface-container-lowest border-b border-border-subtle px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Link
            href={`/${lang}/chat`}
            aria-label={t.chatBackToInbox}
            className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-primary hover:bg-surface-subtle shrink-0"
          >
            <span className="material-symbols-outlined text-[22px]">
              {lang === 'ar' ? 'arrow_forward' : 'arrow_back'}
            </span>
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="text-sm sm:text-base font-bold text-primary truncate">
                {partnerLabel}
              </h2>
              {roomMeta?.partner?.role === 'PRO' && (
                <span className="inline-flex items-center gap-0.5 bg-amber-bg text-on-tertiary-fixed-variant px-1.5 py-0.5 rounded-full text-[10px] font-semibold shrink-0">
                  <span
                    className="material-symbols-outlined text-amber-star text-[13px]"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    verified
                  </span>
                  <span>{t.verified}</span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-text-secondary truncate">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isLiveConnected ? 'bg-secondary' : 'bg-amber-star'
                }`}
              />
              <span className="truncate">
                {serviceLabel}
                {communeLabel ? ` • ${communeLabel}` : ''}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {partnerPhone && (
            <a
              href={`tel:${partnerPhone}`}
              className="min-h-[38px] px-3 rounded-full bg-surface-tint-teal text-primary-container hover:bg-secondary-container transition-colors flex items-center gap-1.5 font-bold text-xs"
            >
              <span className="material-symbols-outlined text-[17px]">call</span>
              <span className="hidden sm:inline" dir="ltr">
                {partnerPhone}
              </span>
            </a>
          )}
          {!isPro && roomMeta?.requestId && (
            <Link
              href={`/${lang}/request/track/${roomMeta.requestId}`}
              className="min-h-[38px] px-3 rounded-full border border-border-strong bg-white hover:bg-surface-subtle text-primary text-xs font-semibold flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[16px]">assignment</span>
              <span className="hidden sm:inline">{t.chatViewDetails}</span>
            </Link>
          )}
        </div>
      </header>

      {/* 2. Pinned Offer Action Bar */}
      <section className="bg-surface-container-lowest border-b border-border-subtle px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        {quoteStatus === 'NONE' && (
          <>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-tint-teal text-secondary text-xs font-semibold">
              <span className="material-symbols-outlined text-[15px]">forum</span>
              <span>{t.chatOfferPreBadge}</span>
            </span>
            {isPro && roomMeta?.canMakeOffer && (
              <button
                type="button"
                onClick={() => setOfferModalOpen(true)}
                className="min-h-[38px] px-4 rounded-xl bg-primary-container hover:bg-brand-emerald text-on-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <span className="material-symbols-outlined text-[17px]">request_quote</span>
                <span>{t.chatMakeInitialOffer}</span>
              </button>
            )}
          </>
        )}

        {quoteStatus === 'PENDING' && (
          <>
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-bg text-on-tertiary-fixed-variant text-xs font-semibold shrink-0">
                {t.chatFilterOfferSent}
              </span>
              <span className="text-sm font-bold text-primary-container truncate">
                {Number(roomMeta?.estimatedPriceMinDzd || 0).toLocaleString()}
                {roomMeta?.estimatedPriceMaxDzd
                  ? ` – ${Number(roomMeta.estimatedPriceMaxDzd).toLocaleString()}`
                  : ''}{' '}
                {t.dzdCurrency}
              </span>
            </div>

            {!isPro && roomMeta?.quoteId ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={offerActionLoading !== null}
                  onClick={handleDeclineOffer}
                  className="min-h-[36px] px-3 rounded-lg border border-error/40 text-error hover:bg-error-container/40 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {offerActionLoading === 'decline' ? '...' : t.chatDeclineOffer}
                </button>
                <button
                  type="button"
                  disabled={offerActionLoading !== null}
                  onClick={handleAcceptOffer}
                  className="min-h-[36px] px-3.5 rounded-lg bg-primary-container hover:bg-brand-emerald text-on-primary text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {offerActionLoading === 'accept' ? '...' : t.chatAcceptOffer}
                </button>
              </div>
            ) : (
              <span className="text-xs text-text-secondary font-medium">
                {t.chatOfferPendingCustomer}
              </span>
            )}
          </>
        )}

        {quoteStatus === 'ACCEPTED' && (
          <>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container text-xs font-bold">
              <span className="material-symbols-outlined text-[15px]">check_circle</span>
              <span>{t.chatOfferAcceptedBadge}</span>
            </span>
            <span className="text-sm font-bold text-primary-container">
              {Number(roomMeta?.estimatedPriceMinDzd || 0).toLocaleString()} {t.dzdCurrency}
            </span>
          </>
        )}

        {isDeclined && (
          <>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-error-container text-on-error-container text-xs font-bold">
              <span className="material-symbols-outlined text-[15px]">block</span>
              <span>{t.chatOfferDeclinedBadge}</span>
            </span>
            <span className="text-xs text-text-secondary font-medium">
              {Number(roomMeta?.estimatedPriceMinDzd || 0).toLocaleString()} {t.dzdCurrency}
            </span>
          </>
        )}
      </section>

      {/* 3. Safety / Privacy Reminder */}
      <div className="px-3 sm:px-4 pt-3">
        <div className="bg-surface-warm border border-border-subtle rounded-xl px-3 py-2 flex items-start gap-2">
          <span className="material-symbols-outlined text-guarantee-blue text-[17px] mt-0.5 shrink-0">
            shield_lock
          </span>
          <p className="text-[11px] sm:text-xs text-on-surface-variant leading-relaxed">
            {roomMeta?.isContactUnlocked ? t.chatSafetyAccepted : t.chatSafetyPreAccept}
          </p>
        </div>
      </div>

      {/* 4. Messages Feed */}
      <main className="flex-1 overflow-y-auto px-3 sm:px-4 py-4 flex flex-col gap-3">
        {messages.length === 0 ? (
          <div className="text-center py-10 space-y-2">
            <span className="material-symbols-outlined text-[36px] text-text-tertiary">
              chat_bubble_outline
            </span>
            <p className="text-xs sm:text-sm text-text-secondary max-w-sm mx-auto">
              {isPro
                ? lang === 'ar'
                  ? 'أرسل الرسالة الأولى للزبون للاستفسار عن التفاصيل قبل إرسال عرض السعر.'
                  : lang === 'fr'
                  ? 'Envoyez le premier message au client pour poser vos questions avant d’envoyer une offre.'
                  : 'Send the first message to clarify details before submitting your offer.'
                : t.chatWaitingFirstMsg}
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const msgRole = msg.sender?.role || msg.senderRole;
            const isMe =
              (currentUser?.id && msg.senderId === currentUser.id) ||
              (!msg.senderId && msgRole === currentUser?.role);
            const attachmentUrl = msg.attachmentUrl ? getFileUrl(msg.attachmentUrl) : null;

            return (
              <div
                key={msg.id || idx}
                className={`flex flex-col max-w-[84%] sm:max-w-[74%] ${
                  isMe ? 'items-end self-end' : 'items-start self-start'
                }`}
              >
                <div
                  className={`rounded-2xl px-3.5 py-2.5 shadow-sm text-sm leading-relaxed space-y-2 ${
                    isMe
                      ? 'bg-primary-container text-on-primary rounded-ee-sm'
                      : 'bg-surface-container-lowest border border-border-subtle text-on-surface rounded-es-sm'
                  }`}
                >
                  {msg.attachmentType === 'IMAGE' && attachmentUrl && (
                    <a
                      href={attachmentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="block rounded-xl overflow-hidden border border-white/15"
                    >
                      <Image
                        src={attachmentUrl}
                        alt={t.chatPhotoLabel}
                        width={280}
                        height={210}
                        unoptimized
                        className="max-w-[260px] w-full h-auto max-h-64 object-cover"
                      />
                    </a>
                  )}

                  {msg.attachmentType === 'VOICE_NOTE' && attachmentUrl && (
                    <div className="flex items-center gap-2 min-w-[210px] sm:min-w-[240px]">
                      <audio controls src={attachmentUrl} className="w-full h-9" />
                    </div>
                  )}

                  {msg.content && <p className="whitespace-pre-wrap break-words">{msg.content}</p>}
                </div>

                <div className="flex items-center gap-1 mt-1 px-1 text-[10px] text-text-tertiary">
                  <span>
                    {msg.createdAt
                      ? new Date(msg.createdAt).toLocaleTimeString(
                          lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-DZ' : 'en-GB',
                          { hour: '2-digit', minute: '2-digit' },
                        )
                      : ''}
                  </span>
                  {isMe && (
                    <span
                      className={`material-symbols-outlined text-[13px] ${
                        msg.isRead ? 'text-secondary' : 'text-text-tertiary'
                      }`}
                    >
                      {msg.isRead ? 'done_all' : 'done'}
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}

        {isTyping && (
          <div className="flex items-start self-start">
            <div className="bg-surface-container-lowest border border-border-subtle text-text-secondary rounded-xl px-3.5 py-2 text-xs italic">
              {t.typingIndicator}
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </main>

      {/* 5. Composer OR Locked Banner */}
      <footer className="bg-surface-container-lowest border-t border-border-subtle px-3 py-2.5 z-20 space-y-2">
        {!canSend || lockBannerText ? (
          <div
            className={`rounded-xl px-3.5 py-3 flex items-center gap-2 text-xs sm:text-sm font-semibold ${
              isDeclined
                ? 'bg-error-container/70 text-on-error-container'
                : 'bg-surface-subtle text-text-secondary'
            }`}
          >
            <span className="material-symbols-outlined text-[19px] shrink-0">
              {isDeclined ? 'block' : 'schedule'}
            </span>
            <span>{lockBannerText}</span>
          </div>
        ) : (
          <>
            {(composerError || recorderError) && (
              <div className="rounded-lg bg-error-container text-on-error-container px-3 py-1.5 text-xs font-semibold flex items-center justify-between gap-2">
                <span>{composerError || recorderError}</span>
                <button
                  type="button"
                  onClick={() => setComposerError(null)}
                  className="text-on-error-container/80 hover:text-on-error-container cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              </div>
            )}

            {/* Pending Image Preview */}
            {selectedImagePreview && (
              <div className="flex items-center gap-2.5 p-2 rounded-xl bg-surface-subtle border border-border-subtle">
                <Image
                  src={selectedImagePreview}
                  alt={t.chatPhotoLabel}
                  width={48}
                  height={48}
                  unoptimized
                  className="w-12 h-12 rounded-lg object-cover shrink-0"
                />
                <span className="text-xs font-semibold text-primary truncate flex-1">
                  {selectedImageFile?.name || t.chatPhotoLabel}
                </span>
                <button
                  type="button"
                  onClick={clearSelectedImage}
                  aria-label={t.cancel}
                  className="w-8 h-8 rounded-full hover:bg-surface-container-high flex items-center justify-center text-text-secondary cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]">close</span>
                </button>
              </div>
            )}

            {/* Voice Memo Recording / Preview Bar */}
            {(isRecording || audioUrl) && (
              <div className="flex items-center gap-2.5 p-2 rounded-xl bg-surface-tint-teal border border-secondary-fixed">
                {isRecording ? (
                  <>
                    <span className="w-2.5 h-2.5 rounded-full bg-error animate-pulse shrink-0" />
                    <span className="text-xs font-bold text-primary flex-1 tabular-nums">
                      {t.recordingActive} ({recordingDuration}s / 30s)
                    </span>
                    <button
                      type="button"
                      onClick={stopRecording}
                      className="min-h-[34px] px-3 rounded-lg bg-error text-white text-xs font-bold cursor-pointer"
                    >
                      {t.chatStopVoice}
                    </button>
                  </>
                ) : (
                  <>
                    <audio controls src={audioUrl || undefined} className="flex-1 h-9" />
                    <button
                      type="button"
                      onClick={resetRecording}
                      aria-label={t.chatDiscardVoice}
                      className="w-8 h-8 rounded-full hover:bg-surface-container-high flex items-center justify-center text-error cursor-pointer shrink-0"
                    >
                      <span className="material-symbols-outlined text-[18px]">delete</span>
                    </button>
                  </>
                )}
              </div>
            )}

            <form onSubmit={handleSend} className="flex items-center gap-1.5 sm:gap-2">
              {/* Attach Image */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleImagePicked}
                className="sr-only"
              />
              <button
                type="button"
                disabled={sending || isRecording || Boolean(audioBlob)}
                onClick={() => fileInputRef.current?.click()}
                aria-label={t.chatAttachPhoto}
                title={t.chatAttachPhoto}
                className="min-w-[40px] min-h-[40px] rounded-full text-primary hover:bg-surface-subtle flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[21px]">photo_camera</span>
              </button>

              {/* Record Voice Memo */}
              <button
                type="button"
                disabled={sending || Boolean(selectedImageFile)}
                onClick={() => (isRecording ? stopRecording() : void startRecording())}
                aria-label={isRecording ? t.chatStopVoice : t.chatRecordVoice}
                title={isRecording ? t.chatStopVoice : t.chatRecordVoice}
                className={`min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer transition-colors ${
                  isRecording
                    ? 'bg-error text-white'
                    : 'text-primary hover:bg-surface-subtle'
                }`}
              >
                <span className="material-symbols-outlined text-[21px]">
                  {isRecording ? 'stop' : 'mic'}
                </span>
              </button>

              {/* Text Input */}
              <input
                id="message-input"
                type="text"
                autoComplete="off"
                value={inputText}
                onChange={(e) => {
                  setInputText(e.target.value);
                  sendTyping(e.target.value.length > 0);
                }}
                placeholder={uploadingMedia ? t.chatUploadingMedia : t.messagePlaceholder}
                disabled={uploadingMedia || isRecording}
                className="flex-1 min-w-0 min-h-[42px] bg-surface-subtle border border-border-subtle rounded-full px-4 text-sm text-on-surface placeholder:text-text-tertiary focus:outline-none focus:border-primary-container focus:ring-1 focus:ring-primary-container"
              />

              {/* Send Button */}
              <button
                type="submit"
                aria-label={t.sendMsg}
                disabled={
                  sending ||
                  uploadingMedia ||
                  isRecording ||
                  (!inputText.trim() && !selectedImageFile && !audioBlob)
                }
                className="min-w-[42px] min-h-[42px] rounded-full bg-primary-container text-on-primary hover:bg-brand-emerald active:scale-95 transition-all flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer"
              >
                {sending || uploadingMedia ? (
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <span className="material-symbols-outlined text-[20px]">send</span>
                )}
              </button>
            </form>
          </>
        )}
      </footer>

      {isPro && roomMeta?.requestId && (
        <ChatOfferModal
          lang={lang}
          requestId={roomMeta.requestId}
          token={token}
          isOpen={offerModalOpen}
          onClose={() => setOfferModalOpen(false)}
          onSubmitted={() => {
            void reloadRoomMeta();
          }}
        />
      )}
    </div>
  );
}
