import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting Eqdili database seed...');

  // 1. Seed Wilayas (58 Wilayas)
  const wilayasPath = path.resolve(__dirname, '../../data/algeria_wilayas.json');
  if (fs.existsSync(wilayasPath)) {
    const wilayasData = JSON.parse(fs.readFileSync(wilayasPath, 'utf8'));
    console.log(`📍 Seeding ${wilayasData.length} Wilayas...`);
    for (const w of wilayasData) {
      await prisma.wilaya.upsert({
        where: { code: w.code },
        update: {
          nameAr: w.name_ar,
          nameFr: w.name_fr,
          slug: w.slug,
          isActive: w.is_active,
        },
        create: {
          code: w.code,
          nameAr: w.name_ar,
          nameFr: w.name_fr,
          slug: w.slug,
          isActive: w.is_active,
        },
      });
    }
    console.log('✅ Wilayas seeded successfully.');
  }

  // 2. Seed Communes (Wilaya 07 Biskra 27 Communes)
  const communesPath = path.resolve(__dirname, '../../data/algeria_communes.json');
  if (fs.existsSync(communesPath)) {
    const communesData = JSON.parse(fs.readFileSync(communesPath, 'utf8'));
    console.log(`📍 Seeding ${communesData.length} Communes for Biskra (07)...`);
    for (const c of communesData) {
      await prisma.commune.upsert({
        where: { id: c.id },
        update: {
          wilayaCode: c.wilaya_code,
          nameAr: c.name_ar,
          nameFr: c.name_fr,
          postalCode: c.postal_code,
          slug: c.slug,
          latitude: c.latitude,
          longitude: c.longitude,
          isActive: c.is_active,
        },
        create: {
          id: c.id,
          wilayaCode: c.wilaya_code,
          nameAr: c.name_ar,
          nameFr: c.name_fr,
          postalCode: c.postal_code,
          slug: c.slug,
          latitude: c.latitude,
          longitude: c.longitude,
          isActive: c.is_active,
        },
      });
    }
    console.log('✅ Communes seeded successfully.');
  }

  // 3. Seed Categories & Services
  console.log('📦 Seeding Home Maintenance Categories & Services...');

  // Category 1: HVAC & Cooling
  const hvacCat = await prisma.category.upsert({
    where: { slug: 'climatisation-froid' },
    update: {
      nameAr: 'التبريد والتكييف',
      nameFr: 'Climatisation & Froid',
      iconName: 'Snowflake',
      displayOrder: 1,
      isActive: true,
    },
    create: {
      slug: 'climatisation-froid',
      nameAr: 'التبريد والتكييف',
      nameFr: 'Climatisation & Froid',
      iconName: 'Snowflake',
      displayOrder: 1,
      isActive: true,
    },
  });

  const hvacSchema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'Demande Climatisation & Froid',
    title_en: 'HVAC & Cooling Service Request',
    type: 'object',
    required: ['system_type', 'issue_type', 'urgency', 'housing_type'],
    properties: {
      system_type: {
        type: 'string',
        title: 'Type de système',
        title_ar: 'نوع المكيف',
        title_en: 'AC System Type',
        enum: ['SPLIT_WALL', 'MULTI_SPLIT', 'ARMOIRE', 'CENTRAL_HVAC', 'COLD_ROOM'],
        enumNames: [
          'Climatiseur Split Mural (مكيف جداري عادي)',
          'Multi-Split (متعدد الوحدات)',
          'Armoire de climatisation (مكيف عمودي)',
          'Système Centralisé / Gainable (مركزي)',
          'Chambre froide (غرفة تبريد)',
        ],
      },
      issue_type: {
        type: 'string',
        title: 'Quel est le problème ?',
        title_ar: 'ما هو العطل؟',
        title_en: 'What is the issue?',
        enum: ['GAS_REFILL', 'NOT_COOLING', 'WATER_LEAK', 'NO_POWER', 'INSTALLATION', 'RELOCATION', 'ANNUAL_MAINTENANCE'],
        enumNames: [
          'Recharge de Gaz R410A / R22 (شحن غاز)',
          "Ne souffle pas d'air froid (لا يبرد)",
          "Fuite d'eau intérieure (تسرب ماء في الداخل)",
          "L'appareil ne s'allume pas (لا يشتغل)",
          "Installation d'un nouvel appareil (تركيب جديد)",
          'Démontage et déplacement (تفكيك ونقل)',
          'Nettoyage et entretien saisonnier (تنظيف وصيانة)',
        ],
      },
      capacity_btu: {
        type: 'string',
        title: 'Capacité en BTU (si connue)',
        title_ar: 'سعة المكيف',
        title_en: 'Cooling Capacity in BTU (if known)',
        enum: ['UNKNOWN', '9000_BTU', '12000_BTU', '18000_BTU', '24000_BTU', 'OTHER'],
        enumNames: ['Je ne sais pas', '9 000 BTU', '12 000 BTU', '18 000 BTU', '24 000 BTU', 'Autre / Supérieur'],
      },
      brand: {
        type: 'string',
        title: "Marque de l'appareil",
        title_ar: 'العلامة التجارية',
        title_en: 'Appliance Brand',
        enum: ['CONDOR', 'LG', 'MEDIA', 'SAMSUNG', 'BEKO', 'TCL', 'OTHER'],
        enumNames: ['Condor', 'LG', 'Midea / Media', 'Samsung', 'Beko', 'TCL', 'Autre'],
      },
    },
  };

  await prisma.service.upsert({
    where: { slug: 'reparation-climatiseur' },
    update: {
      categoryId: hvacCat.id,
      nameAr: 'صيانة وإصلاح المكيفات',
      nameFr: 'Dépannage & Installation Climatiseur',
      baseLeadCredits: 10,
      intakeSchema: hvacSchema,
      isActive: true,
    },
    create: {
      slug: 'reparation-climatiseur',
      categoryId: hvacCat.id,
      nameAr: 'صيانة وإصلاح المكيفات',
      nameFr: 'Dépannage & Installation Climatiseur',
      baseLeadCredits: 10,
      intakeSchema: hvacSchema,
      isActive: true,
    },
  });

  // Category 2: Plumbing & Heating
  const plomberieCat = await prisma.category.upsert({
    where: { slug: 'plomberie-chauffage' },
    update: {
      nameAr: 'السباكة والتدفئة',
      nameFr: 'Plomberie & Chauffage',
      iconName: 'Wrench',
      displayOrder: 2,
      isActive: true,
    },
    create: {
      slug: 'plomberie-chauffage',
      nameAr: 'السباكة والتدفئة',
      nameFr: 'Plomberie & Chauffage',
      iconName: 'Wrench',
      displayOrder: 2,
      isActive: true,
    },
  });

  const plomberieSchema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'Demande Plomberie & Chauffage',
    title_en: 'Plumbing & Heating Service Request',
    type: 'object',
    required: ['issue_type', 'location_in_home', 'urgency', 'housing_type'],
    properties: {
      issue_type: {
        type: 'string',
        title: 'Nature du problème',
        title_ar: 'طبيعة العطل',
        title_en: 'Nature of the Problem',
        enum: ['LEAK', 'CLOG', 'INSTALLATION', 'WATER_HEATER', 'WATER_PUMP'],
        enumNames: [
          "Fuite d'eau (تسرب مياه)",
          'Canalisation bouchée (انسداد)',
          'Installation robinetterie / sanitaire (تركيب)',
          'Panne Chauffe-eau / Chaudière (سخان ماء)',
          'Panne Moteur / Pompe à eau (مضخة مياه)',
        ],
      },
      location_in_home: {
        type: 'string',
        title: "Où se situe l'intervention ?",
        title_ar: 'مكان العطل',
        title_en: 'Location in Home',
        enum: ['KITCHEN', 'BATHROOM', 'TOILET', 'ROOF_TERRACE', 'WATER_TANK_SURFACE'],
        enumNames: ['Cuisine', 'Salle de bain', 'WC', 'Terrasse / Toiture', 'Bâche à eau / Citerne'],
      },
      water_cut_off: {
        type: 'boolean',
        title: "Avez-vous réussi à couper l'eau principale ?",
        title_ar: 'هل تمكنت من قطع المحبس الرئيسي للمياه؟',
        title_en: 'Have you turned off the main water valve?',
      },
    },
  };

  await prisma.service.upsert({
    where: { slug: 'plomberie-generale' },
    update: {
      categoryId: plomberieCat.id,
      nameAr: 'خدمات السباكة والغاز',
      nameFr: 'Plomberie Sanitaire & Chauffage',
      baseLeadCredits: 10,
      intakeSchema: plomberieSchema,
      isActive: true,
    },
    create: {
      slug: 'plomberie-generale',
      categoryId: plomberieCat.id,
      nameAr: 'خدمات السباكة والغاز',
      nameFr: 'Plomberie Sanitaire & Chauffage',
      baseLeadCredits: 10,
      intakeSchema: plomberieSchema,
      isActive: true,
    },
  });

  // Category 3: Electricity
  const elecCat = await prisma.category.upsert({
    where: { slug: 'electricite-generale' },
    update: {
      nameAr: 'الكهرباء العامة',
      nameFr: 'Électricité Générale',
      iconName: 'Zap',
      displayOrder: 3,
      isActive: true,
    },
    create: {
      slug: 'electricite-generale',
      nameAr: 'الكهرباء العامة',
      nameFr: 'Électricité Générale',
      iconName: 'Zap',
      displayOrder: 3,
      isActive: true,
    },
  });

  const elecSchema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'Demande Électricité Générale',
    title_en: 'Electrical Systems Service Request',
    type: 'object',
    required: ['issue_type', 'urgency', 'housing_type'],
    properties: {
      issue_type: {
        type: 'string',
        title: 'Type de panne',
        title_ar: 'نوع العطل الكهربائي',
        title_en: 'Type of Electrical Issue',
        enum: ['SHORT_CIRCUIT', 'PANEL_BOARD', 'SOCKET_LIGHT', 'WIRING', 'APPLIANCE_TRIP'],
        enumNames: [
          'Court-circuit / Coupure générale (انقطاع كامل أو شرارة)',
          'Tableau électrique / Disjoncteur (لوحة القواطع الرئيسية)',
          'Prises ou interrupteurs (مآخذ أو قواطع)',
          'Installation nouvelle ligne (تمديد خط كهرباء جديد)',
          'Appareil fait sauter le courant (جهاز يسقط القاطع)',
        ],
      },
      power_cut_off: {
        type: 'boolean',
        title: 'Le disjoncteur principal est-il coupé ?',
        title_ar: 'هل تم فصل القاطع الكهربائي الرئيسي؟',
        title_en: 'Is the main electrical breaker turned off?',
      },
    },
  };

  await prisma.service.upsert({
    where: { slug: 'electricite-depannage' },
    update: {
      categoryId: elecCat.id,
      nameAr: 'إصلاح وتركيب الكهرباء',
      nameFr: 'Dépannage & Installation Électrique',
      baseLeadCredits: 10,
      intakeSchema: elecSchema,
      isActive: true,
    },
    create: {
      slug: 'electricite-depannage',
      categoryId: elecCat.id,
      nameAr: 'إصلاح وتركيب الكهرباء',
      nameFr: 'Dépannage & Installation Électrique',
      baseLeadCredits: 10,
      intakeSchema: elecSchema,
      isActive: true,
    },
  });

  // Category 4: Appliance Repair
  const applianceCat = await prisma.category.upsert({
    where: { slug: 'depannage-electromenager' },
    update: {
      nameAr: 'تصليح الأجهزة الكهرومنزلية',
      nameFr: 'Dépannage Électroménager',
      iconName: 'Tv',
      displayOrder: 4,
      isActive: true,
    },
    create: {
      slug: 'depannage-electromenager',
      nameAr: 'تصليح الأجهزة الكهرومنزلية',
      nameFr: 'Dépannage Électroménager',
      iconName: 'Tv',
      displayOrder: 4,
      isActive: true,
    },
  });

  const applianceSchema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'Demande Dépannage Électroménager',
    title_en: 'Appliance Repair Service Request',
    type: 'object',
    required: ['appliance_type', 'issue_type', 'urgency', 'housing_type'],
    properties: {
      appliance_type: {
        type: 'string',
        title: "Type d'appareil",
        title_ar: 'نوع الجهاز',
        title_en: 'Appliance Type',
        enum: ['WASHING_MACHINE', 'REFRIGERATOR', 'FREEZER', 'OVEN_STOVE', 'DISHWASHER', 'MICROWAVE'],
        enumNames: [
          'Lave-linge / Machine à laver (غسالة ملابس)',
          'Réfrigérateur (ثلاجة)',
          'Congélateur (مجمد)',
          'Cuisinière / Four (فرن / طباخة)',
          'Lave-vaisselle (غسالة أواني)',
          'Micro-ondes (ميكروويف)',
        ],
      },
      issue_type: {
        type: 'string',
        title: 'Quel est le problème ?',
        title_ar: 'ما هو نوع العطل؟',
        title_en: 'What is the issue?',
        enum: ['NO_POWER', 'TEMP_ISSUE', 'LEAK', 'DRAIN_SPIN_ISSUE', 'STRANGE_NOISE', 'ERROR_CODE', 'OTHER'],
        enumNames: [
          "L'appareil ne s'allume pas (لا يشتغل)",
          'Ne refroidit pas / Ne chauffe pas (لا يبرد أو لا يسخن)',
          "Fuite d'eau (تسرب مياه)",
          'Problème essorage / vidange (مشكل في العصر أو التصريف)',
          'Bruit anormal ou vibrations (صوت غريب أو اهتزاز)',
          'Code erreur / carte électronique (رمز خطأ أو لوحة إلكترونية)',
          'Autre panne (عطل آخر)',
        ],
      },
      brand: {
        type: 'string',
        title: 'Marque',
        title_ar: 'العلامة التجارية',
        title_en: 'Appliance Brand',
        enum: ['CONDOR', 'LG', 'SAMSUNG', 'BEKO', 'ENIEM', 'WHIRLPOOL', 'BRANDT', 'OTHER'],
        enumNames: ['Condor', 'LG', 'Samsung', 'Beko', 'ENIEM', 'Whirlpool', 'Brandt', 'Autre'],
      },
      issue_description: {
        type: 'string',
        title: 'Description du problème',
        title_ar: 'وصف المشكل',
        title_en: 'Issue Description',
      },
    },
  };

  await prisma.service.upsert({
    where: { slug: 'reparation-electromenager' },
    update: {
      categoryId: applianceCat.id,
      nameAr: 'إصلاح الغسالات والثلاجات والأجهزة',
      nameFr: 'Réparation Gros Électroménager',
      baseLeadCredits: 10,
      intakeSchema: applianceSchema,
      isActive: true,
    },
    create: {
      slug: 'reparation-electromenager',
      categoryId: applianceCat.id,
      nameAr: 'إصلاح الغسالات والثلاجات والأجهزة',
      nameFr: 'Réparation Gros Électroménager',
      baseLeadCredits: 10,
      intakeSchema: applianceSchema,
      isActive: true,
    },
  });

  console.log('✅ Categories and Services seeded successfully.');
  console.log('🎉 Eqdili database seed completed!');
}

main()
  .catch((e) => {
    console.error('❌ Error seeding database:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
