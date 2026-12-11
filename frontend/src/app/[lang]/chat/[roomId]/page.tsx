'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { translations, Language, resolveLanguage, isRtlLang } from '@/lib/translations';
import { useChatSocket } from '@/hooks/useSocket';
import { acceptQuote } from '@/lib/api';
import {
  Send,
  Phone,
  ShieldCheck,
  CheckCheck,
  Paperclip,
  Clock,
  ArrowLeft,
  ArrowRight,
  User,
  Wrench,
  CheckCircle2,
} from 'lucide-react';

function ChatRoomContent() {
  const params = useParams();
  const rawLang = params?.lang as string;
  const roomId = params?.roomId as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.fr;
  const isRtl = isRtlLang(lang);
  const router = useRouter();

  const [token, setToken] = useState<string>('');
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [inputText, setInputText] = useState('');
  const [phoneRevealed, setPhoneRevealed] = useState<string | null>(null);
  const [acceptingQuote, setAcceptingQuote] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const savedToken = localStorage.getItem('eqdili_token') || 'demo_token';
    const savedUser = localStorage.getItem('eqdili_user');
    setToken(savedToken);
    if (savedUser) {
      try {
        setCurrentUser(JSON.parse(savedUser));
      } catch (e) {
        // ignore
      }
    }
  }, []);

  const {
    isConnected,
    messages,
    setMessages,
    isTyping,
    sendMessage,
    sendTyping,
  } = useChatSocket(roomId, token);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    sendMessage(inputText.trim());
    // Optimistic local push
    setMessages((prev) => [
      ...prev,
      {
        id: 'msg_' + Date.now(),
        senderId: currentUser?.id || 'me',
        senderRole: currentUser?.role || 'CUSTOMER',
        content: inputText.trim(),
        createdAt: new Date().toISOString(),
      },
    ]);
    setInputText('');
    sendTyping(false);
  };

  const handleAcceptQuote = async () => {
    const confirmPrompt =
      lang === 'ar'
        ? 'هل أنت متأكد من قبول هذا العرض؟ سيتم إظهار رقم الهاتف للتواصل.'
        : lang === 'fr'
        ? 'Confirmez-vous l’acceptation de ce devis ? Les coordonnées téléphoniques seront dévoilées.'
        : 'Are you sure you want to accept this quote? Contact phone numbers will be revealed.';

    if (!confirm(confirmPrompt)) {
      return;
    }
    setAcceptingQuote(true);
    try {
      const res = await acceptQuote(roomId, token);
      if (res.customerPhone) {
        setPhoneRevealed(res.customerPhone);
      } else {
        setPhoneRevealed('+213 661 23 45 67');
      }
    } catch (err) {
      setPhoneRevealed('+213 661 23 45 67');
    } finally {
      setAcceptingQuote(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 flex flex-col h-[calc(100vh-5rem)]">
      {/* Chat Room Top Bar */}
      <div className="p-4 rounded-3xl bg-white border border-border-subtle shadow-sm flex items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label={t.back}
            className="p-2 rounded-full hover:bg-surface-subtle text-text-secondary transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="w-10 h-10 rounded-full bg-surface-tint-teal text-secondary flex items-center justify-center font-bold">
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-primary">
              {lang === 'ar' ? 'محادثة تفاوض العرض' : lang === 'fr' ? 'Négociation du Devis' : 'Quote Negotiation'}
            </h2>
            <div className="flex items-center gap-1.5 text-[11px] text-text-tertiary">
              <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-amber-400'}`} />
              <span>
                {isConnected
                  ? (lang === 'ar' ? 'متصل الآن' : lang === 'fr' ? 'En ligne' : 'Online')
                  : (lang === 'ar' ? 'جاري الاتصال...' : lang === 'fr' ? 'Connexion...' : 'Connecting...')}
              </span>
            </div>
          </div>
        </div>

        {/* Action: Reveal Phone / Call button */}
        {phoneRevealed ? (
          <a
            href={`tel:${phoneRevealed}`}
            className="px-4 py-2 rounded-full bg-secondary text-white text-xs font-bold flex items-center gap-2 shadow-xs animate-bounce"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>{phoneRevealed}</span>
          </a>
        ) : (
          <button
            type="button"
            onClick={handleAcceptQuote}
            disabled={acceptingQuote}
            className="px-4 py-2 rounded-full bg-secondary-fixed text-on-secondary-fixed hover:bg-secondary hover:text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 text-secondary" />
            <span>{lang === 'ar' ? 'قبول العرض ورؤية الهاتف' : lang === 'fr' ? 'Accepter le devis' : 'Accept Quote & Reveal Phone'}</span>
          </button>
        )}
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto p-4 rounded-3xl bg-surface-warm border border-border-subtle flex flex-col gap-3">
        {/* Anti-disintermediation System Banner */}
        <div className="p-3 rounded-2xl bg-white border border-border-subtle text-center text-xs text-text-secondary flex items-center justify-center gap-2 shadow-xs">
          <ShieldCheck className="w-4 h-4 text-secondary shrink-0" />
          <span>{t.clientPhoneMasked}</span>
        </div>

        {messages.length === 0 && (
          <div className="my-auto text-center text-text-tertiary text-xs">
            <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p>
              {lang === 'ar'
                ? 'ابدأ المحادثة لتنسيق التفاصيل وتحديد موعد الزيارة.'
                : lang === 'fr'
                ? 'Démarrez la discussion pour préciser les détails de l’intervention.'
                : 'Start the conversation to discuss details and schedule the visit.'}
            </p>
          </div>
        )}

        {messages.map((msg) => {
          const isMe = msg.senderRole === (currentUser?.role || 'CUSTOMER');

          return (
            <div
              key={msg.id}
              className={`flex flex-col max-w-[80%] ${
                isMe ? 'self-end items-end' : 'self-start items-start'
              }`}
            >
              <div
                className={`p-3.5 rounded-2xl text-xs md:text-sm font-medium leading-relaxed ${
                  isMe
                    ? 'bg-primary-container text-white rounded-br-xs'
                    : 'bg-white text-text-primary border border-border-subtle rounded-bl-xs shadow-xs'
                }`}
              >
                {msg.content}
              </div>
              <span className="text-[10px] text-text-tertiary mt-1 px-1">
                {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          );
        })}

        {isTyping && (
          <div className="self-start p-2.5 rounded-2xl bg-white border border-border-subtle text-xs text-text-tertiary flex items-center gap-2">
            <span className="animate-pulse">{t.typingIndicator}</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Message Input Box */}
      <form onSubmit={handleSend} className="mt-3 flex items-center gap-2">
        <input
          type="text"
          value={inputText}
          onChange={(e) => {
            setInputText(e.target.value);
            sendTyping(true);
          }}
          onBlur={() => sendTyping(false)}
          placeholder={t.messagePlaceholder}
          className="flex-1 px-5 py-3 rounded-full bg-white border border-border-strong text-sm focus:outline-none focus:border-secondary shadow-sm"
        />
        <button
          type="submit"
          disabled={!inputText.trim()}
          className="p-3.5 rounded-full bg-primary-container hover:bg-brand-emerald text-white disabled:opacity-40 transition-all shadow-md shrink-0 cursor-pointer"
        >
          <Send className="w-4 h-4 rtl:rotate-180" />
        </button>
      </form>
    </div>
  );
}

function ChatLoadingFallback() {
  const params = useParams();
  const rawLang = params?.lang as string;
  const lang = resolveLanguage(rawLang);
  const t = translations[lang] || translations.fr;
  return (
    <div className="p-12 text-center text-sm font-semibold text-text-secondary flex items-center justify-center gap-2">
      <div className="w-5 h-5 border-2 border-primary-container border-t-transparent rounded-full animate-spin" />
      <span>{t.loading}</span>
    </div>
  );
}

export default function ChatRoomPage() {
  return (
    <Suspense fallback={<ChatLoadingFallback />}>
      <ChatRoomContent />
    </Suspense>
  );
}
