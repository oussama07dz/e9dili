'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  translations,
  Language,
  resolveLanguage,
  formatServiceName,
  formatCommuneName,
  formatWilayaName,
} from '@/lib/translations';
import {
  fetchProProfile,
  updateProProfile,
  fetchServices,
  fetchCommunes,
  fetchWilayas,
  setAuthSession,
} from '@/lib/api';
import {
  AuthUser,
  CommuneSummary,
  ProProfileSummary,
  ServiceSummary,
  WilayaSummary,
  getErrorMessage,
} from '@/lib/types';
import ProShell from '@/components/ProShell';

function ProProfileContent() {
  const params = useParams();
  const router = useRouter();
  const rawLang = params?.lang as string;
  const lang: Language = resolveLanguage(rawLang);
  const t = translations[lang] || translations.ar;

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Profile Form State
  const [businessName, setBusinessName] = useState('');
  const [bio, setBio] = useState('');
  const [coverageRadiusKm, setCoverageRadiusKm] = useState(15);
  const [allWilayas, setAllWilayas] = useState<WilayaSummary[]>([]);
  const [selectedWilayaCode, setSelectedWilayaCode] = useState<number | ''>('');
  const [wilayaSearch, setWilayaSearch] = useState('');
  const [wilayaDropdownOpen, setWilayaDropdownOpen] = useState(false);

  const [selectedCommuneId, setSelectedCommuneId] = useState<number | ''>('');
  const [allCommunes, setAllCommunes] = useState<CommuneSummary[]>([]);
  const [allServices, setAllServices] = useState<ServiceSummary[]>([]);
  const [selectedServiceSlugs, setSelectedServiceSlugs] = useState<string[]>([]);
  const [selectedCommuneIds, setSelectedCommuneIds] = useState<number[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('eqdili_token');
    if (!token) {
      queueMicrotask(() => {
        setErrorMsg(lang === 'ar' ? 'يرجى تسجيل الدخول أولاً' : 'Connexion requise');
        setLoading(false);
      });
      return;
    }

    Promise.all([
      fetchProProfile(token).catch(() => null),
      fetchServices().catch(() => []),
      fetchWilayas(true).catch(() => []),
    ])
      .then(async ([profile, services, wilayas]: [ProProfileSummary | null, ServiceSummary[], WilayaSummary[]]) => {
        if (Array.isArray(services)) setAllServices(services);
        if (Array.isArray(wilayas)) setAllWilayas(wilayas);

        let initialWilayaCode: number | '' = '';
        let initialCommuneId: number | '' = '';

        if (profile) {
          setBusinessName(profile.businessName || '');
          setBio(profile.bio || '');
          setCoverageRadiusKm(profile.coverageRadiusKm || 15);
          const profileLocationIsActive = Array.isArray(wilayas) && wilayas.some(
            (wilaya) => Number(wilaya.code) === Number(profile.wilayaCode),
          );
          if (profileLocationIsActive && profile.wilayaCode !== undefined) {
            initialWilayaCode = profile.wilayaCode;
            if (profile.communeId) initialCommuneId = profile.communeId;
          }
          if (Array.isArray(profile.services)) {
            setSelectedServiceSlugs(
              profile.services
                .map((s) => s.service?.slug || s.slug)
                .filter((slug): slug is string => Boolean(slug))
            );
          }
          const rawCoverage = profile.coverageCommunes || profile.communeCoverage;
          if (Array.isArray(rawCoverage)) {
            setSelectedCommuneIds(rawCoverage.map((c) => c.communeId));
          }
        }

        if (!initialWilayaCode && Array.isArray(wilayas) && wilayas.length > 0) {
          const activeW = wilayas.find((w) => w.isActive !== false) || wilayas[0];
          initialWilayaCode = activeW ? activeW.code : wilayas[0].code;
        }

        setSelectedWilayaCode(initialWilayaCode);
        const foundW = wilayas?.find((w) => Number(w.code) === Number(initialWilayaCode));
        if (foundW) setWilayaSearch(formatWilayaName(foundW, lang));

        if (initialWilayaCode) {
          const response = (await fetchCommunes(Number(initialWilayaCode)).catch(() => [])) as CommuneSummary[];
          const communes = Array.isArray(response)
            ? response.filter((commune) => commune.isActive !== false)
            : [];
          setAllCommunes(communes);
          if (
            initialCommuneId &&
            communes.some((commune) => Number(commune.id) === Number(initialCommuneId))
          ) {
            setSelectedCommuneId(initialCommuneId);
          } else if (communes.length > 0) {
            const matchedW = wilayas?.find((w) => Number(w.code) === Number(initialWilayaCode));
            const capitalCommune = matchedW
              ? communes.find(
                  (c) =>
                    c.slug === matchedW.slug ||
                    c.nameFr?.toLowerCase() === matchedW.nameFr?.toLowerCase(),
                )
              : null;
            setSelectedCommuneId((capitalCommune || communes[0]).id);
          }
        }
      })
      .finally(() => setLoading(false));
  }, [lang]);

  const handleWilayaChange = async (newWilayaCode: number, label: string) => {
    setSelectedWilayaCode(newWilayaCode);
    setWilayaSearch(label);
    setWilayaDropdownOpen(false);
    setSelectedCommuneIds([]);
    setHasUnsaved(true);
    try {
      const response = (await fetchCommunes(newWilayaCode)) as CommuneSummary[];
      const communes = Array.isArray(response)
        ? response.filter((commune) => commune.isActive !== false)
        : [];
      setAllCommunes(communes);
      if (communes.length > 0) {
        setSelectedCommuneId(communes[0].id);
      } else {
        setSelectedCommuneId('');
      }
    } catch {
      setAllCommunes([]);
      setSelectedCommuneId('');
    }
  };

  const toggleService = (slug: string) => {
    setHasUnsaved(true);
    setSelectedServiceSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  };

  const addCommuneCoverage = (id: number) => {
    if (!id) return;
    setHasUnsaved(true);
    setSelectedCommuneIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const removeCommuneCoverage = (id: number) => {
    setHasUnsaved(true);
    setSelectedCommuneIds((prev) => prev.filter((c) => c !== id));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSuccessMsg(null);
    setErrorMsg(null);

    const token = localStorage.getItem('eqdili_token');
    if (!token) return;

    if (!selectedWilayaCode) {
      setErrorMsg(lang === 'ar' ? 'يرجى اختيار الولاية' : 'Veuillez sélectionner votre wilaya');
      return;
    }
    if (!selectedCommuneId) {
      setErrorMsg(lang === 'ar' ? 'يرجى اختيار البلدية' : 'Veuillez sélectionner votre commune');
      return;
    }
    if (selectedServiceSlugs.length === 0) {
      setErrorMsg(lang === 'ar' ? 'يرجى اختيار خدمة واحدة على الأقل' : 'Sélectionnez au moins un service');
      return;
    }

    setSubmitting(true);
    try {
      const baseCommune = allCommunes.find((c) => Number(c.id) === Number(selectedCommuneId));
      const payload = {
        businessName: businessName.trim() || 'Artisan Eqdili',
        bio: bio.trim() || undefined,
        wilayaCode: Number(selectedWilayaCode),
        communeId: Number(selectedCommuneId),
        latitude: baseCommune?.latitude,
        longitude: baseCommune?.longitude,
        coverageRadiusKm: Number(coverageRadiusKm),
        serviceSlugs: selectedServiceSlugs,
        coverageCommuneIds: selectedCommuneIds,
      };

      const updated = await updateProProfile(payload, token);
      const savedUserStr = localStorage.getItem('eqdili_user');
      if (savedUserStr) {
        try {
          const savedUser = JSON.parse(savedUserStr) as AuthUser;
          if (savedUser.role !== 'ADMIN') {
            savedUser.role = 'PRO';
          }
          savedUser.proProfile = updated;
          setAuthSession(updated?.accessToken || token, savedUser);
        } catch {
          // ignore
        }
      }

      setHasUnsaved(false);
      setSuccessMsg(
        lang === 'ar'
          ? 'تم حفظ التغييرات بنجاح'
          : lang === 'fr'
          ? 'Modifications enregistrées avec succès'
          : 'Changes saved successfully'
      );
    } catch (err: unknown) {
      setErrorMsg(getErrorMessage(err, 'Error updating profile'));
    } finally {
      setSubmitting(false);
    }
  };

  const selectedWilayaObj = allWilayas.find((w) => Number(w.code) === Number(selectedWilayaCode));
  const selectedWilayaName = selectedWilayaObj
    ? formatWilayaName(selectedWilayaObj, lang)
    : lang === 'ar'
    ? 'اختر الولاية'
    : lang === 'fr'
    ? 'Choisir une wilaya'
    : 'Choose a wilaya';
  const baseCommuneObj = allCommunes.find((c) => Number(c.id) === Number(selectedCommuneId));
  const filteredWilayas = allWilayas.filter((w) =>
    formatWilayaName(w, lang).toLowerCase().includes(wilayaSearch.trim().toLowerCase())
  );

  const getServiceIcon = (slug: string) => {
    if (slug.includes('fuite') || slug.includes('plomb') || slug.includes('chauffage')) return 'plumbing';
    if (slug.includes('electr')) return 'electrical_services';
    if (slug.includes('clim') || slug.includes('froid')) return 'ac_unit';
    return 'home_repair_service';
  };

  return (
    <ProShell lang={lang} activeNav="coverage">
      {loading ? (
        <div className="min-h-[50vh] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="space-y-6 pb-24">
          {/* Page Header (Stitch 13) */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-text-primary">
                {lang === 'ar' ? 'خدماتي ونطاقي' : t.servicesAndCoverage}
              </h1>
              <p className="text-sm sm:text-base text-text-secondary mt-1">
                {lang === 'ar'
                  ? 'ستصلك طلبات الزبائن في البلديات المحددة أو القريبة ضمن نطاق التغطية الذي تختاره.'
                  : 'Recevez les demandes dans vos communes choisies ou dans le rayon défini.'}
              </p>
            </div>
            <div
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full self-start text-xs font-semibold ${
                hasUnsaved
                  ? 'bg-amber-bg text-on-tertiary-fixed-variant'
                  : 'bg-surface-tint-teal text-secondary'
              }`}
            >
              <span
                className="material-symbols-outlined text-[18px]"
                style={!hasUnsaved ? { fontVariationSettings: "'FILL' 1" } : undefined}
              >
                {hasUnsaved ? 'pending' : 'check_circle'}
              </span>
              <span>
                {hasUnsaved
                  ? lang === 'ar' ? 'تغييرات غير محفوظة' : 'Modifications non enregistrées'
                  : successMsg || (lang === 'ar' ? 'جميع التغييرات محفوظة' : 'Tout est enregistré')}
              </span>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-error-container text-on-error-container text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          {/* 2-Column Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Primary Column (8 cols) */}
            <div className="lg:col-span-8 space-y-6">
              {/* Business Identity */}
              <section className="bg-surface-canvas rounded-xl p-5 sm:p-6 border border-border-subtle shadow-sm space-y-4">
                <h2 className="text-base font-bold text-text-primary">
                  {lang === 'ar' ? 'الهوية المهنية' : lang === 'fr' ? 'Identité professionnelle' : 'Business Identity'}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                      {lang === 'ar' ? 'الاسم التجاري / اسم الحرفي' : lang === 'fr' ? 'Nom commercial' : 'Business / Trading Name'}
                    </label>
                    <input
                      type="text"
                      value={businessName}
                      onChange={(e) => {
                        setBusinessName(e.target.value);
                        setHasUnsaved(true);
                      }}
                      className="w-full min-h-[44px] rounded-lg border border-border-strong bg-surface-canvas px-3.5 text-sm outline-none focus:border-secondary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-text-secondary mb-1.5">
                      {lang === 'ar' ? 'نبذة قصيرة للزبائن' : lang === 'fr' ? 'Présentation courte' : 'Short Bio'}
                    </label>
                    <input
                      type="text"
                      value={bio}
                      onChange={(e) => {
                        setBio(e.target.value);
                        setHasUnsaved(true);
                      }}
                      className="w-full min-h-[44px] rounded-lg border border-border-strong bg-surface-canvas px-3.5 text-sm outline-none focus:border-secondary"
                    />
                  </div>
                </div>
              </section>

              {/* Trades Section */}
              <section className="bg-surface-canvas rounded-xl p-5 sm:p-6 border border-border-subtle shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-text-primary">
                      {lang === 'ar' ? 'التخصصات والخدمات التي تقدمها' : lang === 'fr' ? 'Services proposés' : 'Services Offered'}
                    </h2>
                    <p className="text-xs sm:text-sm text-text-secondary mt-0.5">
                      {lang === 'ar'
                        ? 'اختر التخصصات التي ترغب في استقبال طلبات الزبائن لها.'
                        : lang === 'fr'
                        ? 'Sélectionnez les spécialités pour lesquelles vous souhaitez recevoir des demandes.'
                        : 'Select the specialties for which you want to receive customer requests.'}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-secondary bg-surface-tint-teal px-3 py-1 rounded-full shrink-0">
                    {selectedServiceSlugs.length} {lang === 'ar' ? 'محددة' : lang === 'fr' ? 'sélectionnés' : 'selected'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {allServices.map((srv) => {
                    const slug = srv.slug || '';
                    const selected = selectedServiceSlugs.includes(slug);
                    return (
                      <button
                        key={slug || srv.id}
                        type="button"
                        onClick={() => slug && toggleService(slug)}
                        className={`min-h-[64px] flex items-center justify-between p-4 rounded-xl text-start transition-all cursor-pointer ${
                          selected
                            ? 'border-2 border-secondary bg-surface-tint-teal'
                            : 'border border-border-subtle bg-surface-canvas hover:bg-surface-subtle'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${
                              selected
                                ? 'bg-surface-canvas text-secondary shadow-xs'
                                : 'bg-surface-subtle text-text-secondary'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[24px]">
                              {getServiceIcon(slug)}
                            </span>
                          </div>
                          <span
                            className={`text-sm font-bold truncate ${
                              selected ? 'text-primary-container' : 'text-text-primary'
                            }`}
                          >
                            {formatServiceName(srv, lang)}
                          </span>
                        </div>
                        <span
                          className={`material-symbols-outlined text-[24px] shrink-0 ${
                            selected ? 'text-secondary' : 'text-outline-variant'
                          }`}
                          style={selected ? { fontVariationSettings: "'FILL' 1" } : undefined}
                        >
                          {selected ? 'check_circle' : 'radio_button_unchecked'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Service Areas Section */}
              <section className="bg-surface-canvas rounded-xl p-5 sm:p-6 border border-border-subtle shadow-sm space-y-5">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-text-primary">
                    {lang === 'ar'
                      ? 'نطاق التغطية الجغرافية — الولايات والبلديات'
                      : lang === 'fr'
                      ? 'Couverture géographique — Wilayas & Communes'
                      : 'Service Area — Wilayas & Communes'}
                  </h2>
                  <p className="text-xs sm:text-sm text-text-secondary mt-0.5">
                    {lang === 'ar'
                      ? 'حدد الولاية والبلديات التي يمكنك التنقل إليها لتقديم خدماتك.'
                      : lang === 'fr'
                      ? 'Définissez votre wilaya, commune principale et communes desservies.'
                      : 'Choose your active wilaya, base commune, and covered communes.'}
                  </p>
                </div>

                {/* Searchable Wilaya Selector */}
                <div className="space-y-2 relative">
                  <label className="block text-sm font-bold text-text-primary" htmlFor="wilaya-search">
                    {lang === 'ar' ? 'الولاية الأساسية' : lang === 'fr' ? 'Wilaya principale' : 'Primary Wilaya'}
                  </label>
                  <div className="relative">
                    <span className="absolute start-3.5 top-1/2 -translate-y-1/2 flex items-center pointer-events-none text-text-secondary">
                      <span className="material-symbols-outlined text-[20px]">
                        search
                      </span>
                    </span>
                    <input
                      id="wilaya-search"
                      type="text"
                      autoComplete="off"
                      value={wilayaSearch}
                      onFocus={() => setWilayaDropdownOpen(true)}
                      onChange={(e) => {
                        setWilayaSearch(e.target.value);
                        setWilayaDropdownOpen(true);
                      }}
                      placeholder={
                        lang === 'ar'
                          ? 'ابحث عن ولاية...'
                          : lang === 'fr'
                          ? 'Rechercher une wilaya...'
                          : 'Search active wilaya...'
                      }
                      className="w-full h-12 ps-11 pe-10 rounded-lg border border-border-strong bg-surface-canvas text-sm text-text-primary focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none"
                    />
                    <span className="absolute end-3.5 top-1/2 -translate-y-1/2 flex items-center pointer-events-none text-secondary">
                      <span className="material-symbols-outlined text-[20px]">
                        location_on
                      </span>
                    </span>
                  </div>

                  {wilayaDropdownOpen && filteredWilayas.length > 0 && (
                    <div className="absolute z-20 w-full mt-1 bg-surface-canvas border border-border-subtle rounded-lg shadow-lg max-h-48 overflow-y-auto">
                      {filteredWilayas.map((w) => {
                        const label = formatWilayaName(w, lang);
                        return (
                          <button
                            key={w.code}
                            type="button"
                            onClick={() => handleWilayaChange(w.code, label)}
                            className="w-full text-start px-4 py-2.5 text-sm hover:bg-surface-tint-teal hover:text-primary-container transition-colors cursor-pointer"
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Primary Base Commune */}
                <div className="space-y-1.5">
                  <label className="block text-sm font-bold text-text-primary">
                    {lang === 'ar' ? 'بلدية الإقامة / الانطلاق' : lang === 'fr' ? 'Commune de base' : 'Base Commune'}
                  </label>
                  <select
                    value={selectedCommuneId}
                    onChange={(e) => {
                      setSelectedCommuneId(Number(e.target.value));
                      setHasUnsaved(true);
                    }}
                    className="w-full h-11 rounded-lg border border-border-strong bg-surface-warm px-3 text-sm text-text-primary outline-none focus:border-secondary"
                  >
                    {allCommunes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {formatCommuneName(c, lang)}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Additional Covered Communes Chips */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="block text-sm font-bold text-text-primary">
                      {lang === 'ar'
                        ? `البلديات المختارة في ${selectedWilayaName}`
                        : lang === 'fr'
                        ? `Communes couvertes (${selectedWilayaName})`
                        : `Covered Communes (${selectedWilayaName})`}
                    </label>
                    <span className="text-xs text-text-secondary">
                      {selectedCommuneIds.length}{' '}
                      {lang === 'ar' ? 'بلديات إضافية' : lang === 'fr' ? 'communes' : 'communes'}
                    </span>
                  </div>

                  {selectedCommuneIds.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {selectedCommuneIds.map((cid) => {
                        const cObj = allCommunes.find((c) => Number(c.id) === Number(cid));
                        const name = cObj ? formatCommuneName(cObj, lang) : `#${cid}`;
                        return (
                          <span
                            key={cid}
                            className="inline-flex items-center gap-1.5 bg-surface-tint-teal text-primary-container border border-secondary/30 px-3.5 py-1.5 rounded-full text-xs font-semibold"
                          >
                            <span>{name}</span>
                            <button
                              type="button"
                              onClick={() => removeCommuneCoverage(cid)}
                              className="hover:text-error transition-colors font-bold cursor-pointer"
                            >
                              ×
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <select
                    value=""
                    onChange={(e) => addCommuneCoverage(Number(e.target.value))}
                    className="w-full h-11 rounded-lg border border-border-strong bg-surface-warm px-3 text-sm text-text-primary outline-none focus:border-secondary"
                  >
                    <option value="">
                      {lang === 'ar'
                        ? '+ أضف بلدية أخرى...'
                        : lang === 'fr'
                        ? '+ Ajouter une commune...'
                        : '+ Add a commune...'}
                    </option>
                    {allCommunes
                      .filter((c) => !selectedCommuneIds.includes(c.id))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {formatCommuneName(c, lang)}
                        </option>
                      ))}
                  </select>
                </div>

                {/* Coverage Radius Slider */}
                <div className="pt-4 border-t border-border-subtle space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-bold text-text-primary" htmlFor="radius-slider">
                      {lang === 'ar' ? 'نصف قطر التغطية الإضافي' : 'Rayon de couverture'}
                    </label>
                    <span className="bg-primary-container text-on-primary px-3 py-1 rounded-full text-xs font-bold">
                      {coverageRadiusKm} {lang === 'ar' ? 'كم' : 'km'}
                    </span>
                  </div>
                  <input
                    id="radius-slider"
                    type="range"
                    min={5}
                    max={50}
                    step={5}
                    value={coverageRadiusKm}
                    onChange={(e) => {
                      setCoverageRadiusKm(Number(e.target.value));
                      setHasUnsaved(true);
                    }}
                    className="eqdili-range w-full h-2 bg-surface-container-high rounded-lg appearance-none cursor-pointer"
                  />
                  <div className="flex justify-between text-[11px] text-text-tertiary">
                    <span>5 {lang === 'ar' ? 'كم' : 'km'}</span>
                    <span>25 {lang === 'ar' ? 'كم' : 'km'}</span>
                    <span>50 {lang === 'ar' ? 'كم' : 'km'}</span>
                  </div>
                  <p className="text-xs text-text-secondary bg-surface-warm p-3 rounded-lg">
                    {lang === 'ar'
                      ? 'يساعدك هذا النطاق على استقبال الطلبات القريبة من بلديتك الأساسية عبر نظام المطابقة الجغرافية.'
                      : 'Ce rayon permet de recevoir les demandes à proximité de votre commune de base.'}
                  </p>
                </div>
              </section>
            </div>

            {/* Secondary Column (4 cols) */}
            <div className="lg:col-span-4 space-y-6">
              {/* Small Map Preview */}
              <section className="bg-surface-canvas rounded-xl p-5 border border-border-subtle shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-text-primary">
                    {lang === 'ar' ? 'معاينة نطاق التغطية' : 'Aperçu couverture'}
                  </h2>
                  <span className="text-xs font-semibold text-secondary bg-surface-tint-teal px-2.5 py-1 rounded-full">
                    {selectedWilayaName}
                  </span>
                </div>
                <div className="relative w-full h-52 rounded-xl overflow-hidden bg-surface-warm border border-border-subtle">
                  <svg className="w-full h-full" viewBox="0 0 320 220" xmlns="http://www.w3.org/2000/svg">
                    <rect fill="#F9F9F8" height="220" width="320" />
                    <path d="M0 110 Q 160 95 320 120" fill="none" stroke="#E5E7EB" strokeWidth="2" />
                    <path d="M150 0 Q 165 110 140 220" fill="none" stroke="#E5E7EB" strokeWidth="2" />
                    <path d="M40 30 L 280 190" fill="none" stroke="#E5E7EB" strokeDasharray="4 4" strokeWidth="1.5" />
                    <circle
                      cx="160"
                      cy="110"
                      fill="#0c6b59"
                      fillOpacity="0.12"
                      r={Math.min(100, 35 + coverageRadiusKm * 1.25)}
                      stroke="#0c6b59"
                      strokeDasharray="5 3"
                      strokeWidth="1.5"
                    />
                    <g transform="translate(160, 110)">
                      <circle fill="#0b3b48" r="6" />
                      <circle fill="#0b3b48" fillOpacity="0.2" r="10" />
                      <text fill="#1A1C1E" fontSize="11" fontWeight="600" textAnchor="middle" x="0" y="-14">
                        {baseCommuneObj ? formatCommuneName(baseCommuneObj, lang) : selectedWilayaName}
                      </text>
                    </g>
                  </svg>
                </div>
                <p className="text-xs text-text-secondary text-center">
                  {lang === 'ar'
                    ? 'نطاق التغطية المقدر حول بلديتك المحددة'
                    : 'Zone estimée autour de votre commune de base'}
                </p>
              </section>

              {/* Review Summary */}
              <section className="bg-surface-canvas rounded-xl p-5 border border-border-subtle shadow-sm space-y-4">
                <h2 className="text-base font-bold text-text-primary">
                  {lang === 'ar' ? 'ملخص الإعدادات الحالية' : 'Résumé des paramètres'}
                </h2>
                <div className="space-y-3 divide-y divide-border-subtle text-sm">
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-text-secondary">
                      {lang === 'ar'
                        ? 'التخصصات المختارة'
                        : lang === 'fr'
                        ? 'Spécialités'
                        : 'Selected specialties'}
                    </span>
                    <span className="font-bold text-primary-container">
                      {selectedServiceSlugs.length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-3">
                    <span className="text-text-secondary">{lang === 'ar' ? 'الولاية' : 'Wilaya'}</span>
                    <span className="font-bold text-primary-container">{selectedWilayaName}</span>
                  </div>
                  <div className="flex items-center justify-between pt-3">
                    <span className="text-text-secondary">
                      {lang === 'ar' ? 'البلديات الإضافية' : 'Communes'}
                    </span>
                    <span className="font-bold text-primary-container">{selectedCommuneIds.length}</span>
                  </div>
                  <div className="flex items-center justify-between pt-3">
                    <span className="text-text-secondary">
                      {lang === 'ar' ? 'نصف قطر التغطية' : 'Rayon'}
                    </span>
                    <span className="font-bold text-secondary">
                      {coverageRadiusKm} {lang === 'ar' ? 'كم' : 'km'}
                    </span>
                  </div>
                </div>
              </section>
            </div>
          </div>

          {/* Sticky Bottom Action Bar */}
          <div className="sticky bottom-16 md:bottom-0 bg-surface-canvas border-t border-border-subtle px-4 sm:px-5 py-3.5 sm:py-4 rounded-xl shadow-sm z-30 flex flex-col sm:flex-row sm:flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-secondary min-w-0">
              <span className="material-symbols-outlined text-[18px] shrink-0">
                {hasUnsaved ? 'pending' : 'check_circle'}
              </span>
              <span className="truncate">
                {hasUnsaved
                  ? lang === 'ar'
                    ? 'لديك تغييرات غير محفوظة'
                    : lang === 'fr'
                    ? 'Modifications en attente'
                    : 'Unsaved changes'
                  : successMsg ||
                    (lang === 'ar'
                      ? 'جميع التغييرات محفوظة'
                      : lang === 'fr'
                      ? 'Enregistré'
                      : 'All changes saved')}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={() => router.push(`/${lang}/pro`)}
                className="flex-1 sm:flex-none min-h-[44px] px-4 rounded-lg border border-primary-container text-primary-container hover:bg-surface-subtle text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap"
              >
                {lang === 'ar' ? 'إلغاء' : lang === 'fr' ? 'Annuler' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmit()}
                className="flex-1 sm:flex-none min-h-[44px] px-5 rounded-lg bg-primary-container hover:bg-brand-emerald text-on-primary text-xs sm:text-sm font-bold shadow-sm transition-all disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {submitting ? t.loading : lang === 'ar' ? 'حفظ التغييرات' : t.saveChanges}
              </button>
            </div>
          </div>
        </div>
      )}
    </ProShell>
  );
}

export default function ProProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-primary-container border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <ProProfileContent />
    </Suspense>
  );
}
