export type Language = 'ar' | 'fr' | 'en';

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
    explore: 'استكشف الخدمات',
    joinPro: 'انضم كحرفي',
    login: 'تسجيل الدخول',
    signup: 'إنشاء حساب',
    proPortal: 'بوابة الحرفيين',
    clientPhoneMasked: 'رقم هاتفك محمي ولا يظهر إلا عند قبول العرض',
    selectCommune: 'اختر البلدية',
    allCommunes: 'كل البلديات',

    voiceMemoLabel: 'تسجيل صوتي بالدارجة (اختياري - حتى 30 ثانية)',
    voiceMemoHelp: 'اشرح المشكل بصوتك كما تشرح للحرفي وجه لوجه',
    recordVoice: 'سجل رسالة صوتية',
    stopRecording: 'إيقاف التسجيل',
    recordingActive: 'جاري التسجيل...',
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

    proLeadsSub: 'فرص عمل حقيقية قريبة منك. اختر الطلب وقدم عرضك.',
    distanceKm: 'يبعد عنك',
    quotePriceLabel: 'السعر المقترح (دج)',
    quoteDurationLabel: 'مدة الإنجاز التقديرية',
    quoteNoteLabel: 'ملاحظة أو رسالة للزبون',
    confirmQuote: 'تأكيد العرض وخصم 10 نقاط',
    quoteSubmittedSuccess: 'تم إرسال عرض السعر للزبون بنجاح!',
    quotesReceived: 'العروض المستلمة',
    walletBalance: 'رصيد المحفظة',
    points: 'نقطة',
    rechargeWallet: 'شحن الرصيد',
    baridimobTitle: 'شحن عبر بريدي موب (BaridiMob)',
    chargilyTitle: 'شحن فوري بالبطاقة الذهبية / CIB',

    typingIndicator: 'الحرفي يكتب الآن...',
    messagePlaceholder: 'اكتب رسالتك هنا...',
    sendMsg: 'إرسال',
    acceptQuote: 'قبول هذا العرض وإظهار رقم الهاتف',

    // Role, Profile & Customer Dashboard
    profileTitle: 'الملف الشخصي',
    personalInfo: 'المعلومات الشخصية',
    security: 'الأمان وكلمة المرور',
    accountType: 'نوع الحساب',
    roleCustomer: 'زبون',
    rolePro: 'حرفي معتمد',
    roleAdmin: 'مسؤول المنصة',
    saveChanges: 'حفظ التعديلات',
    profileUpdated: 'تم تحديث البيانات بنجاح!',
    changePassword: 'تغيير كلمة المرور',
    currentPassword: 'كلمة المرور الحالية',
    newPassword: 'كلمة المرور الجديدة',
    confirmPassword: 'تأكيد كلمة المرور',
    passwordUpdated: 'تم تغيير كلمة المرور بنجاح!',
    logout: 'تسجيل الخروج',
    myRequests: 'طلباتي',
    activeRequests: 'طلبات الصيانة والتدخل',
    noRequestsYet: 'ليس لديك أي طلبات حالياً',
    noRequestsSub: 'تحتاج تصليح مكيف، ترصيص أو كهرباء؟ انشر طلبك مجاناً وتلقى عروض الأسعار.',
    postNewRequest: 'طلب خدمة جديدة',
    quotesReceivedCount: 'عروض الأسعار المستلمة',
    viewQuotesAndTrack: 'متابعة الطلب والعروض',
    changePhoto: 'تغيير الصورة',
    preferredLanguage: 'لغة الواجهة المفضلة',
    quickServices: 'طلب تدخل سريع',

    // Extra Localized UI Strings
    chantiers: 'فرص العمل',
    servicesAndCoverage: 'إعدادات الخدمات والنطاق',
    adminPortal: 'لوحة التحكم الإدارية',
    installApp: 'تثبيت التطبيق',
    clientLeadsBoard: 'لوحة طلبات الزبائن',
    adminPanel: 'لوحة الإدارة',
    footerPrivacy: 'سياسة الخصوصية',
    footerSupport: 'اتصل بالدعم',
    home: 'الرئيسية',
    verified: 'معتمد',
    dzdCurrency: 'دج',
    chosenQuote: 'العرض المقبول',
    chat: 'محادثة',
    waitingForQuotes: 'في انتظار عروض الحرفيين المعتمدين...',
    writeReview: 'كتابة تقييم',
    cancel: 'إلغاء',
    no: 'لا',
    next: 'التالي',
    back: 'السابق',
    orderNumber: 'رقم الطلب:',
    orderStatus: 'الحالة:',
    trackOrderBtn: '🔍 متابعة الطلب وعروض الأسعار',
    returnHome: 'العودة للرئيسية',
    of: 'من',
    photosLabel: 'صور العطل أو الجهاز (اختياري - حتى 3 صور)',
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
    transferredAmount: 'المبلغ المحول (دج)',
    transactionRef: 'رقم المعاملة / Référence',
    slipUploadPrompt: 'اضغط لرفع صورة الوصل أو PDF',
    sendSlipBtn: 'إرسال الوصل للتحقق',

    // Multi-conversation Chat & Pre-offer Negotiation
    messagesNav: 'الرسائل',
    chatInboxTitle: 'المحادثات والرسائل',
    chatSearchPlaceholder: 'ابحث بالاسم أو الخدمة أو البلدية...',
    chatFilterAll: 'الكل',
    chatFilterUnread: 'غير مقروءة',
    chatFilterNegotiating: 'قيد التفاوض',
    chatFilterOfferSent: 'عرض مرسل',
    chatFilterAccepted: 'مقبول',
    chatFilterDeclined: 'مرفوض',
    chatNoConversations: 'لا توجد محادثات بعد',
    chatNoConversationsPro: 'اضغط على "مراسلة الزبون" في أي طلب متاح لإرسال الرسالة الأولى وبدء التفاوض.',
    chatNoConversationsCustomer: 'تظهر المحادثات هنا تلقائياً فور أن يرسل لك الحرفي الرسالة الأولى.',
    chatSelectPromptTitle: 'اختر محادثة',
    chatSelectPromptSub: 'اختر أحد الزبائن أو الحرفيين من القائمة للاطلاع على الرسائل ومتابعة التفاوض.',
    chatAnonymousClient: 'زبون اقضيلي',
    chatMessageClient: 'مراسلة الزبون',
    chatContinueChat: 'فتح المحادثة',
    chatMakeInitialOffer: 'إرسال عرض أولي',
    chatInitialOfferTitle: 'إرسال عرض سعر أولي',
    chatOfferPendingCustomer: 'في انتظار رد الزبون على العرض',
    chatOfferAcceptedBadge: 'عرض مقبول',
    chatOfferDeclinedBadge: 'عرض مرفوض',
    chatOfferPreBadge: 'قبل العرض',
    chatWaitingFirstMsg: 'في انتظار الرسالة الأولى من الحرفي',
    chatDeclinedLockedPro: 'تم رفض العرض من طرف الزبون. لا يمكنك إرسال رسائل إضافية في هذه المحادثة.',
    chatDeclinedLockedCustomer: 'تم رفض هذا العرض. أصبحت المحادثة للقراءة فقط.',
    chatClosedLocked: 'تم إغلاق هذا الطلب. المحادثة للقراءة فقط.',
    chatDeclineOffer: 'رفض العرض',
    chatDeclineConfirm: 'هل أنت متأكد من رفض هذا العرض؟ لن يتمكن الحرفي من إرسال رسائل أخرى بعد الرفض.',
    chatAcceptOffer: 'قبول العرض',
    chatAcceptConfirm: 'هل أنت متأكد من قبول هذا العرض وكشف أرقام التواصل؟',
    chatPhotoLabel: 'صورة',
    chatVoiceLabel: 'تسجيل صوتي',
    chatAttachPhoto: 'إرفاق صورة',
    chatRecordVoice: 'تسجيل صوتي',
    chatStopVoice: 'إيقاف التسجيل',
    chatDiscardVoice: 'حذف التسجيل',
    chatUploadingMedia: 'جاري رفع الملف...',
    chatSafetyPreAccept: 'رقم الهاتف والعنوان الدقيق مخفيان حتى قبول العرض. لا تشارك رقمك داخل الصور أو التسجيلات الصوتية قبل الاتفاق.',
    chatSafetyAccepted: 'تم قبول العرض وكشف بيانات الاتصال. أبقِ تفاصيل الموعد والسعر المتفق عليه واضحة في المحادثة.',
    chatTabNewLeads: 'طلبات جديدة',
    chatTabMyQuotes: 'عروضي ومحادثاتي',
    chatNoQuotesYet: 'لم ترسل أي عروض بعد',
    chatBrowseLeads: 'تصفح الطلبات المتاحة',
    chatViewDetails: 'تفاصيل الطلب',
    chatBackToInbox: 'العودة للرسائل',
    chatAllCount: 'محادثة',

    // Email Verification & OTP
    verifyEmailTitle: 'تأكيد البريد الإلكتروني',
    verifyEmailSubtitle: 'أدخل رمز التحقق المكون من 6 أرقام الذي أرسلناه إلى بريدك الإلكتروني.',
    verifyEmailTargetLabel: 'تم إرسال الرمز إلى:',
    verifyEmailMissingEmail: 'أدخل بريدك الإلكتروني المسجل ثم رمز التحقق المكون من 6 أرقام.',
    verifyEmailInputLabel: 'البريد الإلكتروني',
    verifyEmailSendFailedWarning: 'تم إنشاء حسابك، لكن تعذر إرسال بريد التحقق الآن. اضغط على إعادة الإرسال بعد قليل.',
    verifyEmailCodeLabel: 'رمز التحقق (6 أرقام)',
    verifyEmailCodeAriaLabel: 'رمز التحقق المكون من 6 أرقام',
    verifyEmailSubmit: 'تأكيد البريد الإلكتروني',
    verifyEmailVerifying: 'جاري التحقق...',
    verifyEmailSuccessTitle: 'تم تأكيد بريدك الإلكتروني بنجاح!',
    verifyEmailSuccessDesc: 'حسابك جاهز الآن بالكامل. جاري تحويلك...',
    verifyEmailAlreadyTitle: 'بريدك الإلكتروني مؤكد بالفعل',
    verifyEmailAlreadyDesc: 'يمكنك متابعة استخدام جميع ميزات اقضيلي.',
    verifyEmailContinueBtn: 'المتابعة',
    verifyEmailResendBtn: 'إعادة إرسال الرمز',
    verifyEmailResending: 'جاري الإرسال...',
    verifyEmailResendCountdown: 'إعادة الإرسال بعد {seconds} ثا',
    verifyEmailResendSuccess: 'تم إرسال رمز تحقق جديد إلى بريدك الإلكتروني.',
    verifyEmailResendFailed: 'تعذر إرسال رمز التحقق الآن. حاول مرة أخرى لاحقاً.',
    verifyEmailSkipLater: 'التأكيد لاحقاً',
    verifyEmailBackToLogin: 'العودة لتسجيل الدخول',
    verifyEmailCheckSpam: 'لم تجد الرسالة؟ تحقق من مجلد الرسائل غير المرغوب فيها (Spam).',

    // OTP & Rate-Limit Errors
    otpRequiredError: 'يرجى إدخال رمز التحقق المكون من 6 أرقام كاملاً.',
    otpInvalidError: 'رمز التحقق غير صحيح.',
    otpInvalidWithAttempts: 'رمز التحقق غير صحيح. المحاولات المتبقية: {attempts}.',
    otpExpiredError: 'انتهت صلاحية رمز التحقق. يرجى طلب رمز جديد.',
    otpUsedError: 'تم استخدام هذا الرمز مسبقاً. يرجى طلب رمز جديد.',
    otpLockedError: 'تم قفل الرمز بسبب كثرة المحاولات الخاطئة. يرجى طلب رمز جديد.',
    otpCooldownError: 'يرجى الانتظار {seconds} ثانية قبل إعادة إرسال الرمز.',
    otpHourlyLimitError: 'بلغت الحد الأقصى لإرسال الرموز في هذه الساعة. حاول بعد {seconds} ثانية.',
    otpDailyLimitError: 'بلغت الحد اليومي لإرسال رموز التحقق. يرجى المحاولة غداً.',
    otpGenericError: 'حدث خطأ أثناء التحقق من الرمز. يرجى المحاولة مجدداً.',

    // Unverified Email Banner & Soft Gate
    emailVerifyBannerTitle: 'يرجى تأكيد بريدك الإلكتروني',
    emailVerifyBannerDesc: 'أكّد بريدك الإلكتروني لحماية حسابك ونشر الطلبات أو إرسال عروض الأسعار.',
    emailVerifyBannerCta: 'تأكيد الآن',
    emailNotVerifiedAction: 'يرجى تأكيد بريدك الإلكتروني قبل المتابعة.',
    emailNotVerifiedCta: 'تأكيد البريد الإلكتروني',

    // Forgot & Reset Password (OTP + Legacy Link)
    forgotPasswordTitle: 'استعادة كلمة المرور',
    forgotPasswordDesc: 'أدخل بريدك الإلكتروني المسجل وسنرسل لك رمز تحقق مكوناً من 6 أرقام لإعادة تعيين كلمة المرور.',
    forgotPasswordSendBtn: 'إرسال رمز التحقق',
    forgotPasswordSuccess: 'إذا كان البريد الإلكتروني مسجلاً لدينا، فقد تم إرسال رمز تحقق مكون من 6 أرقام إليه.',
    forgotPasswordGoToReset: 'أدخل رمز التحقق الآن',
    forgotPasswordInvalidEmail: 'يرجى إدخال بريد إلكتروني صحيح.',
    forgotPasswordError: 'تعذر إرسال رمز الاستعادة. يرجى المحاولة مجدداً.',
    resetPasswordTitle: 'إعادة تعيين كلمة المرور',
    resetPasswordOtpSubtitle: 'أدخل بريدك الإلكتروني والرمز المكون من 6 أرقام مع كلمة المرور الجديدة.',
    resetPasswordLinkSubtitle: 'اختر كلمة مرور جديدة وآمنة لحسابك.',
    resetPasswordNewLabel: 'كلمة المرور الجديدة',
    resetPasswordConfirmLabel: 'تأكيد كلمة المرور',
    resetPasswordSubmit: 'تأكيد وتحديث كلمة المرور',
    resetPasswordSuccess: 'تم تحديث كلمة المرور بنجاح! جاري تحويلك لتسجيل الدخول...',
    resetPasswordRequestNewCode: 'طلب رمز جديد',
    resetPasswordNewCodeSent: 'إذا كان البريد مسجلاً لدينا، فقد تم إرسال رمز جديد إليه.',
    resetPasswordMissingToken: 'رابط الاستعادة مفقود أو غير صالح.',
    resetPasswordMinLength: 'كلمة المرور يجب أن لا تقل عن 8 أحرف.',
    resetPasswordMismatch: 'كلمتا المرور غير متطابقتين.',
    resetPasswordFailed: 'فشل إعادة تعيين كلمة المرور.',
    togglePasswordAria: 'إظهار أو إخفاء كلمة المرور',
  },
  fr: {
    brand: 'Eqdili',
    explore: 'Explorer les services',
    joinPro: 'Devenir artisan',
    login: 'Connexion',
    signup: 'Inscription',
    proPortal: 'Espace Artisan',
    clientPhoneMasked: 'Votre numéro est protégé et révélé uniquement après acceptation du devis',
    selectCommune: 'Sélectionner la commune',
    allCommunes: 'Toutes les communes',

    voiceMemoLabel: 'Mémo vocal en Darija (optionnel - max 30s)',
    voiceMemoHelp: 'Expliquez la panne avec votre voix comme à l’atelier',
    recordVoice: 'Enregistrer un mémo',
    stopRecording: 'Arrêter l’enregistrement',
    recordingActive: 'Enregistrement en cours...',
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

    proLeadsSub: 'Chantiers et dépannages vérifiés dans votre secteur. Envoyez votre proposition.',
    distanceKm: 'Distance',
    quotePriceLabel: 'Prix proposé (DZD)',
    quoteDurationLabel: 'Durée estimée des travaux',
    quoteNoteLabel: 'Message ou conditions pour le client',
    confirmQuote: 'Confirmer et débiter 10 crédits',
    quoteSubmittedSuccess: 'Votre devis a été transmis au client avec succès !',
    quotesReceived: 'Devis reçus',
    walletBalance: 'Solde crédits',
    points: 'points',
    rechargeWallet: 'Recharger',
    baridimobTitle: 'Virement BaridiMob & CCP',
    chargilyTitle: 'Paiement sécurisé Carte Edahabia / CIB',

    typingIndicator: 'L’artisan est en train d’écrire...',
    messagePlaceholder: 'Écrivez votre message...',
    sendMsg: 'Envoyer',
    acceptQuote: 'Accepter ce devis et révéler le téléphone',

    // Role, Profile & Customer Dashboard
    profileTitle: 'Mon Profil',
    personalInfo: 'Informations personnelles',
    security: 'Sécurité & Mot de passe',
    accountType: 'Type de compte',
    roleCustomer: 'Client',
    rolePro: 'Artisan Vérifié',
    roleAdmin: 'Administrateur',
    saveChanges: 'Enregistrer les modifications',
    profileUpdated: 'Profil mis à jour avec succès !',
    changePassword: 'Changer le mot de passe',
    currentPassword: 'Mot de passe actuel',
    newPassword: 'Nouveau mot de passe',
    confirmPassword: 'Confirmer le nouveau mot de passe',
    passwordUpdated: 'Mot de passe mis à jour avec succès !',
    logout: 'Déconnexion',
    myRequests: 'Mes demandes',
    activeRequests: 'Vos demandes d’intervention',
    noRequestsYet: 'Aucune demande pour le moment',
    noRequestsSub: 'Besoin d’une réparation de clim, d’une fuite d’eau ou d’un électricien ?',
    postNewRequest: 'Nouvelle demande',
    quotesReceivedCount: 'Devis reçus',
    viewQuotesAndTrack: 'Voir les devis & Suivre',
    changePhoto: 'Changer la photo',
    preferredLanguage: 'Langue d’affichage préférée',
    quickServices: 'Demande rapide par catégorie',

    // Extra Localized UI Strings
    chantiers: 'Chantiers',
    servicesAndCoverage: 'Services & Rayon',
    adminPortal: 'Administration',
    installApp: 'Installer l’application',
    clientLeadsBoard: 'Chantiers clients',
    adminPanel: 'Administration',
    footerPrivacy: 'Confidentialité',
    footerSupport: 'Support',
    home: 'Accueil',
    verified: 'Vérifié',
    dzdCurrency: 'DZD',
    chosenQuote: 'Devis Choisi',
    chat: 'Chat',
    waitingForQuotes: 'En attente de devis d’artisans qualifiés...',
    writeReview: 'Laisser un avis',
    cancel: 'Annuler',
    no: 'Non',
    next: 'Suivant',
    back: 'Retour',
    orderNumber: 'N° Demande :',
    orderStatus: 'Statut :',
    trackOrderBtn: '🔍 Suivre la demande & voir les devis',
    returnHome: 'Retour à l’accueil',
    of: 'sur',
    photosLabel: 'Photos de la panne (optionnel - max 3)',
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
    transferredAmount: 'Montant viré (DZD)',
    transactionRef: 'N° de Transaction',
    slipUploadPrompt: 'Cliquez pour téléverser le reçu (JPG, PNG, PDF)',
    sendSlipBtn: 'Envoyer le reçu pour validation',

    // Multi-conversation Chat & Pre-offer Negotiation
    messagesNav: 'Messages',
    chatInboxTitle: 'Messagerie',
    chatSearchPlaceholder: 'Rechercher par nom, service ou commune...',
    chatFilterAll: 'Tout',
    chatFilterUnread: 'Non lus',
    chatFilterNegotiating: 'Négociation',
    chatFilterOfferSent: 'Offre envoyée',
    chatFilterAccepted: 'Acceptée',
    chatFilterDeclined: 'Refusée',
    chatNoConversations: 'Aucune conversation pour le moment',
    chatNoConversationsPro: 'Cliquez sur « Contacter le client » sur une demande pour envoyer le premier message.',
    chatNoConversationsCustomer: 'Les conversations apparaissent automatiquement dès qu’un artisan envoie son premier message.',
    chatSelectPromptTitle: 'Sélectionnez une conversation',
    chatSelectPromptSub: 'Choisissez un client ou un artisan dans la liste pour afficher les messages.',
    chatAnonymousClient: 'Client Eqdili',
    chatMessageClient: 'Contacter le client',
    chatContinueChat: 'Ouvrir le chat',
    chatMakeInitialOffer: 'Faire une offre',
    chatInitialOfferTitle: 'Envoyer une offre initiale',
    chatOfferPendingCustomer: 'En attente de la décision du client',
    chatOfferAcceptedBadge: 'Offre acceptée',
    chatOfferDeclinedBadge: 'Offre refusée',
    chatOfferPreBadge: 'Avant offre',
    chatWaitingFirstMsg: 'En attente du premier message de l’artisan',
    chatDeclinedLockedPro: 'Offre refusée par le client. Vous ne pouvez plus envoyer de messages dans cette discussion.',
    chatDeclinedLockedCustomer: 'Cette offre a été refusée. La conversation est en lecture seule.',
    chatClosedLocked: 'Cette demande est clôturée. Conversation en lecture seule.',
    chatDeclineOffer: 'Refuser l’offre',
    chatDeclineConfirm: 'Refuser cette offre ? L’artisan ne pourra plus vous envoyer de messages.',
    chatAcceptOffer: 'Accepter l’offre',
    chatAcceptConfirm: 'Accepter ce devis et débloquer les coordonnées directes ?',
    chatPhotoLabel: 'Photo',
    chatVoiceLabel: 'Mémo vocal',
    chatAttachPhoto: 'Joindre une photo',
    chatRecordVoice: 'Mémo vocal',
    chatStopVoice: 'Arrêter',
    chatDiscardVoice: 'Supprimer',
    chatUploadingMedia: 'Envoi du fichier...',
    chatSafetyPreAccept: 'Numéro et adresse exacte restent masqués jusqu’à acceptation. Évitez de montrer votre numéro dans une photo ou un audio avant accord.',
    chatSafetyAccepted: 'Devis accepté et contacts débloqués. Gardez le détail du rendez-vous et du prix clair dans le chat.',
    chatTabNewLeads: 'Nouvelles demandes',
    chatTabMyQuotes: 'Mes devis & chats',
    chatNoQuotesYet: 'Aucun devis envoyé pour le moment',
    chatBrowseLeads: 'Voir les demandes',
    chatViewDetails: 'Détails',
    chatBackToInbox: 'Retour aux messages',
    chatAllCount: 'conversations',

    // Email Verification & OTP
    verifyEmailTitle: 'Vérifier votre e-mail',
    verifyEmailSubtitle: 'Saisissez le code à 6 chiffres envoyé à votre adresse e-mail.',
    verifyEmailTargetLabel: 'Code envoyé à :',
    verifyEmailMissingEmail: 'Saisissez votre adresse e-mail ainsi que le code à 6 chiffres.',
    verifyEmailInputLabel: 'Adresse e-mail',
    verifyEmailSendFailedWarning: 'Votre compte est créé, mais l’e-mail de vérification n’a pas pu être envoyé. Cliquez sur renvoyer dans un instant.',
    verifyEmailCodeLabel: 'Code de vérification (6 chiffres)',
    verifyEmailCodeAriaLabel: 'Code de vérification à 6 chiffres',
    verifyEmailSubmit: 'Vérifier l’e-mail',
    verifyEmailVerifying: 'Vérification...',
    verifyEmailSuccessTitle: 'Votre e-mail est vérifié !',
    verifyEmailSuccessDesc: 'Votre compte est entièrement prêt. Redirection en cours...',
    verifyEmailAlreadyTitle: 'Adresse e-mail déjà vérifiée',
    verifyEmailAlreadyDesc: 'Vous pouvez continuer à utiliser toutes les fonctionnalités d’Eqdili.',
    verifyEmailContinueBtn: 'Continuer',
    verifyEmailResendBtn: 'Renvoyer le code',
    verifyEmailResending: 'Envoi en cours...',
    verifyEmailResendCountdown: 'Renvoyer dans {seconds} s',
    verifyEmailResendSuccess: 'Un nouveau code de vérification a été envoyé à votre e-mail.',
    verifyEmailResendFailed: 'Impossible d’envoyer le code pour le moment. Réessayez plus tard.',
    verifyEmailSkipLater: 'Vérifier plus tard',
    verifyEmailBackToLogin: 'Retour à la connexion',
    verifyEmailCheckSpam: 'Vous ne trouvez pas l’e-mail ? Vérifiez vos courriers indésirables (Spam).',

    // OTP & Rate-Limit Errors
    otpRequiredError: 'Veuillez saisir les 6 chiffres du code de vérification.',
    otpInvalidError: 'Code de vérification invalide.',
    otpInvalidWithAttempts: 'Code invalide. Tentatives restantes : {attempts}.',
    otpExpiredError: 'Ce code a expiré. Veuillez demander un nouveau code.',
    otpUsedError: 'Ce code a déjà été utilisé. Veuillez en demander un nouveau.',
    otpLockedError: 'Trop de tentatives échouées. Ce code est verrouillé, demandez-en un nouveau.',
    otpCooldownError: 'Veuillez patienter {seconds} s avant de renvoyer un code.',
    otpHourlyLimitError: 'Limite horaire d’envois atteinte. Réessayez dans {seconds} s.',
    otpDailyLimitError: 'Limite quotidienne d’envois atteinte. Réessayez demain.',
    otpGenericError: 'Erreur lors de la vérification du code. Veuillez réessayer.',

    // Unverified Email Banner & Soft Gate
    emailVerifyBannerTitle: 'Vérifiez votre adresse e-mail',
    emailVerifyBannerDesc: 'Confirmez votre e-mail pour sécuriser votre compte et publier des demandes ou envoyer des devis.',
    emailVerifyBannerCta: 'Vérifier maintenant',
    emailNotVerifiedAction: 'Veuillez vérifier votre adresse e-mail avant de continuer.',
    emailNotVerifiedCta: 'Vérifier mon e-mail',

    // Forgot & Reset Password (OTP + Legacy Link)
    forgotPasswordTitle: 'Réinitialiser le mot de passe',
    forgotPasswordDesc: 'Entrez votre e-mail enregistré pour recevoir un code de vérification à 6 chiffres.',
    forgotPasswordSendBtn: 'Envoyer le code',
    forgotPasswordSuccess: 'Si cette adresse e-mail est enregistrée, un code de vérification à 6 chiffres lui a été envoyé.',
    forgotPasswordGoToReset: 'Saisir le code maintenant',
    forgotPasswordInvalidEmail: 'Veuillez saisir une adresse e-mail valide.',
    forgotPasswordError: 'Impossible d’envoyer le code de réinitialisation. Veuillez réessayer.',
    resetPasswordTitle: 'Réinitialiser le mot de passe',
    resetPasswordOtpSubtitle: 'Saisissez votre e-mail, le code à 6 chiffres reçu et votre nouveau mot de passe.',
    resetPasswordLinkSubtitle: 'Choisissez un nouveau mot de passe sécurisé pour votre compte.',
    resetPasswordNewLabel: 'Nouveau mot de passe',
    resetPasswordConfirmLabel: 'Confirmer le mot de passe',
    resetPasswordSubmit: 'Valider le mot de passe',
    resetPasswordSuccess: 'Mot de passe mis à jour avec succès ! Redirection vers la connexion...',
    resetPasswordRequestNewCode: 'Demander un nouveau code',
    resetPasswordNewCodeSent: 'Si cet e-mail est enregistré, un nouveau code lui a été envoyé.',
    resetPasswordMissingToken: 'Le lien de réinitialisation est manquant ou invalide.',
    resetPasswordMinLength: 'Le mot de passe doit contenir au moins 8 caractères.',
    resetPasswordMismatch: 'Les mots de passe ne correspondent pas.',
    resetPasswordFailed: 'Échec de la réinitialisation du mot de passe.',
    togglePasswordAria: 'Afficher ou masquer le mot de passe',
  },
  en: {
    brand: 'Eqdili',
    explore: 'Explore Services',
    joinPro: 'Become a Pro Artisan',
    login: 'Sign In',
    signup: 'Create Account',
    proPortal: 'Pro Portal',
    clientPhoneMasked: 'Your phone number is protected and only revealed once you accept a quote',
    selectCommune: 'Select commune',
    allCommunes: 'All Communes',

    voiceMemoLabel: 'Voice memo in Darija (optional - max 30s)',
    voiceMemoHelp: 'Explain the issue with your voice just like you would in person',
    recordVoice: 'Record Voice Memo',
    stopRecording: 'Stop Recording',
    recordingActive: 'Recording in progress...',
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

    proLeadsSub: 'Verified repair jobs and interventions in your area. Submit your quote.',
    distanceKm: 'Distance',
    quotePriceLabel: 'Proposed Price (DZD)',
    quoteDurationLabel: 'Estimated Completion Time',
    quoteNoteLabel: 'Message or conditions for the customer',
    confirmQuote: 'Confirm & Deduct 10 Credits',
    quoteSubmittedSuccess: 'Your quote has been sent to the customer successfully!',
    quotesReceived: 'Quotes Received',
    walletBalance: 'Wallet Credits',
    points: 'points',
    rechargeWallet: 'Recharge',
    baridimobTitle: 'Bank Transfer via BaridiMob & CCP',
    chargilyTitle: 'Secure Payment via Carte Edahabia / CIB',

    typingIndicator: 'Artisan is typing...',
    messagePlaceholder: 'Write your message...',
    sendMsg: 'Send',
    acceptQuote: 'Accept this quote and reveal phone number',

    // Role, Profile & Customer Dashboard
    profileTitle: 'My Profile',
    personalInfo: 'Personal Information',
    security: 'Security & Password',
    accountType: 'Account Type',
    roleCustomer: 'Customer',
    rolePro: 'Certified Artisan',
    roleAdmin: 'Administrator',
    saveChanges: 'Save Changes',
    profileUpdated: 'Profile updated successfully!',
    changePassword: 'Change Password',
    currentPassword: 'Current Password',
    newPassword: 'New Password',
    confirmPassword: 'Confirm New Password',
    passwordUpdated: 'Password updated successfully!',
    logout: 'Sign Out',
    myRequests: 'My Requests',
    activeRequests: 'Your Service Requests',
    noRequestsYet: 'No active requests at the moment',
    noRequestsSub: 'Need an AC repair, leak fix, or electrician? Post your request for free and receive quotes.',
    postNewRequest: 'New Service Request',
    quotesReceivedCount: 'Quotes Received',
    viewQuotesAndTrack: 'View Quotes & Track',
    changePhoto: 'Change Photo',
    preferredLanguage: 'Preferred Interface Language',
    quickServices: 'Quick Request by Category',

    // Extra Localized UI Strings
    chantiers: 'Job Leads',
    servicesAndCoverage: 'Services & Coverage Area',
    adminPortal: 'Admin Console',
    installApp: 'Install App',
    clientLeadsBoard: 'Customer Job Leads',
    adminPanel: 'Administration',
    footerPrivacy: 'Privacy Policy',
    footerSupport: 'Support',
    home: 'Home',
    verified: 'Verified',
    dzdCurrency: 'DZD',
    chosenQuote: 'Accepted Quote',
    chat: 'Chat',
    waitingForQuotes: 'Waiting for certified artisan quotes...',
    writeReview: 'Leave a Review',
    cancel: 'Cancel',
    no: 'No',
    next: 'Next',
    back: 'Back',
    orderNumber: 'Order No.:',
    orderStatus: 'Status:',
    trackOrderBtn: '🔍 Track request & view quotes',
    returnHome: 'Back to Home',
    of: 'of',
    photosLabel: 'Photos of the defect/appliance (optional - max 3)',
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
    transferredAmount: 'Transferred Amount (DZD)',
    transactionRef: 'Transaction Reference',
    slipUploadPrompt: 'Click to upload receipt (JPG, PNG, PDF)',
    sendSlipBtn: 'Submit Receipt for Verification',

    // Multi-conversation Chat & Pre-offer Negotiation
    messagesNav: 'Messages',
    chatInboxTitle: 'Messages',
    chatSearchPlaceholder: 'Search by name, service, or commune...',
    chatFilterAll: 'All',
    chatFilterUnread: 'Unread',
    chatFilterNegotiating: 'Negotiating',
    chatFilterOfferSent: 'Offer sent',
    chatFilterAccepted: 'Accepted',
    chatFilterDeclined: 'Declined',
    chatNoConversations: 'No conversations yet',
    chatNoConversationsPro: 'Click "Message Client" on a matching lead to send the first message and start negotiating.',
    chatNoConversationsCustomer: 'Conversations appear here automatically as soon as an artisan sends the first message.',
    chatSelectPromptTitle: 'Select a conversation',
    chatSelectPromptSub: 'Pick a client or artisan from the list to view messages and continue negotiating.',
    chatAnonymousClient: 'Eqdili Customer',
    chatMessageClient: 'Message Client',
    chatContinueChat: 'Open Chat',
    chatMakeInitialOffer: 'Make Initial Offer',
    chatInitialOfferTitle: 'Send Initial Offer',
    chatOfferPendingCustomer: 'Waiting for customer decision',
    chatOfferAcceptedBadge: 'Offer accepted',
    chatOfferDeclinedBadge: 'Offer declined',
    chatOfferPreBadge: 'Pre-offer',
    chatWaitingFirstMsg: 'Waiting for the artisan’s first message',
    chatDeclinedLockedPro: 'The customer declined this offer. You can no longer send messages in this conversation.',
    chatDeclinedLockedCustomer: 'This offer was declined. The conversation is now read-only.',
    chatClosedLocked: 'This request is closed. Conversation is read-only.',
    chatDeclineOffer: 'Decline Offer',
    chatDeclineConfirm: 'Decline this offer? The artisan will no longer be able to send messages in this chat.',
    chatAcceptOffer: 'Accept Offer',
    chatAcceptConfirm: 'Accept this quote and reveal direct contact details?',
    chatPhotoLabel: 'Photo',
    chatVoiceLabel: 'Voice memo',
    chatAttachPhoto: 'Attach photo',
    chatRecordVoice: 'Voice memo',
    chatStopVoice: 'Stop',
    chatDiscardVoice: 'Discard',
    chatUploadingMedia: 'Uploading...',
    chatSafetyPreAccept: 'Phone numbers and exact addresses remain hidden until an offer is accepted. Avoid sharing phone numbers inside photos or voice memos before agreeing.',
    chatSafetyAccepted: 'Offer accepted and contact details unlocked. Keep appointment details and agreed pricing clear here.',
    chatTabNewLeads: 'New Leads',
    chatTabMyQuotes: 'My Quotes & Chats',
    chatNoQuotesYet: 'No quotes submitted yet',
    chatBrowseLeads: 'Browse Leads',
    chatViewDetails: 'Job details',
    chatBackToInbox: 'Back to messages',
    chatAllCount: 'conversations',

    // Email Verification & OTP
    verifyEmailTitle: 'Verify your email',
    verifyEmailSubtitle: 'Enter the 6-digit verification code we sent to your email address.',
    verifyEmailTargetLabel: 'Code sent to:',
    verifyEmailMissingEmail: 'Enter your registered email address and the 6-digit verification code.',
    verifyEmailInputLabel: 'Email address',
    verifyEmailSendFailedWarning: 'Your account was created, but we could not send the verification email right now. Try resending in a moment.',
    verifyEmailCodeLabel: 'Verification code (6 digits)',
    verifyEmailCodeAriaLabel: '6-digit verification code',
    verifyEmailSubmit: 'Verify email',
    verifyEmailVerifying: 'Verifying...',
    verifyEmailSuccessTitle: 'Email verified successfully!',
    verifyEmailSuccessDesc: 'Your account is all set. Redirecting...',
    verifyEmailAlreadyTitle: 'Email already verified',
    verifyEmailAlreadyDesc: 'You can continue using all Eqdili features.',
    verifyEmailContinueBtn: 'Continue',
    verifyEmailResendBtn: 'Resend code',
    verifyEmailResending: 'Sending...',
    verifyEmailResendCountdown: 'Resend in {seconds}s',
    verifyEmailResendSuccess: 'A new verification code has been sent to your email.',
    verifyEmailResendFailed: 'Could not send a verification code right now. Please try again later.',
    verifyEmailSkipLater: 'Verify later',
    verifyEmailBackToLogin: 'Back to sign in',
    verifyEmailCheckSpam: 'Didn’t see the email? Check your spam or junk folder.',

    // OTP & Rate-Limit Errors
    otpRequiredError: 'Please enter the full 6-digit verification code.',
    otpInvalidError: 'Invalid verification code.',
    otpInvalidWithAttempts: 'Invalid code. Remaining attempts: {attempts}.',
    otpExpiredError: 'This code has expired. Please request a new code.',
    otpUsedError: 'This code has already been used. Please request a new one.',
    otpLockedError: 'Too many failed attempts. This code is locked, please request a new one.',
    otpCooldownError: 'Please wait {seconds}s before resending a code.',
    otpHourlyLimitError: 'Hourly resend limit reached. Try again in {seconds}s.',
    otpDailyLimitError: 'Daily resend limit reached. Please try again tomorrow.',
    otpGenericError: 'Something went wrong verifying your code. Please try again.',

    // Unverified Email Banner & Soft Gate
    emailVerifyBannerTitle: 'Verify your email address',
    emailVerifyBannerDesc: 'Confirm your email to secure your account and unlock posting requests or submitting quotes.',
    emailVerifyBannerCta: 'Verify now',
    emailNotVerifiedAction: 'Please verify your email address before continuing.',
    emailNotVerifiedCta: 'Verify email',

    // Forgot & Reset Password (OTP + Legacy Link)
    forgotPasswordTitle: 'Reset Password',
    forgotPasswordDesc: 'Enter your registered email and we will send you a 6-digit verification code.',
    forgotPasswordSendBtn: 'Send verification code',
    forgotPasswordSuccess: 'If an account exists for that email, a 6-digit verification code has been sent.',
    forgotPasswordGoToReset: 'Enter code now',
    forgotPasswordInvalidEmail: 'Please enter a valid email address.',
    forgotPasswordError: 'Failed to send reset code. Please try again.',
    resetPasswordTitle: 'Reset Password',
    resetPasswordOtpSubtitle: 'Enter your email, the 6-digit code we sent, and your new password.',
    resetPasswordLinkSubtitle: 'Choose a secure new password for your account.',
    resetPasswordNewLabel: 'New password',
    resetPasswordConfirmLabel: 'Confirm password',
    resetPasswordSubmit: 'Update password',
    resetPasswordSuccess: 'Password updated successfully! Redirecting to sign in...',
    resetPasswordRequestNewCode: 'Request a new code',
    resetPasswordNewCodeSent: 'If an account exists for that email, a new code has been sent.',
    resetPasswordMissingToken: 'Password reset link is missing or invalid.',
    resetPasswordMinLength: 'Password must be at least 8 characters.',
    resetPasswordMismatch: 'Passwords do not match.',
    resetPasswordFailed: 'Password reset failed.',
    togglePasswordAria: 'Show or hide password',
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

export function formatOtpErrorMessage(
  lang: Language,
  code?: string,
  remainingAttempts?: number,
  retryAfterSeconds?: number,
  fallback?: string,
): string {
  const t = translations[lang] || translations.ar;
  const seconds = Math.max(1, Math.ceil(retryAfterSeconds ?? 60));

  switch (code) {
    case 'OTP_INVALID':
      if (typeof remainingAttempts === 'number') {
        return t.otpInvalidWithAttempts.replace('{attempts}', String(remainingAttempts));
      }
      return t.otpInvalidError;
    case 'OTP_EXPIRED':
      return t.otpExpiredError;
    case 'OTP_USED':
      return t.otpUsedError;
    case 'OTP_LOCKED':
      return t.otpLockedError;
    case 'COOLDOWN':
      return t.otpCooldownError.replace('{seconds}', String(seconds));
    case 'HOURLY_LIMIT':
      return t.otpHourlyLimitError.replace('{seconds}', String(seconds));
    case 'DAILY_LIMIT':
      return t.otpDailyLimitError;
    default:
      return fallback || t.otpGenericError;
  }
}
