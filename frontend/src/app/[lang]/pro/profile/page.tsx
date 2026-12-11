'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { translations, Language, resolveLanguage, formatServiceName, formatCommuneName, formatWilayaName } from '@/lib/translations';
import { fetchProProfile, updateProProfile, fetchServices, fetchCommunes, fetchWilayas } from '@/lib/api';
import {
  Wrench,
  Sliders,
  MapPin,
  CheckCircle,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Building,
} from 'lucide-react';

function ProProfileContent() {
  const params = useParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Profile Form State
  const [businessName, setBusinessName] = useState('');
  const [bio, setBio] = useState('');
  const [coverageRadiusKm, setCoverageRadiusKm] = useState(15);
  const [allWilayas, setAllWilayas] = useState<any[]>([]);
  const [selectedWilayaCode, setSelectedWilayaCode] = useState<number | ''>('');
  const [selectedCommuneId, setSelectedCommuneId] = useState<number | ''>('');
  const [allCommunes, setAllCommunes] = useState<any[]>([]);
  const [allServices, setAllServices] = useState<any[]>([]);
  const [selectedServiceSlugs, setSelectedServiceSlugs] = useState<string[]>([]);
  const [selectedCommuneIds, setSelectedCommuneIds] = useState<number[]>([]);

  // 1. Initial Load: Profile, Services, Wilayas (58 wilayas)
  useEffect(() => {
    const token = localStorage.getItem('eqdili_token');
    if (!token) {
      setErrorMsg(lang === 'ar' ? 'يرجى تسجيل الدخول أولاً' : lang === 'fr' ? 'Connexion requise' : 'Login required');
      setLoading(false);
      return;
    }

    Promise.all([
      fetchProProfile(token).catch((err) => {
        console.error(err);
        return null;
      }),
      fetchServices().catch(() => []),
      fetchWilayas(false).catch(() => []),
    ])
      .then(async ([profile, services, wilayas]) => {
        if (services) setAllServices(services);
        if (wilayas) setAllWilayas(wilayas);

        let initialWilayaCode: number | '' = '';
        let initialCommuneId: number | '' = '';

        if (profile) {
          setBusinessName(profile.businessName || '');
          setBio(profile.bio || '');
          setCoverageRadiusKm(profile.coverageRadiusKm || 15);
          if (profile.wilayaCode) {
            initialWilayaCode = profile.wilayaCode;
          }
          if (profile.communeId) {
            initialCommuneId = profile.communeId;
          }
          if (profile.services) {
            setSelectedServiceSlugs(profile.services.map((s: any) => s.service?.slug || s.slug).filter(Boolean));
          }
          if (profile.communeCoverage) {
            setSelectedCommuneIds(profile.communeCoverage.map((c: any) => c.communeId));
          }
        }

        // If no wilaya yet from profile, default to active wilaya or first wilaya in list
        if (!initialWilayaCode && wilayas && wilayas.length > 0) {
          const activeW = wilayas.find((w: any) => w.isActive) || wilayas[0];
          initialWilayaCode = activeW ? activeW.code : wilayas[0].code;
        }

        setSelectedWilayaCode(initialWilayaCode);

        // Fetch communes for the chosen wilaya
        if (initialWilayaCode) {
          const communes = await fetchCommunes(Number(initialWilayaCode)).catch(() => []);
          setAllCommunes(communes);
          if (initialCommuneId) {
            setSelectedCommuneId(initialCommuneId);
          } else if (communes.length > 0) {
            setSelectedCommuneId(communes[0].id);
          }
        }
      })
      .catch((err) => {
        setErrorMsg(err.message || (lang === 'ar' ? 'خطأ في التحميل' : lang === 'fr' ? 'Erreur de chargement' : 'Loading error'));
      })
      .finally(() => setLoading(false));
  }, [lang]);

  // 2. Fetch Communes whenever selectedWilayaCode changes
  const handleWilayaChange = async (newWilayaCode: number) => {
    setSelectedWilayaCode(newWilayaCode);
    setSelectedCommuneIds([]); // Reset explicit additional communes on wilaya change
    try {
      const communes = await fetchCommunes(newWilayaCode);
      setAllCommunes(communes);
      if (communes.length > 0) {
        setSelectedCommuneId(communes[0].id);
      } else {
        setSelectedCommuneId('');
      }
    } catch (err) {
      console.error('Failed to load communes for wilaya', newWilayaCode, err);
      setAllCommunes([]);
      setSelectedCommuneId('');
    }
  };

  const toggleService = (slug: string) => {
    setSelectedServiceSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  };

  const toggleCommuneCoverage = (id: number) => {
    setSelectedCommuneIds((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    setErrorMsg(null);

    const token = localStorage.getItem('eqdili_token');
    if (!token) return;

    if (!selectedWilayaCode) {
      setErrorMsg(lang === 'ar' ? 'يرجى اختيار الولاية' : lang === 'fr' ? 'Veuillez sélectionner votre wilaya' : 'Please select your wilaya');
      return;
    }

    if (!selectedCommuneId) {
      setErrorMsg(lang === 'ar' ? 'يرجى اختيار البلدية' : lang === 'fr' ? 'Veuillez sélectionner votre commune' : 'Please select your commune');
      return;
    }

    if (selectedServiceSlugs.length === 0) {
      setErrorMsg(lang === 'ar' ? 'يرجى اختيار خدمة واحدة على الأقل' : lang === 'fr' ? 'Veuillez sélectionner au moins un service' : 'Please select at least one service');
      return;
    }

    setSubmitting(true);
    try {
      const baseCommune = allCommunes.find((c) => c.id === selectedCommuneId);

      const payload = {
        businessName: businessName.trim(),
        bio: bio.trim() || undefined,
        wilayaCode: Number(selectedWilayaCode),
        communeId: Number(selectedCommuneId),
        latitude: baseCommune?.latitude || 36.7538,
        longitude: baseCommune?.longitude || 3.0588,
        coverageRadiusKm: Number(coverageRadiusKm),
        serviceSlugs: selectedServiceSlugs,
        coverageCommuneIds: selectedCommuneIds,
      };

      const updated = await updateProProfile(payload, token);
      
      // Update local storage session user if needed
      const savedUserStr = localStorage.getItem('eqdili_user');
      if (savedUserStr) {
        try {
          const savedUser = JSON.parse(savedUserStr);
          savedUser.role = 'PRO';
          savedUser.proProfile = updated;
          localStorage.setItem('eqdili_user', JSON.stringify(savedUser));
        } catch (e) {
          // ignore
        }
      }

      setSuccessMsg(lang === 'ar' ? 'تم تحديث الملف الشخصي وإعدادات النطاق بنجاح!' : lang === 'fr' ? 'Profil et rayon de couverture mis à jour avec succès !' : 'Profile and coverage settings updated successfully!');
    } catch (err: any) {
      setErrorMsg(err.message || (lang === 'ar' ? 'خطأ في التحديث' : lang === 'fr' ? 'Erreur lors de la mise à jour' : 'Error updating profile'));
    } finally {
      setSubmitting(false);
    }
  };

  const Arrow = ChevronLeft;

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-24 text-center">
        <div className="animate-spin w-8 h-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-3" />
        <p className="text-text-secondary text-xs">{lang === 'ar' ? 'جاري تحميل ملف الحرفي...' : lang === 'fr' ? 'Chargement du profil artisan...' : 'Loading artisan profile...'}</p>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-10">
      {/* Top Header */}
      <div className="flex items-center justify-between mb-6">
        <Link
          href={`/${lang}/pro`}
          className="inline-flex items-center gap-1 text-xs font-bold text-text-secondary hover:text-primary transition-colors"
        >
          <Arrow className="w-4 h-4" />
          <span>{lang === 'ar' ? 'العودة للوحة الحرفي' : lang === 'fr' ? 'Retour à l’espace Pro' : 'Back to Pro Portal'}</span>
        </Link>
      </div>

      <div className="p-6 md:p-8 rounded-3xl bg-white border border-border-subtle shadow-sm">
        <div className="flex items-center gap-3 pb-6 border-b border-border-subtle mb-6">
          <div className="w-12 h-12 rounded-2xl bg-surface-tint-teal text-secondary flex items-center justify-center">
            <Sliders className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-primary">
              {lang === 'ar' ? 'إعدادات نطاق التغطية والخدمات' : lang === 'fr' ? 'Paramètres d’Intervention & Services' : 'Intervention Radius & Services'}
            </h1>
            <p className="text-xs text-text-secondary mt-0.5">
              {lang === 'ar'
                ? 'تحكم في الخدمات التي تقدمها والبلديات التي ترغب في تلقي طلبات التدخل منها في أي ولاية تختارها.'
                : lang === 'fr'
                ? 'Configurez vos spécialités techniques et votre rayon d’intervention dans la wilaya de votre choix.'
                : 'Configure your service specialities and coverage radius in your selected province.'}
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="mb-6 p-4 rounded-2xl bg-red-50 text-red-700 text-xs border border-red-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mb-6 p-4 rounded-2xl bg-green-50 text-green-700 text-xs border border-green-200 flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-green-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          {/* Business Name */}
          <div>
            <label className="block text-xs font-bold text-text-secondary uppercase mb-1">
              {lang === 'ar' ? 'اسم الحرفي أو المؤسسة المصغرة' : lang === 'fr' ? 'Nom commercial ou d’artisan' : 'Business or Artisan Name'}
            </label>
            <input
              type="text"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Ex: Électro Froid"
              className="w-full px-4 py-2.5 rounded-xl border border-border-strong text-sm focus:outline-none focus:border-secondary"
            />
          </div>

          {/* Bio */}
          <div>
            <label className="block text-xs font-bold text-text-secondary uppercase mb-1">
              {lang === 'ar' ? 'نبذة عن الخبرة والتخصص (Bio)' : lang === 'fr' ? 'Expérience et garanties (Bio)' : 'Experience and Guarantees (Bio)'}
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Ex: Plus de 10 ans d’expérience en installation split et maintenance froid commercial."
              className="w-full px-4 py-2.5 rounded-xl border border-border-strong text-sm focus:outline-none focus:border-secondary resize-none"
            />
          </div>

          {/* Wilaya & Base Commune Selector (58 Wilayas) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-1 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-secondary" />
                <span>{lang === 'ar' ? 'الولاية الأساسية (58 ولاية)' : lang === 'fr' ? 'Wilaya de base (58 wilayas)' : 'Base Province (58 Wilayas)'}</span>
              </label>
              <select
                value={selectedWilayaCode}
                onChange={(e) => handleWilayaChange(Number(e.target.value))}
                className="w-full px-4 py-2.5 rounded-xl border border-border-strong text-sm focus:outline-none focus:border-secondary bg-white"
              >
                {allWilayas.map((w) => (
                  <option key={w.code} value={w.code}>
                    {w.code} - {formatWilayaName(w, lang)} {w.isActive ? '⭐' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-text-secondary uppercase mb-1 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-secondary" />
                <span>{lang === 'ar' ? 'بلدية الإقامة / نقطة الانطلاق' : lang === 'fr' ? 'Commune de base' : 'Base Municipality'}</span>
              </label>
              <select
                value={selectedCommuneId}
                onChange={(e) => setSelectedCommuneId(Number(e.target.value))}
                className="w-full px-4 py-2.5 rounded-xl border border-border-strong text-sm focus:outline-none focus:border-secondary bg-white"
              >
                {allCommunes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {formatCommuneName(c, lang)} ({c.postalCode})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Coverage Radius Slider */}
          <div className="p-5 rounded-2xl bg-surface-warm border border-border-subtle">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-text-secondary uppercase flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-secondary" />
                <span>{lang === 'ar' ? 'نطاق التغطية الجغرافي (PostGIS)' : lang === 'fr' ? 'Rayon de déplacement (km)' : 'Coverage Radius (km)'}</span>
              </label>
              <span className="font-mono font-bold text-secondary text-sm bg-surface-tint-teal px-3 py-1 rounded-full">
                {coverageRadiusKm} km
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={50}
              step={5}
              value={coverageRadiusKm}
              onChange={(e) => setCoverageRadiusKm(Number(e.target.value))}
              className="w-full accent-secondary cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-text-tertiary font-mono mt-1">
              <span>5 km</span>
              <span>25 km</span>
              <span>50 km</span>
            </div>
          </div>

          {/* Services Offered Selection */}
          <div>
            <label className="block text-xs font-bold text-text-secondary uppercase mb-2">
              {lang === 'ar' ? 'الخدمات التي تقدمها' : lang === 'fr' ? 'Prestations proposées' : 'Services Offered'}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {allServices.map((svc) => {
                const isChecked = selectedServiceSlugs.includes(svc.slug);
                return (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => toggleService(svc.slug)}
                    className={`p-3.5 rounded-2xl border text-xs font-semibold text-left rtl:text-right flex items-center justify-between transition-all cursor-pointer ${
                      isChecked
                        ? 'border-secondary bg-surface-tint-teal text-secondary'
                        : 'border-border-subtle text-text-secondary hover:border-border-strong'
                    }`}
                  >
                    <span>{formatServiceName(svc, lang)}</span>
                    {isChecked && <CheckCircle className="w-4 h-4 text-secondary shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Explicit Commune Coverage List */}
          <div>
            <label className="block text-xs font-bold text-text-secondary uppercase mb-1">
              {lang === 'ar' ? 'بلديات التغطية الإضافية في نفس الولاية (اختياري)' : lang === 'fr' ? 'Communes couvertes explicitement (optionnel)' : 'Explicitly Covered Municipalities (optional)'}
            </label>
            <p className="text-[11px] text-text-tertiary mb-3">
              {lang === 'ar'
                ? 'المطابقة المكانية PostGIS تطابق طلبات الزبائن إما بالنطاق الدائري (كم) أو بالبلديات المحددة هنا.'
                : lang === 'fr'
                ? 'Le moteur spatial PostGIS matche vos leads soit par rayon (km), soit par sélection explicite des communes.'
                : 'The PostGIS spatial engine matches your leads either by radius (km) or explicit commune selection.'}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto p-2 border border-border-subtle rounded-2xl">
              {allCommunes.map((c) => {
                const isSelected = selectedCommuneIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleCommuneCoverage(c.id)}
                    className={`p-2 rounded-xl text-[11px] font-medium text-left rtl:text-right border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-secondary bg-surface-tint-teal text-secondary font-bold'
                        : 'border-border-subtle text-text-secondary hover:bg-surface-subtle'
                    }`}
                  >
                    {formatCommuneName(c, lang)}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 rounded-full bg-secondary hover:bg-brand-emerald text-white text-xs font-bold transition-all shadow-md disabled:opacity-50 mt-4 cursor-pointer"
          >
            {submitting ? (lang === 'ar' ? 'جاري الحفظ...' : lang === 'fr' ? 'Enregistrement...' : 'Saving...') : lang === 'ar' ? 'حفظ التعديلات' : lang === 'fr' ? 'Enregistrer les modifications' : 'Save Changes'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function ProProfilePage() {
  return (
    <Suspense fallback={<div className="py-24 text-center">Loading...</div>}>
      <ProProfileContent />
    </Suspense>
  );
}
