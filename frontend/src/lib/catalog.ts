import { Language } from './translations';

export interface CatalogCategoryService {
  id: string;
  slug: string;
  nameAr: string;
  nameFr: string;
  baseLeadCredits?: number;
  isActive?: boolean;
}

export interface CatalogCategory {
  id: number;
  slug: string;
  nameAr: string;
  nameFr: string;
  iconName?: string | null;
  displayOrder?: number;
  isActive?: boolean;
  services: CatalogCategoryService[];
}

export const FALLBACK_CATEGORIES: CatalogCategory[] = [
  {
    id: 2,
    slug: 'plomberie-chauffage',
    nameAr: 'السباكة والتدفئة',
    nameFr: 'Plomberie & Chauffage',
    iconName: 'Wrench',
    displayOrder: 2,
    isActive: true,
    services: [
      {
        id: 'fallback-plumbing',
        slug: 'plomberie-generale',
        nameAr: 'خدمات السباكة والغاز',
        nameFr: 'Plomberie Sanitaire & Chauffage',
        baseLeadCredits: 10,
        isActive: true,
      },
    ],
  },
  {
    id: 3,
    slug: 'electricite-generale',
    nameAr: 'الكهرباء العامة',
    nameFr: 'Électricité Générale',
    iconName: 'Zap',
    displayOrder: 3,
    isActive: true,
    services: [
      {
        id: 'fallback-electrical',
        slug: 'electricite-depannage',
        nameAr: 'إصلاح وتركيب الكهرباء',
        nameFr: 'Dépannage & Installation Électrique',
        baseLeadCredits: 10,
        isActive: true,
      },
    ],
  },
  {
    id: 1,
    slug: 'climatisation-froid',
    nameAr: 'التبريد والتكييف',
    nameFr: 'Climatisation & Froid',
    iconName: 'Snowflake',
    displayOrder: 1,
    isActive: true,
    services: [
      {
        id: 'fallback-hvac',
        slug: 'reparation-climatiseur',
        nameAr: 'صيانة وإصلاح المكيفات',
        nameFr: 'Dépannage & Installation Climatiseur',
        baseLeadCredits: 10,
        isActive: true,
      },
    ],
  },
  {
    id: 4,
    slug: 'depannage-electromenager',
    nameAr: 'تصليح الأجهزة الكهرومنزلية',
    nameFr: 'Dépannage Électroménager',
    iconName: 'Tv',
    displayOrder: 4,
    isActive: true,
    services: [
      {
        id: 'fallback-appliance',
        slug: 'reparation-electromenager',
        nameAr: 'إصلاح الغسالات والثلاجات والأجهزة',
        nameFr: 'Réparation Gros Électroménager',
        baseLeadCredits: 10,
        isActive: true,
      },
    ],
  },
];

export function getCategoryMaterialIcon(slugOrIcon?: string | null): string {
  const val = (slugOrIcon || '').toLowerCase();
  if (val.includes('plomb') || val.includes('fuite') || val.includes('wrench')) return 'plumbing';
  if (val.includes('electr') && !val.includes('menager')) return 'bolt';
  if (val === 'zap') return 'bolt';
  if (val.includes('clim') || val.includes('froid') || val.includes('snowflake')) return 'ac_unit';
  if (val.includes('menager') || val.includes('machine') || val === 'tv') return 'kitchen';
  return 'home_repair_service';
}

export function getCategoryDescription(slug: string, lang: Language): string {
  const s = (slug || '').toLowerCase();
  if (s.includes('plomb')) {
    return lang === 'ar'
      ? 'تسرب مياه، انسداد القنوات، سخان الماء، مضخة المياه'
      : lang === 'fr'
      ? 'Fuite d’eau, débouchage, chauffe-eau, pompe'
      : 'Water leaks, clogged drains, water heaters, pumps';
  }
  if (s.includes('electricite')) {
    return lang === 'ar'
      ? 'انقطاع الكهرباء، لوحة القواطع، مآخذ، تمديد أسلاك'
      : lang === 'fr'
      ? 'Coupure, disjoncteur, prises, installation électrique'
      : 'Outages, breakers, outlets, new wiring';
  }
  if (s.includes('clim')) {
    return lang === 'ar'
      ? 'صيانة المكيف، شحن الغاز، تسرب ماء، تركيب جديد'
      : lang === 'fr'
      ? 'Panne clim, recharge gaz, fuite, installation'
      : 'AC not cooling, gas refill, leaks, installation';
  }
  if (s.includes('electromenager')) {
    return lang === 'ar'
      ? 'غسالة ملابس، ثلاجة، مجمد، فرن، غسالة أواني'
      : lang === 'fr'
      ? 'Lave-linge, réfrigérateur, congélateur, four'
      : 'Washing machines, fridges, freezers, ovens';
  }
  return '';
}

export function suggestCategorySlugFromProblem(problemText: string): string | null {
  const q = (problemText || '').toLowerCase().trim();
  if (!q) return null;
  if (
    q.includes('ماء') ||
    q.includes('ترصيص') ||
    q.includes('سباك') ||
    q.includes('سخان') ||
    q.includes('مضخ') ||
    q.includes('تسرب') ||
    q.includes('plomb') ||
    q.includes('fuite') ||
    q.includes('chauffe') ||
    q.includes('leak')
  ) {
    return 'plomberie-chauffage';
  }
  if (
    q.includes('كهرب') ||
    q.includes('تريسيتي') ||
    q.includes('قاطع') ||
    q.includes('electr') ||
    q.includes('disjonct') ||
    q.includes('prise')
  ) {
    return 'electricite-generale';
  }
  if (
    q.includes('مكيف') ||
    q.includes('تبريد') ||
    q.includes('كليم') ||
    q.includes('غاز') ||
    q.includes('clim') ||
    q.includes('froid') ||
    q.includes('hvac') ||
    q.includes('ac ')
  ) {
    return 'climatisation-froid';
  }
  if (
    q.includes('غسال') ||
    q.includes('ثلاج') ||
    q.includes('فرن') ||
    q.includes('مجمد') ||
    q.includes('أجهزة') ||
    q.includes('machine') ||
    q.includes('frigo') ||
    q.includes('lave') ||
    q.includes('appliance')
  ) {
    return 'depannage-electromenager';
  }
  return null;
}

export interface IntakeSchemaProperty {
  type?: string;
  title?: string;
  title_ar?: string;
  title_fr?: string;
  title_en?: string;
  enum?: string[];
  enumNames?: string[];
}

export interface IntakeSchema {
  title?: string;
  title_en?: string;
  required?: string[];
  properties?: Record<string, IntakeSchemaProperty>;
}

export interface ServiceIntakeData {
  serviceId?: string;
  slug: string;
  nameAr: string;
  nameFr: string;
  baseLeadCredits?: number;
  intakeSchema?: IntakeSchema | null;
}

export interface WilayaItem {
  code: number;
  nameAr: string;
  nameFr: string;
  slug?: string;
  isActive?: boolean;
}

export interface CommuneItem {
  id: number;
  wilayaCode: number;
  nameAr: string;
  nameFr: string;
  slug?: string;
  postalCode?: string | null;
  latitude?: number;
  longitude?: number;
  isActive?: boolean;
}

const SCHEMA_FIELD_ORDER: Record<string, number> = {
  appliance_type: 1,
  issue_type: 2,
  system_type: 3,
  location_in_home: 4,
  brand: 5,
  capacity_btu: 6,
  water_cut_off: 7,
  power_cut_off: 8,
  issue_description: 9,
};

export function sortSchemaEntries(
  properties: Record<string, IntakeSchemaProperty>
): [string, IntakeSchemaProperty][] {
  return Object.entries(properties || {}).sort(([aKey], [bKey]) => {
    const aOrder = SCHEMA_FIELD_ORDER[aKey] ?? 50;
    const bOrder = SCHEMA_FIELD_ORDER[bKey] ?? 50;
    if (aOrder !== bOrder) return aOrder - bOrder;
    return aKey.localeCompare(bKey);
  });
}
