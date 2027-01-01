export type UserRole = 'CUSTOMER' | 'PRO' | 'ADMIN';

type ProKycStatus = 'UNSUBMITTED' | 'PENDING' | 'APPROVED' | 'REJECTED';

interface ApiError extends Error {
  status?: number;
  code?: string;
  remainingAttempts?: number;
  retryAfterSeconds?: number;
}

export function createApiError(
  message: string,
  status?: number,
  code?: string,
  extra?: { remainingAttempts?: number; retryAfterSeconds?: number },
): ApiError {
  const err: ApiError = new Error(message);
  if (status !== undefined) err.status = status;
  if (code !== undefined) err.code = code;
  if (typeof extra?.remainingAttempts === 'number') {
    err.remainingAttempts = extra.remainingAttempts;
  }
  if (typeof extra?.retryAfterSeconds === 'number') {
    err.retryAfterSeconds = extra.retryAfterSeconds;
  }
  return err;
}

export function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
    if (Array.isArray(msg)) {
      const joined = msg.filter(Boolean).map(String).join(' • ');
      if (joined) return joined;
    }
  }
  return fallback;
}

export function getErrorStatus(err: unknown): number | undefined {
  if (typeof err === 'object' && err !== null && 'status' in err) {
    const status = (err as { status?: unknown }).status;
    if (typeof status === 'number') return status;
  }
  return undefined;
}

export function getErrorCode(err: unknown): string | undefined {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string' && code.trim()) return code;
  }
  return undefined;
}

export function getErrorRemainingAttempts(err: unknown): number | undefined {
  if (typeof err === 'object' && err !== null && 'remainingAttempts' in err) {
    const value = (err as { remainingAttempts?: unknown }).remainingAttempts;
    if (typeof value === 'number') return value;
  }
  return undefined;
}

export function getErrorRetryAfterSeconds(err: unknown): number | undefined {
  if (typeof err === 'object' && err !== null && 'retryAfterSeconds' in err) {
    const value = (err as { retryAfterSeconds?: unknown }).retryAfterSeconds;
    if (typeof value === 'number') return value;
  }
  return undefined;
}

export interface ApiErrorPayload {
  message?: string | string[];
  error?: string;
  code?: string;
  remainingAttempts?: number;
  retryAfterSeconds?: number;
}

export interface WilayaSummary {
  code: number;
  nameAr?: string;
  nameFr?: string;
  slug?: string;
  isActive?: boolean;
}

export interface CommuneSummary {
  id: number;
  wilayaCode?: number;
  nameAr?: string;
  nameFr?: string;
  slug?: string;
  postalCode?: string | null;
  latitude?: number;
  longitude?: number;
  isActive?: boolean;
}

export interface ServiceSummary {
  id?: string;
  slug?: string;
  nameAr?: string;
  nameFr?: string;
  nameEn?: string;
  baseLeadCredits?: number;
  isActive?: boolean;
}

interface ProServiceLink {
  slug?: string;
  service?: ServiceSummary;
}

interface ProCommuneCoverageLink {
  communeId: number;
  commune?: CommuneSummary;
}

export interface ProProfileSummary {
  id?: string;
  proId?: string;
  userId?: string;
  businessName?: string;
  bio?: string | null;
  phoneNumber?: string | null;
  wilayaCode?: number;
  communeId?: number;
  wilaya?: WilayaSummary | null;
  commune?: CommuneSummary | null;
  latitude?: number;
  longitude?: number;
  coverageRadiusKm?: number;
  walletBalanceCredits?: number;
  kycStatus?: ProKycStatus | string;
  kycNinNumber?: string | null;
  ninNumber?: string | null;
  kycIdCardFrontUrl?: string | null;
  idCardFrontUrl?: string | null;
  kycIdCardBackUrl?: string | null;
  idCardBackUrl?: string | null;
  artisanCardUrl?: string | null;
  services?: ProServiceLink[];
  coverageCommunes?: ProCommuneCoverageLink[];
  communeCoverage?: ProCommuneCoverageLink[];
  ratingAvg?: number;
  completedJobsCount?: number;
  isVerified?: boolean;
  accessToken?: string;
  user?: AuthUser;
}

export interface AuthUser {
  id?: string;
  fullName?: string;
  email?: string | null;
  emailVerified?: boolean;
  emailVerifiedAt?: string | null;
  phoneNumber?: string | null;
  role?: UserRole | string;
  languagePref?: string;
  avatarUrl?: string | null;
  proProfile?: ProProfileSummary | null;
}

export interface VerifyEmailResponse {
  success: boolean;
  alreadyVerified: boolean;
  user?: AuthUser;
  message?: string;
}

export interface ResendVerificationResponse {
  success: boolean;
  verificationEmailSent?: boolean;
  alreadyVerified?: boolean;
  expiresAt?: string;
  retryAfterSeconds?: number;
  message?: string;
}

interface QuoteItem {
  id: string;
  requestId?: string;
  proId?: string;
  status?: string;
  estimatedPriceMinDzd?: number;
  estimatedPriceMaxDzd?: number | null;
  estimatedPrice?: number;
  message?: string | null;
  devisPdfUrl?: string | null;
  createdAt?: string;
  pro?: ProProfileSummary & { user?: AuthUser };
}

export type ChatAttachmentType = 'IMAGE' | 'VOICE_NOTE';

interface ChatMessageDto {
  id: string;
  roomId?: string;
  senderId: string;
  senderRole?: UserRole;
  sender?: {
    id: string;
    fullName?: string;
    avatarUrl?: string | null;
    role?: UserRole;
  };
  content?: string | null;
  attachmentUrl?: string | null;
  attachmentType?: ChatAttachmentType | string | null;
  isRead?: boolean;
  createdAt: string;
}

export interface ChatRoomSummary {
  id: string;
  requestId?: string;
  customerId?: string;
  proId?: string;
  service?: ServiceSummary | null;
  commune?: CommuneSummary | null;
  communeName?: string;
  communeNameFr?: string;
  communeNameAr?: string;
  serviceSlug?: string;
  serviceName?: string;
  serviceNameFr?: string;
  serviceNameAr?: string;
  urgency?: string;
  requestStatus?: string;
  quoteId?: string | null;
  quoteStatus?: 'NONE' | 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED' | 'WITHDRAWN' | string;
  estimatedPriceMinDzd?: number | string | null;
  estimatedPriceMaxDzd?: number | string | null;
  quoteMessage?: string | null;
  isContactUnlocked?: boolean;
  canSendMessage?: boolean;
  canMakeOffer?: boolean;
  messagesCount?: number;
  unreadCount?: number;
  realtimeTopic?: string | null;
  partner?: {
    id?: string;
    name?: string;
    phoneNumber?: string | null;
    avatarUrl?: string | null;
    rating?: number | string | null;
    role?: UserRole | string;
    isContactUnlocked?: boolean;
  };
  request?: {
    id?: string;
    service?: ServiceSummary | null;
    commune?: CommuneSummary | null;
    status?: string;
  };
  lastMessage?: ChatMessageDto | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProQuoteItem {
  id: string;
  requestId: string;
  proId: string;
  estimatedPriceMinDzd: number | string;
  estimatedPriceMaxDzd?: number | string | null;
  message: string;
  status: string;
  leadCreditsPaid: number;
  createdAt: string;
  chatRoomId?: string | null;
  messagesCount?: number;
  unreadCount?: number;
  request: {
    id: string;
    urgency: string;
    status: string;
    createdAt: string;
    expiresAt: string;
    service: ServiceSummary;
    wilaya: WilayaSummary;
    commune: CommuneSummary;
  };
}

export interface ServiceRequestItem {
  id: string;
  status?: string;
  urgency?: string;
  service?: ServiceSummary | null;
  commune?: CommuneSummary | null;
  wilaya?: WilayaSummary | null;
  addressNotes?: string | null;
  intakeResponses?: Record<string, unknown> & { details?: string };
  voiceNoteUrl?: string | null;
  photoUrls?: string[];
  estimatedPrice?: number;
  quotes?: QuoteItem[];
  chatRooms?: ChatRoomSummary[];
  review?: { id?: string; rating?: number; comment?: string } | null;
  createdAt?: string;
  distanceKm?: number;
  existingChatRoomId?: string | null;
}

export interface CreateServiceRequestPayload {
  serviceId?: string;
  serviceSlug?: string;
  wilayaCode?: number;
  communeId?: number;
  addressNotes?: string;
  urgency?: string;
  intakeResponses?: Record<string, unknown>;
  voiceNoteUrl?: string;
  photoUrls?: string[];
  latitude?: number;
  longitude?: number;
  [key: string]: unknown;
}

export interface SubmitQuotePayload {
  requestId: string;
  estimatedPriceMinDzd: number;
  estimatedPriceMaxDzd?: number;
  message?: string;
  devisPdfUrl?: string;
}

export interface UpdateProProfilePayload {
  businessName?: string;
  bio?: string;
  phoneNumber?: string;
  wilayaCode?: number;
  communeId?: number;
  latitude?: number;
  longitude?: number;
  coverageRadiusKm?: number;
  serviceSlugs?: string[];
  coverageCommuneIds?: number[];
}

export interface RegisterUserPayload {
  fullName: string;
  email?: string;
  phoneNumber?: string;
  password: string;
  role?: UserRole;
  languagePref?: string;
}

export interface BillingPack {
  id: string;
  credits: number;
  priceDzd: number;
  recommended?: boolean;
  nameAr?: string;
  nameFr?: string;
  nameEn?: string;
}

export interface WalletTransaction {
  id: string;
  type?: string;
  status?: string;
  creditsDelta?: number;
  amountCredits?: number;
  amountDzd?: number;
  paymentGateway?: string;
  notes?: string | null;
  proofImageUrl?: string | null;
  createdAt: string;
  pro?: ProProfileSummary;
  user?: AuthUser;
}

export interface WalletData {
  walletBalanceCredits?: number;
  transactions?: WalletTransaction[];
}

export interface AdminStats {
  totalUsers?: number;
  totalPros?: number;
  totalRequests?: number;
  totalQuotes?: number;
  pendingKycCount?: number;
  activeWilayasCount?: number;
}

export interface KycStatusInfo {
  id: string | null;
  kycStatus: ProKycStatus | string;
  isComplete?: boolean;
  rejectionReason?: string | null;
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}
