export type Language = 'ar' | 'fr' | 'en';

export const supportedLanguages: Language[] = ['ar', 'fr', 'en'];

export function resolveLanguage(raw?: string | null): Language {
  if (raw === 'fr') return 'fr';
  if (raw === 'en') return 'en';
  return 'ar';
}

export function isRtlLang(lang: Language): boolean {
  return lang === 'ar';
}

export const translations = {
  ar: {
    brand: 'اقضيلي',
    tagline: 'منصة الحرفيين والخدمات المنزلية الأولى في الجزائر',
    explore: 'استكشف الخدمات',
    joinPro: 'انضم كحرفي',
    login: 'تسجيل الدخول',
    signup: 'إنشاء حساب',
    proPortal: 'بوابة الحرفيين',
    clientPhoneMasked: 'رقم هاتفك محمي ولا يظهر إلا عند قبول العرض',
    heroBadge: 'موثوق من آلاف العائلات في بسكرة',
    heroTitle: 'كل ما تحتاجه لدارك، في مكان واحد.',
    heroSubtitle: 'تواصل مباشرة مع أحسن الحرفيين المؤهلين في بسكرة — تصليح، تركيب، وصيانة منزلية سريعة وبدون عمولة على الكاش.',
    searchPlaceholder: 'واش راك حاب تخدم؟ (كليماتيزور، سباكة، تريسيتي...)',
    selectCommune: 'اختر البلدية',
    allCommunes: 'كل البلديات',
    findProBtn: 'ابحث عن حرفي',
    statsRating: '4.9/5',
    statsRatingSub: 'تقييمات موثقة من زبائن حقيقيين',
    statsPros: '+150 حرفي',
    statsProsSub: 'حرفي معتمد ببطاقة بيومترية',
    statsJobs: '0 دج عمولة',
    statsJobsSub: 'خلاص مباشر كاش بينك وبين الحرفي',

    categoriesTitle: 'حرفيون لكل خدمة في',
    categoriesSubtitle: 'قارن الأسعار، شوف تقييمات الزبائن، واطلب خدمة في دقائق.',
    catPlumbing: 'ترصيص وتدفئة',
    catElectrical: 'كهرباء معمارية',
    catHvac: 'تبريد وتكييف',
    catAppliance: 'كهرومنـزلي',
    startingFrom: 'ابتداءً من',

    peaceOfMind: 'راحة البال والضمان',
    whyEqdiliTitle: 'علاش العائلات في بسكرة تختار اقضيلي؟',
    whyEqdiliSub: 'خدمات سريعة، حرفيون موثوقون، وحماية كاملة للزبون والحرفي.',
    val1Title: 'احصل على عرض في أسرع وقت',
    val1Desc: 'اشرح واش عندك كتابة أو سجل رسالة صوتية بالدارجة لمدة 30 ثانية. الحرفيون القريبون منك يتواصلوا معك.',
    val2Title: 'حرفيون معتمدون ببطاقة بيومترية',
    val2Desc: 'كل حرفي مسجل يمر على التحقق البيومتري (KYC) وتقييمات حقيقية من جيرانك في الحي.',
    val3Title: 'سعر شفاف وخلاص كاش حر',
    val3Desc: 'لا عمولات مخفية. تتفق مع الحرفي على السعر وتخلصه كاش عند انتهاء الخدمة ورضاك التام.',

    intakeTitle: 'طلب خدمة سريعة',
    intakeStep1: 'المشكل والمواصفات',
    intakeStep2: 'الموقع والبلدية',
    intakeStep3: 'التسجيل الصوتي ومعلومات الاتصال',
    voiceMemoLabel: 'تسجيل صوتي بالدارجة (اختياري - حتى 30 ثانية)',
    voiceMemoHelp: 'اشرح المشكل بصوتك كما تشرح للحرفي وجه لوجه',
    recordVoice: 'سجل رسالة صوتية',
    stopRecording: 'إيقاف التسجيل',
    recordingActive: 'جاري التسجيل...',
    playVoice: 'استمع للتسجيل',
    deleteVoice: 'إعادة التسجيل',
    urgencyLabel: 'الوقت المناسب للإنجاز',
    urgencyEmergency: 'حالة طارئة (في أسرع وقت / اليوم)',
    urgencyEmergencyDesc: 'تدخل عاجل خلال ساعات',
    urgencyToday: 'اليوم أو خلال 24 ساعة',
    urgencyTodayDesc: 'تدخل عادي خلال 48 ساعة',
    urgencyStandard: 'خلال 48 ساعة',
    urgencyFlexible: 'أنا مرتاح في الوقت',
    urgencyFlexibleDesc: 'خلال الأيام القادمة حسب الاتفاق',
    neighborhoodLabel: 'الحي أو العنوان التقريبي',
    addressPlaceholder: 'الحي أو العنوان التقريبي (مثال: حي العالية، قرب مسجد النور)',
    fullNameLabel: 'الاسم واللقب',
    emailOrPhoneLabel: 'البريد الإلكتروني أو رقم الهاتف',
    passwordLabel: 'كلمة المرور',
    phoneLabel: 'رقم الهاتف (الجزائر)',
    phoneHelp: 'رقمك لن يظهر للحرفي إلا بعد قبولك لعرضه الرسمي',
    submitRequest: 'إرسال الطلب مجاناً',
    submitting: 'جاري الإرسال...',
    loading: 'جاري المعالجة...',
    loginBtn: 'تسجيل الدخول',
    signupBtn: 'إنشاء الحساب',
    noAccount: 'ليس لديك حساب بعد؟',
    haveAccount: 'لديك حساب بالفعل؟',
    requestSuccessTitle: 'تم إرسال طلبك بنجاح!',
    requestSuccessDesc: 'تم توجيه طلبك للحرفيين المؤهلين في منطقتك. ستصلك عروض الأسعار قريباً.',

    proLeadsTitle: 'طلبات الزبائن الجديدة في منطقتك',
    proLeadsSub: 'فرص عمل حقيقية قريبة منك. اختر الطلب وقدم عرضك.',
    distanceKm: 'يبعد عنك',
    submitQuoteBtn: 'تقديم عرض سعر (10 نقاط)',
    quotePriceLabel: 'السعر المقترح (دج)',
    quoteDurationLabel: 'مدة الإنجاز التقديرية',
    quoteNoteLabel: 'ملاحظة أو رسالة للزبون',
    sendQuote: 'تأكيد العرض وخصم 10 نقاط',
    confirmQuote: 'تأكيد العرض وخصم 10 نقاط',
    quoteFeeNotice: 'سيتم خصم 10 نقاط من محفظتك مقابل إرسال هذا العرض.',
    quoteSubmittedSuccess: 'تم إرسال عرض السعر للزبون بنجاح!',
    quotesReceived: 'العروض المستلمة',
    walletBalance: 'رصيد المحفظة',
    points: 'نقطة',
    rechargeWallet: 'شحن الرصيد',
    rechargePacksTitle: 'شحن فوري بالبطاقة الذهبية / CIB',
    baridimobTitle: 'شحن عبر بريدي موب (BaridiMob)',
    chargilyTitle: 'شحن فوري بالبطاقة الذهبية / CIB',

    chatTitle: 'المحادثة والتفاوض',
    typingIndicator: 'الحرفي يكتب الآن...',
    messagePlaceholder: 'اكتب رسالتك هنا...',
    sendMsg: 'إرسال',
    acceptQuote: 'قبول هذا العرض وإظهار رقم الهاتف',
    quoteAcceptedAlert: 'تم قبول العرض! يمكنك الآن الاتصال المباشر بالحرفي.',

    footerAbout: 'عن اقضيلي',
    footerAboutText: 'منصة رقمية جزائرية مبتكرة لربط العائلات مع خيرة الحرفيين المحليين في ولاية بسكرة وكافة ولايات الوطن.',
    footerLinks: 'روابط سريعة',
    footerTerms: 'شروط الاستخدام والخصوصية',
    footerRights: 'جميع الحقوق محفوظة © 2026 اقضيلي (Eqdili).',

    // Role, Profile & Customer Dashboard
    profileTitle: 'الملف الشخصي',
    profileSub: 'إدارة معلومات الحساب والأمان',
    personalInfo: 'المعلومات الشخصية',
    security: 'الأمان وكلمة المرور',
    accountType: 'نوع الحساب',
    roleCustomer: 'زبون',
    rolePro: 'حرفي معتمد',
    roleAdmin: 'مسؤول المنصة',
    saveChanges: 'حفظ التعديلات',
    saving: 'جاري الحفظ...',
    profileUpdated: 'تم تحديث البيانات بنجاح!',
    changePassword: 'تغيير كلمة المرور',
    currentPassword: 'كلمة المرور الحالية',
    newPassword: 'كلمة المرور الجديدة',
    confirmPassword: 'تأكيد كلمة المرور',
    passwordUpdated: 'تم تغيير كلمة المرور بنجاح!',
    logout: 'تسجيل الخروج',
    logoutConfirm: 'هل أنت متأكد من رغبتك في تسجيل الخروج؟',
    myRequests: 'طلباتي',
    customerPortal: 'بوابة الزبون',
    activeRequests: 'طلبات الصيانة والتدخل',
    noRequestsYet: 'ليس لديك أي طلبات حالياً',
    noRequestsSub: 'تحتاج تصليح مكيف، ترصيص أو كهرباء؟ انشر طلبك مجاناً وتلقى عروض الأسعار.',
    postNewRequest: 'طلب خدمة جديدة',
    quotesReceivedCount: 'عروض الأسعار المستلمة',
    viewQuotesAndTrack: 'متابعة الطلب والعروض',
    changePhoto: 'تغيير الصورة',
    preferredLanguage: 'لغة الواجهة المفضلة',
    arabicLang: 'العربية',
    frenchLang: 'الفرنسية (Français)',
    englishLang: 'الإنجليزية (English)',
    memberSince: 'عضو منذ',
    quickServices: 'طلب تدخل سريع',

    // Extra Localized UI Strings
    wilayaBiskraPilot: 'بوابة بسكرة الرسمية',
    wilayaBiskraCode: 'ولاية بسكرة 07',
    chantiers: 'فرص العمل',
    servicesAndCoverage: 'إعدادات الخدمات والنطاق',
    adminPortal: 'لوحة التحكم الإدارية',
    installApp: 'تثبيت التطبيق',
    clientLeadsBoard: 'لوحة طلبات الزبائن',
    adminPanel: 'لوحة الإدارة',
    footerSecuritySeal: 'معتمد ومحمي 100% في الجزائر',
    footerForClients: 'للزبائن والعائلات',
    footerForPros: 'للحرفيين والمهنيين',
    footerZeroComm: '0 دج عمولة على أشغال الكاش',
    footerKycVerified: 'تحقق بيومتري معتمد (KYC)',
    footerBiskraCoverage: 'تغطية ولاية بسكرة (07)',
    footerBiskraCommunesList: 'متوفر في بسكرة المدينة، الشتمة، طولقة، سيدي عقبة، القنطرة، أولاد جلال، زريبة الوادي وكافة بلديات الولاية الـ 27.',
    footerNationalExpansion: 'توسع قريب لكافة ولايات الوطن',
    footerPrivacy: 'سياسة الخصوصية',
    footerSupport: 'اتصل بالدعم',
    home: 'الرئيسية',
    verified: 'معتمد',
    verifiedBadge: 'حرفي معتمد',
    dzdCurrency: 'دج',
    successfulJobsCount: 'تدخلات ناجحة',
    indicativeEstimate: 'تقدير أولي',
    chosenQuote: 'العرض المقبول',
    notRetained: 'عرض غير مقبول',
    acceptAndReveal: 'قبول العرض وكشف الهاتف',
    callArtisan: 'اتصال هاتفي',
    chat: 'محادثة',
    waitingForQuotes: 'في انتظار عروض الحرفيين المعتمدين...',
    waitingForQuotesSub: 'تم إرسال طلبكم للحرفيين المتواجدين في نطاقكم الجغرافي. ستتلقون إشعاراً فور وصول أول عرض سعر.',
    reviewService: 'تقييم خدمة الحرفي',
    reviewThankYou: 'شكراً لك! تم تسجيل تقييمك بنجاح.',
    reviewPrompt: 'بعد إتمام الخدمة، ساعد المجتمع بمشاركة رأيك وتقييم أداء الحرفي.',
    writeReview: 'كتابة تقييم',
    evaluateArtisan: 'تقييم الحرفي',
    ratingOverall: 'التقييم العام',
    commentOptional: 'تعليقك (اختياري)',
    cancel: 'إلغاء',
    sendReview: 'إرسال التقييم',
    reviewSentSuccess: 'تم إرسال تقييمك بنجاح! شكراً لك.',
    yes: 'نعم',
    no: 'لا',
    next: 'التالي',
    back: 'السابق',
    orderNumber: 'رقم الطلب:',
    orderStatus: 'الحالة:',
    trackOrderBtn: '🔍 متابعة الطلب وعروض الأسعار',
    returnHome: 'العودة للرئيسية',
    stepCount: 'المرحلة',
    of: 'من',
    photosLabel: 'صور العطل أو الجهاز (اختياري - حتى 3 صور)',
    addPhoto: 'إضافة',
    maxPhotosAlert: 'الحد الأقصى هو 3 صور',
    communeLabel: 'بلدية التدخل',
    urgentToday: '🚨 عاجل اليوم',
    within24h: 'خلال 24 ساعة',
    thisWeek: 'خلال هذا الأسبوع',
    flexible: 'مرن',
    statusSearching: 'بحث عن حرفيين',
    statusQuoted: 'عروض أسعار متوفرة',
    statusAssigned: 'حرفي مختار / قيد التنفيذ',
    statusCompleted: 'مكتمل',
    statusCancelled: 'ملغى',

    // Billing Packs
    packStarter: 'باقة البداية (Starter)',
    packStandard: 'باقة الحرفي النشط (Standard)',
    packMaster: 'باقة المؤسسات (Master)',
    packStarterEstimate: '5 عروض أسعار',
    packStandardEstimate: '12 عرض سعر (+20 نقطة مجاناً)',
    packMasterEstimate: '35 عرض سعر (+50 نقطة مجاناً)',
    buyEdahabiaBtn: 'شراء بالذهبية / CIB',
    mostPopular: 'الأكثر طلباً',
    offlineBaridiNotice: 'إذا لم تكن تمتلك بطاقة ذهبية، يمكنك إرسال المبلغ عبر تطبيق بريدي موب (BaridiMob) إلى حساب الشركة، ثم رفع صورة الوصل هنا لتفعيل رصيدك يدوياً.',
    transferredAmount: 'المبلغ المحول (دج)',
    transactionRef: 'رقم المعاملة / Référence',
    slipScreenshot: 'صورة وصل التحويل (Capture d’écran)',
    slipUploadPrompt: 'اضغط لرفع صورة الوصل أو PDF',
    sendSlipBtn: 'إرسال الوصل للتحقق',
    txHistory: 'سجل المعاملات الأخيرة',
    rechargeAmount: 'شحن رصيد',
  },
  fr: {
    brand: 'Eqdili',
    tagline: 'Place de marché de services à domicile en Algérie',
    explore: 'Explorer les services',
    joinPro: 'Devenir artisan',
    login: 'Connexion',
    signup: 'Inscription',
    proPortal: 'Espace Artisan',
    clientPhoneMasked: 'Votre numéro est protégé et révélé uniquement après acceptation du devis',
    heroBadge: 'Adopté par des milliers de foyers à Biskra',
    heroTitle: 'Tout pour votre maison, en un clic.',
    heroSubtitle: 'Trouvez les meilleurs artisans locaux à Biskra — dépannage, plomberie, climatisation et électricité. Devis rapides et zéro commission sur le paiement en espèces.',
    searchPlaceholder: 'De quoi avez-vous besoin ? (Climatisation, Plomberie, Électricité...)',
    selectCommune: 'Sélectionner la commune',
    allCommunes: 'Toutes les communes',
    findProBtn: 'Trouver un artisan',
    statsRating: '4.9/5',
    statsRatingSub: 'Évaluations certifiées de clients réels',
    statsPros: '+150 Artisans',
    statsProsSub: 'Vérifiés par pièce biométrique',
    statsJobs: '0 DZD Commission',
    statsJobsSub: 'Paiement direct en espèces de main à main',

    categoriesTitle: 'Un artisan pour chaque besoin à',
    categoriesSubtitle: 'Comparez les devis, consultez les avis et demandez une intervention en quelques minutes.',
    catPlumbing: 'Plomberie & Chauffage',
    catElectrical: 'Électricité Générale',
    catHvac: 'Climatisation & Froid',
    catAppliance: 'Dépannage Électroménager',
    startingFrom: 'À partir de',

    peaceOfMind: 'Sérénité & Garantie',
    whyEqdiliTitle: 'Pourquoi les foyers de Biskra choisissent Eqdili ?',
    whyEqdiliSub: 'Des interventions rapides, des artisans vérifiés et une protection mutuelle.',
    val1Title: 'Recevez des devis en un temps record',
    val1Desc: 'Décrivez votre problème ou enregistrez un mémo vocal de 30 secondes en Darija. Les artisans disponibles vous répondent.',
    val2Title: 'Artisans vérifiés par CNI biométrique',
    val2Desc: 'Chaque artisan passe une vérification KYC et dispose d’avis authentiques laissés par des voisins de votre quartier.',
    val3Title: 'Prix transparents et règlement en espèces',
    val3Desc: 'Aucun frais caché. Vous convenez du montant à l’avance et réglez l’artisan en liquide une fois le travail fini.',

    intakeTitle: 'Demande d’intervention',
    intakeStep1: 'Diagnostic & Spécifications',
    intakeStep2: 'Lieu & Urgence',
    intakeStep3: 'Mémo vocal & Coordonnées',
    voiceMemoLabel: 'Mémo vocal en Darija (optionnel - max 30s)',
    voiceMemoHelp: 'Expliquez la panne avec votre voix comme à l’atelier',
    recordVoice: 'Enregistrer un mémo',
    stopRecording: 'Arrêter l’enregistrement',
    recordingActive: 'Enregistrement en cours...',
    playVoice: 'Écouter le mémo',
    deleteVoice: 'Recommencer',
    urgencyLabel: 'Délai d’intervention souhaité',
    urgencyEmergency: 'Urgence immédiate (Aujourd’hui)',
    urgencyEmergencyDesc: 'Intervention prioritaire sous quelques heures',
    urgencyToday: 'Sous 24 heures',
    urgencyTodayDesc: 'Intervention standard sous 48 heures',
    urgencyStandard: 'Sous 48 heures',
    urgencyFlexible: 'Flexible / Cette semaine',
    urgencyFlexibleDesc: 'Selon les disponibilités de l’artisan',
    neighborhoodLabel: 'Quartier ou adresse approximative',
    addressPlaceholder: 'Ex: Cité El Alia, près de la mosquée En-Nour',
    fullNameLabel: 'Nom complet',
    emailOrPhoneLabel: 'E-mail ou numéro de téléphone',
    passwordLabel: 'Mot de passe',
    phoneLabel: 'Numéro de téléphone (Algérie)',
    phoneHelp: 'Votre numéro est masqué jusqu’à acceptation d’un devis',
    submitRequest: 'Publier la demande gratuitement',
    submitting: 'Envoi en cours...',
    loading: 'Traitement en cours...',
    loginBtn: 'Se connecter',
    signupBtn: 'Créer mon compte',
    noAccount: 'Pas encore de compte ?',
    haveAccount: 'Vous avez déjà un compte ?',
    requestSuccessTitle: 'Demande publiée avec succès !',
    requestSuccessDesc: 'Votre demande a été transmise aux artisans qualifiés à proximité. Vous recevrez leurs devis très prochainement.',

    proLeadsTitle: 'Demandes clients récentes dans votre zone',
    proLeadsSub: 'Chantiers et dépannages vérifiés dans votre secteur. Envoyez votre proposition.',
    distanceKm: 'Distance',
    submitQuoteBtn: 'Envoyer un devis (10 crédits)',
    quotePriceLabel: 'Prix proposé (DZD)',
    quoteDurationLabel: 'Durée estimée des travaux',
    quoteNoteLabel: 'Message ou conditions pour le client',
    sendQuote: 'Confirmer et débiter 10 crédits',
    confirmQuote: 'Confirmer et débiter 10 crédits',
    quoteFeeNotice: '10 crédits seront déduits de votre portefeuille pour l’envoi de ce devis.',
    quoteSubmittedSuccess: 'Votre devis a été transmis au client avec succès !',
    quotesReceived: 'Devis reçus',
    walletBalance: 'Solde crédits',
    points: 'points',
    rechargeWallet: 'Recharger',
    rechargePacksTitle: 'Recharge instantanée Edahabia / CIB',
    baridimobTitle: 'Virement BaridiMob & CCP',
    chargilyTitle: 'Paiement sécurisé Carte Edahabia / CIB',

    chatTitle: 'Négociation & Discussion',
    typingIndicator: 'L’artisan est en train d’écrire...',
    messagePlaceholder: 'Écrivez votre message...',
    sendMsg: 'Envoyer',
    acceptQuote: 'Accepter ce devis et révéler le téléphone',
    quoteAcceptedAlert: 'Devis accepté ! Vous pouvez désormais contacter l’artisan directement.',

    footerAbout: 'À propos d’Eqdili',
    footerAboutText: 'Plateforme technologique algérienne dédiée à la mise en relation sécurisée entre foyers et artisans qualifiés à Biskra et dans les 58 Wilayas.',
    footerLinks: 'Navigation',
    footerTerms: 'Conditions Générales & Confidentialité',
    footerRights: 'Tous droits réservés © 2026 Eqdili.',

    // Role, Profile & Customer Dashboard
    profileTitle: 'Mon Profil',
    profileSub: 'Gérez vos coordonnées personnelles et la sécurité de votre compte',
    personalInfo: 'Informations personnelles',
    security: 'Sécurité & Mot de passe',
    accountType: 'Type de compte',
    roleCustomer: 'Client',
    rolePro: 'Artisan Vérifié',
    roleAdmin: 'Administrateur',
    saveChanges: 'Enregistrer les modifications',
    saving: 'Enregistrement...',
    profileUpdated: 'Profil mis à jour avec succès !',
    changePassword: 'Changer le mot de passe',
    currentPassword: 'Mot de passe actuel',
    newPassword: 'Nouveau mot de passe',
    confirmPassword: 'Confirmer le nouveau mot de passe',
    passwordUpdated: 'Mot de passe mis à jour avec succès !',
    logout: 'Déconnexion',
    logoutConfirm: 'Êtes-vous sûr de vouloir vous déconnecter ?',
    myRequests: 'Mes demandes',
    customerPortal: 'Espace Client',
    activeRequests: 'Vos demandes d’intervention',
    noRequestsYet: 'Aucune demande pour le moment',
    noRequestsSub: 'Besoin d’une réparation de clim, d’une fuite d’eau ou d’un électricien ?',
    postNewRequest: 'Nouvelle demande',
    quotesReceivedCount: 'Devis reçus',
    viewQuotesAndTrack: 'Voir les devis & Suivre',
    changePhoto: 'Changer la photo',
    preferredLanguage: 'Langue d’affichage préférée',
    arabicLang: 'Arabe (العربية)',
    frenchLang: 'Français',
    englishLang: 'Anglais (English)',
    memberSince: 'Membre depuis',
    quickServices: 'Demande rapide par catégorie',

    // Extra Localized UI Strings
    wilayaBiskraPilot: 'Portail Officiel Biskra',
    wilayaBiskraCode: 'Wilaya de Biskra 07',
    chantiers: 'Chantiers',
    servicesAndCoverage: 'Services & Rayon',
    adminPortal: 'Administration',
    installApp: 'Installer l’application',
    clientLeadsBoard: 'Chantiers clients',
    adminPanel: 'Administration',
    footerSecuritySeal: 'Vérifié & 100% Sécurisé en Algérie',
    footerForClients: 'Pour les clients',
    footerForPros: 'Pour les artisans',
    footerZeroComm: '0% commission sur le cash',
    footerKycVerified: 'Vérification biométrique CNI',
    footerBiskraCoverage: 'Wilaya de Biskra (07)',
    footerBiskraCommunesList: 'Disponible à Biskra Ville, Chetma, Tolga, Sidi Okba, El Kantara, Zeribet El Oued et les 27 communes.',
    footerNationalExpansion: 'Extension progressive aux 58 Wilayas',
    footerPrivacy: 'Confidentialité',
    footerSupport: 'Support',
    home: 'Accueil',
    verified: 'Vérifié',
    verifiedBadge: 'Pro Vérifié',
    dzdCurrency: 'DZD',
    successfulJobsCount: 'interventions réussies',
    indicativeEstimate: 'Estimation indicative',
    chosenQuote: 'Devis Choisi',
    notRetained: 'Non retenu',
    acceptAndReveal: 'Accepter & Révéler le Contact',
    callArtisan: 'Appeler l’artisan',
    chat: 'Chat',
    waitingForQuotes: 'En attente de devis d’artisans qualifiés...',
    waitingForQuotesSub: 'Votre demande a été transmise aux artisans qualifiés à proximité. Vous serez notifié dès réception d’un devis.',
    reviewService: 'Avis sur la prestation',
    reviewThankYou: 'Merci ! Votre avis a été enregistré.',
    reviewPrompt: 'L’intervention est terminée ? Laissez une note et un avis pour valoriser le travail bien fait.',
    writeReview: 'Laisser un avis',
    evaluateArtisan: 'Évaluer la prestation',
    ratingOverall: 'Note',
    commentOptional: 'Commentaire (optionnel)',
    cancel: 'Annuler',
    sendReview: 'Envoyer',
    reviewSentSuccess: 'Avis transmis avec succès ! Merci.',
    yes: 'Oui',
    no: 'Non',
    next: 'Suivant',
    back: 'Retour',
    orderNumber: 'N° Demande :',
    orderStatus: 'Statut :',
    trackOrderBtn: '🔍 Suivre la demande & voir les devis',
    returnHome: 'Retour à l’accueil',
    stepCount: 'Étape',
    of: 'sur',
    photosLabel: 'Photos de la panne (optionnel - max 3)',
    addPhoto: 'Ajouter',
    maxPhotosAlert: 'Maximum 3 photos autorisées',
    communeLabel: 'Commune d’intervention',
    urgentToday: '🚨 Urgent (Aujourd’hui)',
    within24h: 'Sous 24h',
    thisWeek: 'Cette semaine',
    flexible: 'Flexible',
    statusSearching: 'Recherche d’artisans',
    statusQuoted: 'Devis reçus',
    statusAssigned: 'Artisan confirmé',
    statusCompleted: 'Terminé',
    statusCancelled: 'Annulé',

    // Billing Packs
    packStarter: 'Pack Débutant',
    packStandard: 'Pack Pro Artisan',
    packMaster: 'Pack Master',
    packStarterEstimate: '5 devis clients',
    packStandardEstimate: '12 devis (+20 crédits offerts)',
    packMasterEstimate: '35 devis (+50 crédits offerts)',
    buyEdahabiaBtn: 'Acheter (Edahabia / CIB)',
    mostPopular: 'Recommandé',
    offlineBaridiNotice: 'Si vous ne disposez pas de carte Edahabia, effectuez un virement BaridiMob et téléversez votre reçu ci-dessous.',
    transferredAmount: 'Montant viré (DZD)',
    transactionRef: 'N° de Transaction',
    slipScreenshot: 'Capture d’écran du reçu',
    slipUploadPrompt: 'Cliquez pour téléverser le reçu (JPG, PNG, PDF)',
    sendSlipBtn: 'Envoyer le reçu pour validation',
    txHistory: 'Historique des transactions',
    rechargeAmount: 'Recharge de crédits',
  },
  en: {
    brand: 'Eqdili',
    tagline: 'Leading on-demand home repair services platform in Algeria',
    explore: 'Explore Services',
    joinPro: 'Become a Pro Artisan',
    login: 'Sign In',
    signup: 'Create Account',
    proPortal: 'Pro Portal',
    clientPhoneMasked: 'Your phone number is protected and only revealed once you accept a quote',
    heroBadge: 'Trusted by thousands of families across Biskra',
    heroTitle: 'Everything for your home, in one click.',
    heroSubtitle: 'Connect directly with top certified local artisans in Biskra — repairs, installation, plumbing, cooling, and electrical work. Zero commission on cash payments.',
    searchPlaceholder: 'What service do you need? (AC repair, plumbing, electrical...)',
    selectCommune: 'Select commune',
    allCommunes: 'All Communes',
    findProBtn: 'Find an Artisan',
    statsRating: '4.9/5',
    statsRatingSub: 'Certified reviews from verified homeowners',
    statsPros: '+150 Artisans',
    statsProsSub: 'Verified via biometric national ID',
    statsJobs: '0 DZD Commission',
    statsJobsSub: 'Direct cash payment between you and the artisan',

    categoriesTitle: 'An artisan for every home need in',
    categoriesSubtitle: 'Compare quotes, check homeowner reviews, and request service in minutes.',
    catPlumbing: 'Plumbing & Heating',
    catElectrical: 'Electrical Systems',
    catHvac: 'HVAC & Cooling',
    catAppliance: 'Appliance Repair',
    startingFrom: 'Starting from',

    peaceOfMind: 'Peace of Mind & Guarantee',
    whyEqdiliTitle: 'Why Biskra families trust Eqdili?',
    whyEqdiliSub: 'Rapid response, vetted artisans, and full mutual protection.',
    val1Title: 'Receive quotes in record time',
    val1Desc: 'Describe your issue in writing or record a 30-second voice note in Darija. Nearby artisans will reply promptly.',
    val2Title: 'Artisans vetted with biometric ID',
    val2Desc: 'Every registered pro undergoes biometric KYC verification and carries authentic reviews from neighbors in your district.',
    val3Title: 'Transparent prices & free cash settlement',
    val3Desc: 'No hidden fees. You agree on the price upfront and settle in cash upon full satisfaction.',

    intakeTitle: 'Service Request',
    intakeStep1: 'Diagnostic & Specifications',
    intakeStep2: 'Location & Urgency',
    intakeStep3: 'Voice Memo & Contact Details',
    voiceMemoLabel: 'Voice memo in Darija (optional - max 30s)',
    voiceMemoHelp: 'Explain the issue with your voice just like you would in person',
    recordVoice: 'Record Voice Memo',
    stopRecording: 'Stop Recording',
    recordingActive: 'Recording in progress...',
    playVoice: 'Listen to Voice Memo',
    deleteVoice: 'Record Again',
    urgencyLabel: 'Desired Intervention Timeframe',
    urgencyEmergency: 'Immediate Emergency (Today)',
    urgencyEmergencyDesc: 'Priority intervention within hours',
    urgencyToday: 'Within 24 Hours',
    urgencyTodayDesc: 'Standard intervention within 48 hours',
    urgencyStandard: 'Within 48 Hours',
    urgencyFlexible: 'Flexible / This Week',
    urgencyFlexibleDesc: 'Scheduled based on artisan availability',
    neighborhoodLabel: 'Neighborhood or approximate address',
    addressPlaceholder: 'E.g. Cite El Alia, near En-Nour Mosque',
    fullNameLabel: 'Full Name',
    emailOrPhoneLabel: 'Email or Phone Number',
    passwordLabel: 'Password',
    phoneLabel: 'Phone Number (Algeria)',
    phoneHelp: 'Your number stays masked until you accept an official quote',
    submitRequest: 'Publish Request for Free',
    submitting: 'Submitting...',
    loading: 'Processing...',
    loginBtn: 'Sign In',
    signupBtn: 'Create Account',
    noAccount: 'Don’t have an account yet?',
    haveAccount: 'Already have an account?',
    requestSuccessTitle: 'Request Published Successfully!',
    requestSuccessDesc: 'Your request has been dispatched to qualified artisans nearby. You will receive quotes shortly.',

    proLeadsTitle: 'Recent Customer Requests in Your Area',
    proLeadsSub: 'Verified repair jobs and interventions in your area. Submit your quote.',
    distanceKm: 'Distance',
    submitQuoteBtn: 'Submit Quote (10 credits)',
    quotePriceLabel: 'Proposed Price (DZD)',
    quoteDurationLabel: 'Estimated Completion Time',
    quoteNoteLabel: 'Message or conditions for the customer',
    sendQuote: 'Confirm & Deduct 10 Credits',
    confirmQuote: 'Confirm & Deduct 10 Credits',
    quoteFeeNotice: '10 credits will be deducted from your wallet to submit this quote.',
    quoteSubmittedSuccess: 'Your quote has been sent to the customer successfully!',
    quotesReceived: 'Quotes Received',
    walletBalance: 'Wallet Credits',
    points: 'points',
    rechargeWallet: 'Recharge',
    rechargePacksTitle: 'Instant Recharge with Carte Edahabia / CIB',
    baridimobTitle: 'Bank Transfer via BaridiMob & CCP',
    chargilyTitle: 'Secure Payment via Carte Edahabia / CIB',

    chatTitle: 'Negotiation & Chat',
    typingIndicator: 'Artisan is typing...',
    messagePlaceholder: 'Write your message...',
    sendMsg: 'Send',
    acceptQuote: 'Accept this quote and reveal phone number',
    quoteAcceptedAlert: 'Quote accepted! You can now contact the artisan directly.',

    footerAbout: 'About Eqdili',
    footerAboutText: 'Algerian digital platform connecting households with trusted local artisans in Biskra and across all 58 Wilayas.',
    footerLinks: 'Quick Links',
    footerTerms: 'Terms of Service & Privacy',
    footerRights: 'All rights reserved © 2026 Eqdili.',

    // Role, Profile & Customer Dashboard
    profileTitle: 'My Profile',
    profileSub: 'Manage your personal details and account security',
    personalInfo: 'Personal Information',
    security: 'Security & Password',
    accountType: 'Account Type',
    roleCustomer: 'Customer',
    rolePro: 'Certified Artisan',
    roleAdmin: 'Administrator',
    saveChanges: 'Save Changes',
    saving: 'Saving...',
    profileUpdated: 'Profile updated successfully!',
    changePassword: 'Change Password',
    currentPassword: 'Current Password',
    newPassword: 'New Password',
    confirmPassword: 'Confirm New Password',
    passwordUpdated: 'Password updated successfully!',
    logout: 'Sign Out',
    logoutConfirm: 'Are you sure you want to sign out?',
    myRequests: 'My Requests',
    customerPortal: 'Customer Portal',
    activeRequests: 'Your Service Requests',
    noRequestsYet: 'No active requests at the moment',
    noRequestsSub: 'Need an AC repair, leak fix, or electrician? Post your request for free and receive quotes.',
    postNewRequest: 'New Service Request',
    quotesReceivedCount: 'Quotes Received',
    viewQuotesAndTrack: 'View Quotes & Track',
    changePhoto: 'Change Photo',
    preferredLanguage: 'Preferred Interface Language',
    arabicLang: 'Arabic (العربية)',
    frenchLang: 'French (Français)',
    englishLang: 'English',
    memberSince: 'Member since',
    quickServices: 'Quick Request by Category',

    // Extra Localized UI Strings
    wilayaBiskraPilot: 'Official Biskra Portal',
    wilayaBiskraCode: 'Biskra Province 07',
    chantiers: 'Job Leads',
    servicesAndCoverage: 'Services & Coverage Area',
    adminPortal: 'Admin Console',
    installApp: 'Install App',
    clientLeadsBoard: 'Customer Job Leads',
    adminPanel: 'Administration',
    footerSecuritySeal: 'Verified & 100% Secure in Algeria',
    footerForClients: 'For Homeowners & Clients',
    footerForPros: 'For Artisans & Pros',
    footerZeroComm: '0 DZD Commission on cash',
    footerKycVerified: 'Biometric ID verification (KYC)',
    footerBiskraCoverage: 'Biskra Province Coverage (07)',
    footerBiskraCommunesList: 'Available in Biskra City, Chetma, Tolga, Sidi Okba, El Kantara, Zeribet El Oued, and all 27 communes.',
    footerNationalExpansion: 'Expanding soon to all 58 provinces',
    footerPrivacy: 'Privacy Policy',
    footerSupport: 'Support',
    home: 'Home',
    verified: 'Verified',
    verifiedBadge: 'Verified Pro',
    dzdCurrency: 'DZD',
    successfulJobsCount: 'completed jobs',
    indicativeEstimate: 'Indicative estimate',
    chosenQuote: 'Accepted Quote',
    notRetained: 'Not selected',
    acceptAndReveal: 'Accept Quote & Reveal Contact',
    callArtisan: 'Call Artisan',
    chat: 'Chat',
    waitingForQuotes: 'Waiting for certified artisan quotes...',
    waitingForQuotesSub: 'Your request has been dispatched to qualified nearby artisans. You will be notified as soon as a quote is submitted.',
    reviewService: 'Rate the Service',
    reviewThankYou: 'Thank you! Your review has been recorded.',
    reviewPrompt: 'Intervention completed? Leave a rating and review to support great artisan work.',
    writeReview: 'Leave a Review',
    evaluateArtisan: 'Rate the Artisan',
    ratingOverall: 'Overall Rating',
    commentOptional: 'Your Comment (optional)',
    cancel: 'Cancel',
    sendReview: 'Submit Review',
    reviewSentSuccess: 'Review submitted successfully! Thank you.',
    yes: 'Yes',
    no: 'No',
    next: 'Next',
    back: 'Back',
    orderNumber: 'Order No.:',
    orderStatus: 'Status:',
    trackOrderBtn: '🔍 Track request & view quotes',
    returnHome: 'Back to Home',
    stepCount: 'Step',
    of: 'of',
    photosLabel: 'Photos of the defect/appliance (optional - max 3)',
    addPhoto: 'Add',
    maxPhotosAlert: 'Maximum 3 photos allowed',
    communeLabel: 'Intervention commune',
    urgentToday: '🚨 Urgent (Today)',
    within24h: 'Within 24h',
    thisWeek: 'This week',
    flexible: 'Flexible',
    statusSearching: 'Matching Artisans',
    statusQuoted: 'Quotes Received',
    statusAssigned: 'Artisan Assigned',
    statusCompleted: 'Completed',
    statusCancelled: 'Cancelled',

    // Billing Packs
    packStarter: 'Starter Pack',
    packStandard: 'Pro Artisan Standard Pack',
    packMaster: 'Master Enterprise Pack',
    packStarterEstimate: '5 customer quotes',
    packStandardEstimate: '12 quotes (+20 bonus credits)',
    packMasterEstimate: '35 quotes (+50 bonus credits)',
    buyEdahabiaBtn: 'Pay with Edahabia / CIB',
    mostPopular: 'Most Popular',
    offlineBaridiNotice: 'If you do not have an Edahabia card, make a BaridiMob transfer to our corporate account and upload your receipt below to activate your credits.',
    transferredAmount: 'Transferred Amount (DZD)',
    transactionRef: 'Transaction Reference',
    slipScreenshot: 'Receipt Screenshot',
    slipUploadPrompt: 'Click to upload receipt (JPG, PNG, PDF)',
    sendSlipBtn: 'Submit Receipt for Verification',
    txHistory: 'Recent Transaction History',
    rechargeAmount: 'Credit Recharge',
  },
};

// Helper formatters
export function formatServiceName(
  service: { slug?: string; nameAr?: string; nameFr?: string } | null | undefined,
  lang: Language,
): string {
  if (!service) return '';
  if (lang === 'ar') return service.nameAr || service.nameFr || '';
  if (lang === 'fr') return service.nameFr || service.nameAr || '';
  // English translations for default home repair services
  const slug = service.slug || '';
  if (slug.includes('climatiseur') || slug.includes('hvac')) return 'Air Conditioner Repair & Gas Refill';
  if (slug.includes('fuite') || slug.includes('plomberie')) return 'Plumbing & Water Leak Repair';
  if (slug.includes('electrique') || slug.includes('electricite')) return 'Emergency Electrical Fault Repair';
  if (slug.includes('machine') || slug.includes('electromenager')) return 'Washing Machine & Appliance Repair';
  return service.nameFr || service.nameAr || '';
}

export function formatCategoryName(
  category: { slug?: string; nameAr?: string; nameFr?: string } | null | undefined,
  lang: Language,
): string {
  if (!category) return '';
  if (lang === 'ar') return category.nameAr || category.nameFr || '';
  if (lang === 'fr') return category.nameFr || category.nameAr || '';
  const slug = category.slug || '';
  if (slug.includes('plomberie') || slug.includes('chauffage')) return 'Plumbing & Heating';
  if (slug.includes('electricite')) return 'Electrical Systems';
  if (slug.includes('climatisation') || slug.includes('froid')) return 'HVAC & Cooling';
  if (slug.includes('electromenager')) return 'Appliance Repair';
  return category.nameFr || category.nameAr || '';
}

export function formatCommuneName(
  commune: { nameAr?: string; nameFr?: string } | null | undefined,
  lang: Language,
): string {
  if (!commune) return '';
  if (lang === 'ar') return commune.nameAr || commune.nameFr || '';
  return commune.nameFr || commune.nameAr || '';
}

export function formatWilayaName(
  wilaya: { code?: number | string; nameAr?: string; nameFr?: string } | null | undefined,
  lang: Language,
): string {
  if (!wilaya) return lang === 'ar' ? 'الجزائر' : lang === 'fr' ? 'Algérie' : 'Algeria';
  if (lang === 'ar') return wilaya.nameAr || wilaya.nameFr || '';
  if (lang === 'en') {
    const codeSuffix = wilaya.code ? ` (${String(wilaya.code).padStart(2, '0')})` : '';
    return wilaya.nameFr ? `${wilaya.nameFr} Province${codeSuffix}` : wilaya.nameAr || '';
  }
  return wilaya.nameFr || wilaya.nameAr || '';
}

export function formatStatus(status: string | null | undefined, lang: Language): string {
  const t = translations[lang] || translations.ar;
  switch (status) {
    case 'OPEN':
      return t.statusSearching;
    case 'QUOTED':
      return t.statusQuoted;
    case 'ASSIGNED':
    case 'IN_PROGRESS':
      return t.statusAssigned;
    case 'COMPLETED':
      return t.statusCompleted;
    case 'CANCELLED':
      return t.statusCancelled;
    default:
      return status || '';
  }
}

export function formatUrgency(urgency: string | null | undefined, lang: Language): string {
  const t = translations[lang] || translations.ar;
  switch (urgency) {
    case 'EMERGENCY':
      return t.urgentToday;
    case 'TODAY':
    case 'STANDARD':
      return t.within24h;
    case 'THIS_WEEK':
      return t.thisWeek;
    default:
      return t.flexible;
  }
}

/**
 * Localizes dynamic intake question title across Arabic, French, and English.
 */
export function formatQuestionTitle(
  prop: { title?: string; title_ar?: string; title_fr?: string; title_en?: string } | null | undefined,
  key: string,
  lang: Language,
): string {
  if (lang === 'ar' && prop?.title_ar) return prop.title_ar;
  if (lang === 'en' && prop?.title_en) return prop.title_en;
  if (lang === 'fr' && (prop?.title_fr || prop?.title)) return prop?.title_fr || prop?.title || '';

  const keyLower = (key || '').toLowerCase();
  const QUESTION_TITLES: Record<string, Record<Language, string>> = {
    brand: {
      ar: 'العلامة التجارية',
      fr: "Marque de l'appareil",
      en: 'Appliance Brand',
    },
    issue_type: {
      ar: 'ما هو العطل أو نوع المشكل؟',
      fr: 'Quel est le problème ?',
      en: 'What is the issue?',
    },
    system_type: {
      ar: 'نوع المكيف',
      fr: 'Type de système',
      en: 'AC System Type',
    },
    capacity_btu: {
      ar: 'سعة المكيف (إن عُرفت)',
      fr: 'Capacité en BTU (si connue)',
      en: 'Cooling Capacity in BTU (if known)',
    },
    location_in_home: {
      ar: 'مكان التدخل في المنزل',
      fr: "Où se situe l'intervention ?",
      en: 'Location in Home',
    },
    water_cut_off: {
      ar: 'هل تمكنت من قطع المحبس الرئيسي للمياه؟',
      fr: "Avez-vous réussi à couper l'eau principale ?",
      en: 'Have you turned off the main water valve?',
    },
    power_cut_off: {
      ar: 'هل تم فصل القاطع الكهربائي الرئيسي؟',
      fr: 'Le disjoncteur principal est-il coupé ?',
      en: 'Is the main electrical breaker turned off?',
    },
    appliance_type: {
      ar: 'نوع الجهاز الكهرومنـزلي',
      fr: "Type d'appareil",
      en: 'Appliance Type',
    },
    issue_description: {
      ar: 'وصف المشكل',
      fr: 'Description du problème',
      en: 'Issue Description',
    },
    housing_type: {
      ar: 'نوع السكن',
      fr: 'Type de logement',
      en: 'Housing Type',
    },
    urgency: {
      ar: 'درجة الاستعجال',
      fr: "Degré d'urgence",
      en: 'Urgency Level',
    },
  };

  if (QUESTION_TITLES[keyLower]) {
    return QUESTION_TITLES[keyLower][lang];
  }

  if (lang === 'ar' && prop?.title_ar) return prop.title_ar;
  if (lang === 'fr' && prop?.title) return prop.title;
  return prop?.title || prop?.title_ar || key.replace(/_/g, ' ');
}

/**
 * Localizes intake questionnaire option values into natural copy in Arabic, French, or English.
 */
export function formatQuestionOption(key: string, optionVal: unknown, lang: Language): string {
  if (optionVal === null || optionVal === undefined) return '';

  if (typeof optionVal === 'boolean' || optionVal === 'true' || optionVal === 'false') {
    const isTrue = optionVal === true || optionVal === 'true';
    if (isTrue) {
      return lang === 'ar' ? 'نعم' : lang === 'fr' ? 'Oui' : 'Yes';
    }
    return lang === 'ar' ? 'لا' : lang === 'fr' ? 'Non' : 'No';
  }

  const strVal = String(optionVal).trim();
  const upperVal = strVal.toUpperCase();

  const OPTION_TRANSLATIONS: Record<string, Record<Language, string>> = {
    // HVAC System Types
    SPLIT_WALL: { ar: 'مكيف جداري عادي (سبليت)', fr: 'Climatiseur Split Mural', en: 'Split Wall AC' },
    MULTI_SPLIT: { ar: 'متعدد الوحدات (Multi-Split)', fr: 'Multi-Split', en: 'Multi-Split AC' },
    ARMOIRE: { ar: 'مكيف عمودي (خزانة)', fr: 'Armoire de climatisation', en: 'Floor-Standing / Cabinet AC' },
    CENTRAL_HVAC: { ar: 'تكييف مركزي / دكت', fr: 'Système Centralisé / Gainable', en: 'Central / Ducted HVAC' },
    COLD_ROOM: { ar: 'غرفة تبريد', fr: 'Chambre froide', en: 'Cold Room / Walk-in Cooler' },

    // HVAC Issues
    GAS_REFILL: { ar: 'شحن غاز التبريد (R410A / R22)', fr: 'Recharge de Gaz (R410A / R22)', en: 'Gas Refill (R410A / R22)' },
    NOT_COOLING: { ar: 'لا يخرج هواء بارد', fr: "Ne souffle pas d'air froid", en: 'Not blowing cold air' },
    WATER_LEAK: { ar: 'تسرب ماء في الداخل', fr: "Fuite d'eau intérieure", en: 'Indoor water leak' },
    NO_POWER: { ar: 'الجهاز لا يشتغل تماماً', fr: "L'appareil ne s'allume pas", en: "No power / Won't turn on" },
    INSTALLATION: {
      ar: key === 'location_in_home' || key === 'issue_type' ? 'تركيب جديد' : 'تركيب جهاز جديد',
      fr: "Installation d'un nouvel appareil",
      en: 'New unit installation',
    },
    RELOCATION: { ar: 'تفكيك ونقل المكيف', fr: 'Démontage et déplacement', en: 'Dismantling & Relocation' },
    ANNUAL_MAINTENANCE: { ar: 'تنظيف وصيانة موسمية', fr: 'Nettoyage et entretien saisonnier', en: 'Seasonal cleaning & servicing' },

    // Capacity BTU
    UNKNOWN: { ar: 'لا أعلم', fr: 'Je ne sais pas', en: "Don't know / Not sure" },
    '9000_BTU': { ar: '9 000 BTU', fr: '9 000 BTU', en: '9,000 BTU' },
    '12000_BTU': { ar: '12 000 BTU', fr: '12 000 BTU', en: '12,000 BTU' },
    '18000_BTU': { ar: '18 000 BTU', fr: '18 000 BTU', en: '18,000 BTU' },
    '24000_BTU': { ar: '24 000 BTU', fr: '24 000 BTU', en: '24,000 BTU' },

    // Brands
    CONDOR: { ar: 'كوندور (Condor)', fr: 'Condor', en: 'Condor' },
    LG: { ar: 'إل جي (LG)', fr: 'LG', en: 'LG' },
    MEDIA: { ar: 'ميديا (Midea)', fr: 'Midea / Media', en: 'Midea' },
    MIDEA: { ar: 'ميديا (Midea)', fr: 'Midea', en: 'Midea' },
    SAMSUNG: { ar: 'سامسونج (Samsung)', fr: 'Samsung', en: 'Samsung' },
    BEKO: { ar: 'بيكو (Beko)', fr: 'Beko', en: 'Beko' },
    TCL: { ar: 'تي سي إل (TCL)', fr: 'TCL', en: 'TCL' },
    ENIEM: { ar: 'إينيام (ENIEM)', fr: 'ENIEM', en: 'ENIEM' },
    WHIRLPOOL: { ar: 'ويرلبول (Whirlpool)', fr: 'Whirlpool', en: 'Whirlpool' },
    BRANDT: { ar: 'براندت (Brandt)', fr: 'Brandt', en: 'Brandt' },
    OTHER: { ar: 'أخرى / علامة أخرى', fr: 'Autre', en: 'Other' },

    // Plumbing
    LEAK: { ar: 'تسرب مياه', fr: "Fuite d'eau", en: 'Water Leak' },
    CLOG: { ar: 'انسداد مجاري / قنوات', fr: 'Canalisation bouchée', en: 'Clogged Drain / Pipe' },
    WATER_HEATER: { ar: 'عطل سخان ماء / غلاية', fr: 'Panne Chauffe-eau / Chaudière', en: 'Water Heater / Boiler Issue' },
    WATER_PUMP: { ar: 'عطل مضخة مياه / ماطور', fr: 'Panne Moteur / Pompe à eau', en: 'Water Pump / Motor Issue' },
    KITCHEN: { ar: 'المطبخ', fr: 'Cuisine', en: 'Kitchen' },
    BATHROOM: { ar: 'الحمام', fr: 'Salle de bain', en: 'Bathroom' },
    TOILET: { ar: 'المرحاض (WC)', fr: 'Toilettes / WC', en: 'Toilet / Restroom' },
    ROOF_TERRACE: { ar: 'السطح / السقف', fr: 'Terrasse / Toiture', en: 'Rooftop / Terrace' },
    WATER_TANK_SURFACE: { ar: 'خزان مياه / ماجن', fr: 'Bâche à eau / Citerne', en: 'Water Tank / Cistern' },

    // Electrical
    SHORT_CIRCUIT: { ar: 'ماس كهربائي / انقطاع عام', fr: 'Court-circuit / Coupure générale', en: 'Short Circuit / Total Outage' },
    PANEL_BOARD: { ar: 'لوحة القواطع الرئيسية / ديجونكتور', fr: 'Tableau électrique / Disjoncteur', en: 'Electrical Panel / Main Breaker' },
    SOCKET_LIGHT: { ar: 'مآخذ أو مفاتيح إضاءة', fr: 'Prises ou interrupteurs', en: 'Outlets, Switches or Lighting' },
    WIRING: { ar: 'تمديد أسلاك أو خط جديد', fr: 'Installation nouvelle ligne', en: 'New Line Wiring / Cable Extension' },
    APPLIANCE_TRIP: { ar: 'جهاز كهربائي يسقط القاطع', fr: 'Appareil fait sauter le courant', en: 'Appliance Tripping Breaker' },

    // Appliance
    WASHING_MACHINE: { ar: 'غسالة ملابس', fr: 'Lave-linge / Machine à laver', en: 'Washing Machine' },
    REFRIGERATOR: { ar: 'ثلاجة', fr: 'Réfrigérateur', en: 'Refrigerator' },
    FREEZER: { ar: 'مجمد (Frigo congélateur)', fr: 'Congélateur', en: 'Freezer' },
    OVEN_STOVE: { ar: 'فرن أو طباخة', fr: 'Cuisinière / Four', en: 'Oven / Stove / Cooker' },
    DISHWASHER: { ar: 'غسالة أواني', fr: 'Lave-vaisselle', en: 'Dishwasher' },
    MICROWAVE: { ar: 'ميكروويف', fr: 'Micro-ondes', en: 'Microwave' },
    TEMP_ISSUE: { ar: 'لا يبرد أو لا يسخن جيداً', fr: 'Ne refroidit / ne chauffe pas', en: 'Not cooling or heating properly' },
    DRAIN_SPIN_ISSUE: { ar: 'مشكل في العصر أو تصريف الماء', fr: 'Problème essorage / vidange', en: 'Draining or spinning issue' },
    STRANGE_NOISE: { ar: 'صوت غير طبيعي أو اهتزاز', fr: 'Bruit anormal ou vibrations', en: 'Unusual noise or vibration' },
    ERROR_CODE: { ar: 'رمز خطأ / بطاقة إلكترونية', fr: 'Code erreur / carte électronique', en: 'Error code / control board' },
  };

  if (OPTION_TRANSLATIONS[upperVal]) {
    return OPTION_TRANSLATIONS[upperVal][lang];
  }

  return strVal.replace(/_/g, ' ');
}
