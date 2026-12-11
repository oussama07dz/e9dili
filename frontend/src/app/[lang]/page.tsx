'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import { translations, Language, resolveLanguage, formatServiceName, formatCommuneName, formatStatus, formatUrgency } from '@/lib/translations';
import { fetchCommunes, fetchWilayas, fetchCustomerRequests, getFileUrl } from '@/lib/api';
import {
  Search,
  MapPin,
  ArrowRight,
  ArrowLeft,
  Star,
  CheckCircle,
  Shield,
  Clock,
  Sparkles,
  PhoneOff,
  Flame,
  Zap,
  Droplets,
  Tv,
  PlusCircle,
  ClipboardList,
  Coins,
  ChevronRight,
  ChevronLeft,
  Wrench,
  AlertCircle,
  User,
} from 'lucide-react';

// --- CUSTOMER DASHBOARD (Rendered when signed in as CUSTOMER) ---
function CustomerDashboard({ lang, currentUser }: { lang: Language; currentUser: any }) {
  const t = translations[lang] || translations.fr;
  const isRtl = lang === 'ar';
  const Arrow = ArrowRight;

  const [requests, setRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('eqdili_token');
    if (!token) {
      setLoading(false);
      return;
    }

    fetchCustomerRequests(token)
      .then((data) => {
        if (Array.isArray(data)) {
          setRequests(data);
        }
      })
      .catch((err) => {
        console.error('Error fetching customer requests:', err);
        setError(err.message || 'Failed to load requests');
      })
      .finally(() => setLoading(false));
  }, []);

  const getStatusBadge = (status: string) => {
    const text = formatStatus(status, lang);
    switch (status) {
      case 'OPEN':
        return (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
            {text}
          </span>
        );
      case 'QUOTED':
        return (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
            {text}
          </span>
        );
      case 'ASSIGNED':
      case 'IN_PROGRESS':
        return (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-purple-50 text-purple-800 border border-purple-200">
            {text}
          </span>
        );
      case 'COMPLETED':
        return (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
            {text}
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-gray-100 text-gray-700 border border-gray-200">
            {text}
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-gray-100 text-gray-700">
            {text}
          </span>
        );
    }
  };

  const getUrgencyText = (urgency: string) => {
    return formatUrgency(urgency, lang);
  };

  return (
    <div className="w-full min-h-[calc(100vh-4rem)] bg-background py-8 md:py-12 px-4 md:px-6">
      <div className="max-w-[1280px] mx-auto space-y-8">
        {/* Welcome Banner */}
        <div className="p-6 md:p-8 rounded-3xl bg-forest-dark text-white shadow-md relative overflow-hidden">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-secondary-fixed text-xs font-semibold mb-3 border border-white/10">
                <Shield className="w-3.5 h-3.5 text-secondary-fixed" />
                <span>{t.wilayaBiskraPilot}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                {lang === 'ar' ? `مرحباً بك، ${currentUser.fullName} 👋` : lang === 'fr' ? `Bienvenue, ${currentUser.fullName} 👋` : `Welcome, ${currentUser.fullName} 👋`}
              </h1>
              <p className="text-sm text-surface-subtle mt-1 max-w-xl">
                {lang === 'ar'
                  ? 'تابع عروض أسعار الحرفيين لطلباتك، وتواصل مع الحرفي المختار مباشرة بدون وسيط.'
                  : lang === 'fr'
                  ? 'Consultez les devis des artisans pour vos interventions et suivez l’avancement de vos réparations.'
                  : 'Track artisan quotes for your home requests and connect directly with the chosen professional.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={`/${lang}/request/reparation-climatiseur`}
                className="px-6 py-3 rounded-full bg-primary-container hover:bg-brand-emerald text-white text-xs md:text-sm font-bold shadow-md transition-all flex items-center gap-2"
              >
                <PlusCircle className="w-4 h-4" />
                <span>{t.postNewRequest}</span>
              </Link>

              <Link
                href={`/${lang}/profile`}
                className="px-5 py-3 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs md:text-sm font-semibold transition-all border border-white/15 flex items-center gap-1.5"
              >
                <User className="w-4 h-4 text-secondary-fixed" />
                <span>{t.profileTitle}</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Quick Service Categories Launcher */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg md:text-xl font-black text-primary flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-secondary" />
              <span>{t.quickServices}</span>
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Link
              href={`/${lang}/request/reparation-climatiseur`}
              className="p-4 rounded-2xl bg-white border border-border-subtle hover:border-secondary hover:shadow-md transition-all flex flex-col items-center text-center group"
            >
              <div className="w-12 h-12 rounded-xl bg-surface-tint-teal text-secondary flex items-center justify-center mb-2.5 group-hover:scale-110 transition-transform">
                <Flame className="w-6 h-6" />
              </div>
              <span className="text-xs md:text-sm font-bold text-primary">{t.catHvac}</span>
              <span className="text-[10px] text-text-tertiary mt-0.5">
                {lang === 'ar' ? 'تصليح وشحن غاز' : lang === 'fr' ? 'Clim & Dépannage' : 'AC & Cooling'}
              </span>
            </Link>

            <Link
              href={`/${lang}/request/reparation-fuite-eau`}
              className="p-4 rounded-2xl bg-white border border-border-subtle hover:border-secondary hover:shadow-md transition-all flex flex-col items-center text-center group"
            >
              <div className="w-12 h-12 rounded-xl bg-surface-tint-teal text-secondary flex items-center justify-center mb-2.5 group-hover:scale-110 transition-transform">
                <Droplets className="w-6 h-6" />
              </div>
              <span className="text-xs md:text-sm font-bold text-primary">{t.catPlumbing}</span>
              <span className="text-[10px] text-text-tertiary mt-0.5">
                {lang === 'ar' ? 'تسربات وسخانات' : lang === 'fr' ? 'Fuites & Chauffe-eau' : 'Leaks & Heaters'}
              </span>
            </Link>

            <Link
              href={`/${lang}/request/panne-electrique-urgence`}
              className="p-4 rounded-2xl bg-white border border-border-subtle hover:border-secondary hover:shadow-md transition-all flex flex-col items-center text-center group"
            >
              <div className="w-12 h-12 rounded-xl bg-surface-tint-teal text-secondary flex items-center justify-center mb-2.5 group-hover:scale-110 transition-transform">
                <Zap className="w-6 h-6" />
              </div>
              <span className="text-xs md:text-sm font-bold text-primary">{t.catElectrical}</span>
              <span className="text-[10px] text-text-tertiary mt-0.5">
                {lang === 'ar' ? 'شورت وطابلو' : lang === 'fr' ? 'Court-circuit & LED' : 'Shorts & Panels'}
              </span>
            </Link>

            <Link
              href={`/${lang}/request/depannage-machine-a-laver`}
              className="p-4 rounded-2xl bg-white border border-border-subtle hover:border-secondary hover:shadow-md transition-all flex flex-col items-center text-center group"
            >
              <div className="w-12 h-12 rounded-xl bg-surface-tint-teal text-secondary flex items-center justify-center mb-2.5 group-hover:scale-110 transition-transform">
                <Tv className="w-6 h-6" />
              </div>
              <span className="text-xs md:text-sm font-bold text-primary">{t.catAppliance}</span>
              <span className="text-[10px] text-text-tertiary mt-0.5">
                {lang === 'ar' ? 'غسالات وثلاجات' : lang === 'fr' ? 'Lave-linge & Frigo' : 'Washers & Fridges'}
              </span>
            </Link>
          </div>
        </div>

        {/* My Requests Section */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg md:text-xl font-black text-primary flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-secondary" />
              <span>{t.activeRequests}</span>
            </h2>
            <span className="text-xs font-semibold text-text-tertiary font-mono">
              {requests.length} {lang === 'ar' ? 'طلب' : lang === 'fr' ? 'demandes' : 'requests'}
            </span>
          </div>

          {loading ? (
            <div className="p-12 text-center bg-white rounded-3xl border border-border-subtle">
              <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-xs text-text-secondary">
                {lang === 'ar' ? 'جاري تحميل طلباتك...' : lang === 'fr' ? 'Chargement de vos demandes...' : 'Loading your requests...'}
              </p>
            </div>
          ) : requests.length === 0 ? (
            <div className="p-8 md:p-12 rounded-3xl bg-white border border-border-subtle text-center flex flex-col items-center justify-center">
              <div className="w-16 h-16 rounded-2xl bg-surface-tint-teal text-secondary flex items-center justify-center mb-4">
                <ClipboardList className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-primary mb-1">{t.noRequestsYet}</h3>
              <p className="text-xs md:text-sm text-text-secondary max-w-md mb-6">
                {t.noRequestsSub}
              </p>
              <Link
                href={`/${lang}/request/reparation-climatiseur`}
                className="px-6 py-3 rounded-full bg-primary-container hover:bg-brand-emerald text-white text-xs md:text-sm font-bold shadow-sm transition-all flex items-center gap-2"
              >
                <PlusCircle className="w-4 h-4" />
                <span>{t.postNewRequest}</span>
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {requests.map((req) => {
                const quotesCount = req.quotes?.length || 0;
                const acceptedQuote = req.quotes?.find((q: any) => q.status === 'ACCEPTED');

                return (
                  <div
                    key={req.id}
                    className="p-5 md:p-6 rounded-3xl bg-white border border-border-subtle shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      {/* Top status bar */}
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                          {getStatusBadge(req.status)}
                          <span className="text-[11px] font-semibold text-text-tertiary">
                            {getUrgencyText(req.urgency)}
                          </span>
                        </div>
                        <span className="text-[11px] text-text-tertiary font-mono">
                          {new Date(req.createdAt).toLocaleDateString(
                            lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-DZ' : 'en-US',
                            { month: 'short', day: 'numeric' },
                          )}
                        </span>
                      </div>

                      {/* Service Title */}
                      <h3 className="text-base font-bold text-primary">
                        {formatServiceName(req.service, lang)}
                      </h3>

                      {/* Commune & Wilaya */}
                      <div className="flex items-center gap-1.5 text-xs text-text-secondary mt-1.5">
                        <MapPin className="w-3.5 h-3.5 text-secondary shrink-0" />
                        <span>
                          {formatCommuneName(req.commune, lang)}
                          {req.addressNotes ? ` • ${req.addressNotes}` : ''}
                        </span>
                      </div>

                      {/* Quotes Summary Pill */}
                      <div className="mt-4 p-3 rounded-2xl bg-surface-warm border border-border-subtle flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Coins className="w-4 h-4 text-secondary shrink-0" />
                          <span className="text-xs font-bold text-primary">
                            {quotesCount > 0
                              ? `${quotesCount} ${
                                  lang === 'ar'
                                    ? 'عروض أسعار'
                                    : lang === 'fr'
                                    ? 'devis reçus'
                                    : 'quotes received'
                                }`
                              : t.waitingForQuotes}
                          </span>
                        </div>
                        {acceptedQuote && (
                          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                            {t.chosenQuote}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Action link */}
                    <div className="mt-5 pt-3 border-t border-border-subtle flex items-center justify-between">
                      <Link
                        href={`/${lang}/request/track/${req.id}`}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:text-secondary transition-colors"
                      >
                        <span>{t.viewQuotesAndTrack}</span>
                        <Arrow className="w-3.5 h-3.5" />
                      </Link>

                      <span className="text-[10px] text-text-tertiary font-mono">
                        #{req.id.slice(0, 8)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// --- PUBLIC MARKETING LANDING PAGE (Rendered ONLY when NOT logged in) ---
function PublicLandingPage({ lang }: { lang: Language }) {
  const t = translations[lang] || translations.fr;
  const router = useRouter();

  const [communes, setCommunes] = useState<any[]>([]);
  const [selectedCommune, setSelectedCommune] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'hvac' | 'plumbing' | 'electrical' | 'appliance'>('hvac');

  useEffect(() => {
    fetchWilayas(true).then((wList) => {
      const activeCode = (Array.isArray(wList) && wList.length > 0) ? wList[0].code : 7;
      fetchCommunes(activeCode).then((data) => {
        if (Array.isArray(data)) {
          setCommunes(data);
          if (data.length > 0) {
            setSelectedCommune(data[0].id);
          }
        }
      });
    }).catch(() => {
      fetchCommunes(7).then((data) => {
        if (Array.isArray(data)) {
          setCommunes(data);
          if (data.length > 0) {
            setSelectedCommune(data[0].id);
          }
        }
      });
    });
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const query = searchQuery.toLowerCase();
    let targetSlug = 'reparation-climatiseur';
    if (query.includes('ماء') || query.includes('سباك') || query.includes('plomb') || query.includes('fuite')) {
      targetSlug = 'reparation-fuite-eau';
    } else if (query.includes('كهرب') || query.includes('تريسيتي') || query.includes('electr')) {
      targetSlug = 'panne-electrique-urgence';
    } else if (query.includes('غسال') || query.includes('ثلاج') || query.includes('machine') || query.includes('frigo')) {
      targetSlug = 'depannage-machine-a-laver';
    }
    const communeQuery = selectedCommune ? `?communeId=${selectedCommune}` : '';
    router.push(`/${lang}/request/${targetSlug}${communeQuery}`);
  };

  const servicesData = {
    hvac: [
      {
        slug: 'reparation-climatiseur',
        title:
          lang === 'ar'
            ? 'تصليح وشحن غاز المكيفات'
            : lang === 'fr'
            ? 'Réparation & Recharge Gaz Clim'
            : 'AC Repair & Gas Refill',
        price: '1,500 DZD',
        image: 'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=800&q=80',
      },
      {
        slug: 'installation-climatiseur',
        title:
          lang === 'ar'
            ? 'تركيب مكيف سبليت جديد'
            : lang === 'fr'
            ? 'Installation Climatiseur Split'
            : 'Split AC Installation',
        price: '4,000 DZD',
        image: 'https://images.unsplash.com/photo-1581094288338-2314dddb7ece?auto=format&fit=crop&w=800&q=80',
      },
      {
        slug: 'nettoyage-unite-interieure',
        title:
          lang === 'ar'
            ? 'غسيل وتعقيم فلاتر التكييف'
            : lang === 'fr'
            ? 'Nettoyage & Désinfection Unité'
            : 'AC Deep Cleaning & Filters',
        price: '2,000 DZD',
        image: 'https://images.unsplash.com/photo-1585338107529-13afc5f02586?auto=format&fit=crop&w=800&q=80',
      },
      {
        slug: 'maintenance-chambre-froide',
        title:
          lang === 'ar'
            ? 'صيانة غرف التبريد التجاري'
            : lang === 'fr'
            ? 'Maintenance Chambres Froides'
            : 'Commercial Cold Room Repair',
        price: '6,000 DZD',
        image: 'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=800&q=80',
      },
    ],
    plumbing: [
      {
        slug: 'reparation-fuite-eau',
        title:
          lang === 'ar'
            ? 'إصلاح تسربات المياه العاجلة'
            : lang === 'fr'
            ? 'Réparation Fuite d’Eau Urgente'
            : 'Emergency Water Leak Repair',
        price: '2,000 DZD',
        image: 'https://images.unsplash.com/photo-1585704032915-c3400ca199e7?auto=format&fit=crop&w=800&q=80',
      },
      {
        slug: 'debouchement-canalisation',
        title:
          lang === 'ar'
            ? 'تسليك المجاري والبالوعات'
            : lang === 'fr'
            ? 'Débouchage Canalisations'
            : 'Drain & Pipe Unclogging',
        price: '3,000 DZD',
        image: 'https://images.unsplash.com/photo-1542013936693-884638332954?auto=format&fit=crop&w=800&q=80',
      },
      {
        slug: 'installation-chauffe-bain',
        title:
          lang === 'ar'
            ? 'تركيب وصيانة سخانات الماء'
            : lang === 'fr'
            ? 'Installation Chauffe-Eau'
            : 'Water Heater Installation & Repair',
        price: '2,500 DZD',
        image: 'https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=800&q=80',
      },
      {
        slug: 'remplacement-robinetterie',
        title:
          lang === 'ar'
            ? 'تغيير خلاطات ومحابس المياه'
            : lang === 'fr'
            ? 'Changement Robinetterie'
            : 'Faucet & Valve Replacement',
        price: '1,500 DZD',
        image: 'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=800&q=80',
      },
    ],
    electrical: [
      {
        slug: 'panne-electrique-urgence',
        title:
          lang === 'ar'
            ? 'تشخيص الشورت وانقطاع الكهرباء'
            : lang === 'fr'
            ? 'Dépannage Court-Circuit'
            : 'Power Outage & Short Circuit Repair',
        price: '2,000 DZD',
        image: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=800&q=80',
      },
      {
        slug: 'installation-tableau-electrique',
        title:
          lang === 'ar'
            ? 'تركيب وتجديد طابلو الكهرباء'
            : lang === 'fr'
            ? 'Rénovation Tableau Électrique'
            : 'Electrical Panel Installation',
        price: '5,000 DZD',
        image: 'https://images.unsplash.com/photo-1498084393753-b411b2d26b34?auto=format&fit=crop&w=800&q=80',
      },
      {
        slug: 'cablage-prises-interrupteurs',
        title:
          lang === 'ar'
            ? 'تركيب المآخذ والإنارة المودرن'
            : lang === 'fr'
            ? 'Prises & Éclairage LED'
            : 'Outlets & Modern LED Lighting',
        price: '1,500 DZD',
        image: 'https://images.unsplash.com/photo-1565814636199-ae8133055c1c?auto=format&fit=crop&w=800&q=80',
      },
      {
        slug: 'installation-disjoncteur-differentiel',
        title:
          lang === 'ar'
            ? 'حماية الأجهزة من الصواعق'
            : lang === 'fr'
            ? 'Protection Surtension & Terre'
            : 'Surge Protection & Grounding',
        price: '3,000 DZD',
        image: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=800&q=80',
      },
    ],
    appliance: [
      {
        slug: 'depannage-machine-a-laver',
        title:
          lang === 'ar'
            ? 'تصليح غسالات الملابس الأوتوماتيكية'
            : lang === 'fr'
            ? 'Réparation Machine à Laver'
            : 'Automatic Washing Machine Repair',
        price: '2,500 DZD',
        image: 'https://images.unsplash.com/photo-1626806787461-102c1bfaaea1?auto=format&fit=crop&w=800&q=80',
      },
      {
        slug: 'reparation-refrigerateur',
        title:
          lang === 'ar'
            ? 'تصليح الثلاجات ومجمدات NoFrost'
            : lang === 'fr'
            ? 'Dépannage Réfrigérateur & Congélateur'
            : 'Refrigerator & Freezer Repair',
        price: '3,000 DZD',
        image: 'https://images.unsplash.com/photo-1584992236310-6edddc08acff?auto=format&fit=crop&w=800&q=80',
      },
      {
        slug: 'reparation-four-micro-ondes',
        title:
          lang === 'ar'
            ? 'صيانة الأفران الكهربائية والميكروويف'
            : lang === 'fr'
            ? 'Réparation Four & Micro-ondes'
            : 'Oven & Microwave Repair',
        price: '2,000 DZD',
        image: 'https://images.unsplash.com/photo-1574269909862-7e1d70bb8078?auto=format&fit=crop&w=800&q=80',
      },
      {
        slug: 'reparation-lave-vaisselle',
        title:
          lang === 'ar'
            ? 'تصليح غسالات الأواني المنزلية'
            : lang === 'fr'
            ? 'Réparation Lave-Vaisselle'
            : 'Dishwasher Repair',
        price: '3,000 DZD',
        image: 'https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=800&q=80',
      },
    ],
  };

  const Arrow = ArrowRight;

  return (
    <div className="w-full flex flex-col">
      {/* 1. HERO SECTION */}
      <section className="relative w-full overflow-hidden pt-12 pb-24 md:pb-32 bg-forest-dark text-white">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-35"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1920&q=80')",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-forest-dark/95 via-forest-dark/85 to-forest-dark/60" />

        <div className="relative max-w-[1280px] mx-auto px-4 md:px-6 flex flex-col items-start z-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md text-secondary-fixed text-xs font-semibold mb-6 border border-white/10">
            <Shield className="w-4 h-4 text-secondary-fixed" />
            <span>{t.heroBadge}</span>
          </div>

          <h1 className="text-3xl sm:text-5xl md:text-6xl font-black text-white max-w-3xl leading-tight tracking-tight">
            {t.heroTitle}
          </h1>
          <p className="mt-4 text-base sm:text-xl text-surface-subtle max-w-2xl leading-relaxed">
            {t.heroSubtitle}
          </p>

          <div className="w-full max-w-3xl mt-8">
            <form
              onSubmit={handleSearchSubmit}
              className="bg-white text-text-primary rounded-3xl md:rounded-full shadow-[0_16px_36px_-6px_rgba(7,38,46,0.35)] p-2 md:p-2.5 flex flex-col md:flex-row items-center gap-2"
            >
              <div className="flex items-center gap-3 px-4 w-full md:w-7/12 py-2">
                <Search className="w-5 h-5 text-text-tertiary shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="w-full bg-transparent text-sm md:text-base font-medium placeholder:text-text-tertiary focus:outline-none"
                />
              </div>

              <div className="hidden md:block w-px h-8 bg-border-subtle" />

              <div className="flex items-center gap-2 px-4 w-full md:w-4/12 py-2">
                <MapPin className="w-5 h-5 text-secondary shrink-0" />
                <select
                  value={selectedCommune}
                  onChange={(e) => setSelectedCommune(e.target.value)}
                  className="w-full bg-transparent text-sm md:text-base font-medium text-text-primary focus:outline-none cursor-pointer"
                >
                  <option value="">{t.selectCommune}</option>
                  {communes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {formatCommuneName(c, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className="w-full md:w-auto px-7 py-3.5 rounded-full bg-primary-container hover:bg-brand-emerald text-white font-bold text-sm md:text-base transition-all flex items-center justify-center gap-2 whitespace-nowrap shadow-md shrink-0 cursor-pointer"
              >
                <span>{t.findProBtn}</span>
                <Arrow className="w-4 h-4" />
              </button>
            </form>

            <div className="flex items-center gap-2 mt-4 px-2 text-surface-subtle text-xs font-medium">
              <PhoneOff className="w-4 h-4 text-secondary-fixed shrink-0" />
              <span>{t.clientPhoneMasked}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 md:gap-12 mt-12 pt-8 border-t border-white/15 max-w-2xl w-full">
            <div>
              <div className="flex items-center gap-1.5 text-white">
                <span className="text-2xl md:text-3xl font-black">{t.statsRating}</span>
                <Star className="w-5 h-5 text-amber-star fill-amber-star" />
              </div>
              <p className="text-xs text-surface-subtle/80 mt-1">{t.statsRatingSub}</p>
            </div>
            <div>
              <p className="text-2xl md:text-3xl font-black text-white">{t.statsPros}</p>
              <p className="text-xs text-surface-subtle/80 mt-1">{t.statsProsSub}</p>
            </div>
            <div>
              <p className="text-2xl md:text-3xl font-black text-secondary-fixed">{t.statsJobs}</p>
              <p className="text-xs text-surface-subtle/80 mt-1">{t.statsJobsSub}</p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. POPULAR SERVICE CATEGORIES */}
      <section className="w-full max-w-[1280px] mx-auto px-4 md:px-6 pt-16 pb-12">
        <div className="flex flex-col items-center text-center mb-10">
          <h2 className="text-2xl sm:text-4xl font-extrabold text-primary">
            {t.categoriesTitle}{' '}
            <span className="text-secondary underline decoration-secondary-container decoration-4 underline-offset-8">
              {lang === 'ar' ? 'ولاية بسكرة' : 'Biskra'}
            </span>
          </h2>
          <p className="mt-3 text-text-secondary text-sm md:text-base max-w-xl">
            {t.categoriesSubtitle}
          </p>
        </div>

        <div className="flex items-center justify-center border-b border-border-subtle pb-px">
          <div className="flex items-center gap-4 sm:gap-8 overflow-x-auto no-scrollbar py-2 px-1">
            <button
              type="button"
              onClick={() => setActiveTab('hvac')}
              className={`flex items-center gap-2 pb-3 whitespace-nowrap text-sm sm:text-base font-bold transition-all border-b-2 ${
                activeTab === 'hvac'
                  ? 'text-secondary border-secondary'
                  : 'text-text-secondary border-transparent hover:text-primary'
              }`}
            >
              <Flame className="w-5 h-5" />
              <span>{t.catHvac}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('plumbing')}
              className={`flex items-center gap-2 pb-3 whitespace-nowrap text-sm sm:text-base font-bold transition-all border-b-2 ${
                activeTab === 'plumbing'
                  ? 'text-secondary border-secondary'
                  : 'text-text-secondary border-transparent hover:text-primary'
              }`}
            >
              <Droplets className="w-5 h-5" />
              <span>{t.catPlumbing}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('electrical')}
              className={`flex items-center gap-2 pb-3 whitespace-nowrap text-sm sm:text-base font-bold transition-all border-b-2 ${
                activeTab === 'electrical'
                  ? 'text-secondary border-secondary'
                  : 'text-text-secondary border-transparent hover:text-primary'
              }`}
            >
              <Zap className="w-5 h-5" />
              <span>{t.catElectrical}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('appliance')}
              className={`flex items-center gap-2 pb-3 whitespace-nowrap text-sm sm:text-base font-bold transition-all border-b-2 ${
                activeTab === 'appliance'
                  ? 'text-secondary border-secondary'
                  : 'text-text-secondary border-transparent hover:text-primary'
              }`}
            >
              <Tv className="w-5 h-5" />
              <span>{t.catAppliance}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-8">
          {servicesData[activeTab].map((s) => (
            <Link
              key={s.slug}
              href={`/${lang}/request/${s.slug}${selectedCommune ? `?communeId=${selectedCommune}` : ''}`}
              className="group relative rounded-2xl overflow-hidden aspect-[4/3] bg-surface-container shadow-sm hover:shadow-xl transition-all"
            >
              <div
                className="absolute inset-0 bg-cover bg-center transition-transform duration-500 group-hover:scale-105"
                style={{ backgroundImage: `url(${s.image})` }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-forest-dark/95 via-forest-dark/40 to-transparent" />
              <div className="absolute bottom-0 left-0 right-0 p-5 flex flex-col justify-end text-white">
                <span className="text-xs uppercase tracking-wider text-secondary-fixed mb-1 font-bold">
                  {t.startingFrom} {s.price}
                </span>
                <h3 className="text-base sm:text-lg font-bold group-hover:text-secondary-fixed transition-colors">
                  {s.title}
                </h3>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. PEACE OF MIND BENTO */}
      <section className="w-full bg-surface-warm py-20 my-8 border-y border-border-subtle">
        <div className="max-w-[1280px] mx-auto px-4 md:px-6">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <span className="text-xs font-bold uppercase tracking-widest text-secondary">
              {t.peaceOfMind}
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-primary mt-2">
              {t.whyEqdiliTitle}
            </h2>
            <p className="text-text-secondary text-sm md:text-base mt-3">
              {t.whyEqdiliSub}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 flex flex-col gap-5">
              <div className="p-6 rounded-2xl bg-white shadow-sm border border-border-subtle hover:shadow-md transition-all">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-surface-tint-teal text-secondary flex items-center justify-center shrink-0">
                    <Clock className="w-6 h-6 text-secondary" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-primary">{t.val1Title}</h3>
                    <p className="text-text-secondary text-sm mt-1.5 leading-relaxed">
                      {t.val1Desc}
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-6 rounded-2xl bg-white shadow-sm border border-border-subtle hover:shadow-md transition-all">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-surface-tint-teal text-secondary flex items-center justify-center shrink-0">
                    <Shield className="w-6 h-6 text-secondary" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-primary">{t.val2Title}</h3>
                    <p className="text-text-secondary text-sm mt-1.5 leading-relaxed">
                      {t.val2Desc}
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-6 rounded-2xl bg-white shadow-sm border border-border-subtle hover:shadow-md transition-all">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-amber-bg text-amber-star flex items-center justify-center shrink-0">
                    <Sparkles className="w-6 h-6 text-amber-star" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-primary">{t.val3Title}</h3>
                    <p className="text-text-secondary text-sm mt-1.5 leading-relaxed">
                      {t.val3Desc}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 flex justify-center">
              <div className="relative w-full max-w-[340px] rounded-[40px] p-3.5 bg-forest-dark shadow-[0_24px_60px_-12px_rgba(7,38,46,0.3)]">
                <div className="w-full bg-white rounded-[32px] overflow-hidden pt-4 pb-6 px-5 flex flex-col text-text-primary">
                  <div className="flex items-center justify-between text-text-tertiary mb-5">
                    <span className="text-xs font-bold text-text-secondary">9:41</span>
                    <div className="w-16 h-3 rounded-full bg-surface-subtle" />
                    <span className="text-xs font-semibold text-secondary">
                      {t.wilayaBiskraCode}
                    </span>
                  </div>

                  <div className="flex flex-col gap-3">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-secondary text-white flex items-center justify-center text-xs font-bold">
                        1
                      </span>
                      <span className="text-xs text-text-secondary font-semibold">
                        {t.stepCount} 1 {t.of} 3
                      </span>
                    </div>

                    <h4 className="text-base font-extrabold text-primary leading-tight">
                      {lang === 'ar'
                        ? 'واش هو المشكل في المكيف؟'
                        : lang === 'fr'
                        ? 'Quelle est la panne du climatiseur ?'
                        : 'What is the issue with your AC?'}
                    </h4>

                    <div className="p-3 rounded-xl bg-surface-tint-teal border border-secondary-container flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-secondary">
                          {lang === 'ar'
                            ? 'المكيف ما يبردش / نقص غاز'
                            : lang === 'fr'
                            ? 'Ne refroidit pas / manque gaz'
                            : 'Not cooling / low gas'}
                        </p>
                        <p className="text-[10px] text-text-secondary">
                          {lang === 'ar'
                            ? 'شائع جداً في الصيف'
                            : lang === 'fr'
                            ? 'Très fréquent en été'
                            : 'Very common in summer'}
                        </p>
                      </div>
                      <CheckCircle className="w-4 h-4 text-secondary" />
                    </div>

                    <div className="p-3 rounded-xl bg-surface-subtle border border-border-subtle flex items-center justify-between">
                      <p className="text-xs font-semibold text-text-primary">
                        {lang === 'ar'
                          ? 'يسيل الماء داخل الغرفة'
                          : lang === 'fr'
                          ? 'Fuite d’eau à l’intérieur'
                          : 'Water leaking inside room'}
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-surface-subtle border border-border-subtle flex items-center justify-between">
                      <p className="text-xs font-semibold text-text-primary">
                        {lang === 'ar'
                          ? 'صوت عالي أو ما يديماريش'
                          : lang === 'fr'
                          ? 'Bruit anormal / ne démarre pas'
                          : 'Abnormal noise / will not start'}
                      </p>
                    </div>

                    <Link
                      href={`/${lang}/request/reparation-climatiseur`}
                      className="w-full mt-3 py-2.5 rounded-full bg-secondary hover:bg-brand-emerald text-white text-xs font-bold text-center transition-all shadow-sm"
                    >
                      {lang === 'ar' ? 'جرّب الطلب الآن' : lang === 'fr' ? 'Faire une demande' : 'Try Request Now'}
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. GEOGRAPHIC COMMUNE PILLS */}
      <section className="w-full max-w-[1280px] mx-auto px-4 md:px-6 py-16">
        <div className="text-center max-w-xl mx-auto mb-8">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-primary">
            {lang === 'ar'
              ? 'حرفيون في كافة بلديات بسكرة'
              : lang === 'fr'
              ? 'Des pros dans toutes les communes de Biskra'
              : 'Certified Artisans in All Biskra Communes'}
          </h2>
          <p className="text-text-secondary text-sm mt-2">
            {lang === 'ar'
              ? 'اختر بلديتك واطلب حرفي معتمد قريب من دارك فوراً'
              : lang === 'fr'
              ? 'Trouvez un artisan certifié à proximité de votre domicile'
              : 'Select your commune and request a certified nearby artisan immediately'}
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-2 max-w-4xl mx-auto">
          {communes.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setSelectedCommune(c.id);
                router.push(`/${lang}/request/reparation-climatiseur?communeId=${c.id}`);
              }}
              className="px-4 py-2 rounded-full bg-surface-subtle hover:bg-primary-container hover:text-white border border-border-subtle text-xs font-bold text-text-primary transition-all cursor-pointer"
            >
              {formatCommuneName(c, lang)}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

// --- MAIN ROUTE COMPONENT ---
function MainHomeContent() {
  const params = useParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);

  const [currentUser, setCurrentUser] = useState<any>(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    const syncUser = () => {
      const saved = localStorage.getItem('eqdili_user');
      if (saved) {
        try {
          const u = JSON.parse(saved);
          setCurrentUser(u);
          if (u.role === 'PRO') {
            router.replace(`/${lang}/pro`);
            return;
          } else if (u.role === 'ADMIN') {
            router.replace(`/${lang}/admin`);
            return;
          }
        } catch (e) {
          setCurrentUser(null);
        }
      } else {
        setCurrentUser(null);
      }
      setAuthChecked(true);
    };

    syncUser();
    window.addEventListener('auth-change', syncUser);
    window.addEventListener('storage', syncUser);

    return () => {
      window.removeEventListener('auth-change', syncUser);
      window.removeEventListener('storage', syncUser);
    };
  }, [lang, router]);

  // While checking auth state
  if (!authChecked) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // If user is PRO or ADMIN, show loading while redirect happens
  if (currentUser?.role === 'PRO' || currentUser?.role === 'ADMIN') {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // If user is logged in as CUSTOMER -> Render Customer Dashboard
  if (currentUser && currentUser.role === 'CUSTOMER') {
    return <CustomerDashboard lang={lang} currentUser={currentUser} />;
  }

  // If NOT logged in -> Render Public Marketing Landing Page
  return <PublicLandingPage lang={lang} />;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <MainHomeContent />
    </Suspense>
  );
}
