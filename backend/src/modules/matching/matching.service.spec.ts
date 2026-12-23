import { Test, TestingModule } from '@nestjs/testing';
import { MatchingService } from './matching.service';
import { PrismaService } from '../../database/prisma.service';

describe('MatchingService Unit Tests', () => {
  let service: MatchingService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      serviceRequest: { findUnique: jest.fn() },
      $queryRawUnsafe: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MatchingService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<MatchingService>(MatchingService);
  });

  it('should enforce KYC approval and active wilaya/commune in getLeadsForPro SQL and map camelCase nested structure', async () => {
    const createdAt = new Date('2026-12-17T00:00:00Z');
    const expiresAt = new Date('2026-12-18T00:00:00Z');

    prisma.$queryRawUnsafe.mockResolvedValue([
      {
        id: 'req-uuid-1',
        service_id: 'srv-uuid-1',
        service_slug: 'plomberie-generale',
        service_name_fr: 'Plomberie Sanitaire & Chauffage',
        service_name_ar: 'خدمات السباكة والغاز',
        base_lead_credits: 10,
        wilaya_code: 7,
        wilaya_name_fr: 'Biskra',
        wilaya_name_ar: 'بسكرة',
        commune_id: 3,
        commune_name_fr: 'Chetma',
        commune_name_ar: 'شتمة',
        urgency: 'EMERGENCY',
        intake_responses: { issue_type: 'LEAK' },
        voice_note_url: null,
        photo_urls: ['/uploads/images/leak.jpg'],
        status: 'OPEN',
        max_quotes_allowed: 4,
        quotes_received_count: 1,
        created_at: createdAt,
        expires_at: expiresAt,
        distance_km: 6.4,
        existing_chat_room_id: 'room-uuid-1',
      },
    ]);

    const leads = await service.getLeadsForPro('pro-uuid-1');

    const sql: string = prisma.$queryRawUnsafe.mock.calls[0][0];
    expect(sql).toContain("p.kyc_status = 'APPROVED'");
    expect(sql).toContain('u.is_active = TRUE');
    expect(sql).toContain('w.is_active = TRUE');
    expect(sql).toContain('c.is_active = TRUE');
    expect(sql).toContain('JOIN pro_profiles p ON p.id = $1::uuid');

    expect(leads).toEqual([
      {
        id: 'req-uuid-1',
        urgency: 'EMERGENCY',
        status: 'OPEN',
        createdAt,
        expiresAt,
        distanceKm: 6.4,
        existingChatRoomId: 'room-uuid-1',
        intakeResponses: { issue_type: 'LEAK' },
        voiceNoteUrl: null,
        photoUrls: ['/uploads/images/leak.jpg'],
        maxQuotesAllowed: 4,
        quotesReceivedCount: 1,
        service: {
          id: 'srv-uuid-1',
          slug: 'plomberie-generale',
          nameFr: 'Plomberie Sanitaire & Chauffage',
          nameAr: 'خدمات السباكة والغاز',
          baseLeadCredits: 10,
        },
        wilaya: {
          code: 7,
          nameFr: 'Biskra',
          nameAr: 'بسكرة',
        },
        commune: {
          id: 3,
          nameFr: 'Chetma',
          nameAr: 'شتمة',
        },
      },
    ]);
  });

  it('should check KYC, active geo, and spatial match in isProEligibleForRequest', async () => {
    prisma.$queryRawUnsafe.mockResolvedValueOnce([{ id: 'req-uuid-1' }]);
    const eligible = await service.isProEligibleForRequest('pro-uuid-1', 'req-uuid-1');
    expect(eligible).toBe(true);
    const sql: string = prisma.$queryRawUnsafe.mock.calls[0][0];
    expect(sql).toContain("p.kyc_status = 'APPROVED'");
    expect(sql).toContain('ST_DWithin');
    expect(sql).toContain('pro_commune_coverage');

    prisma.$queryRawUnsafe.mockResolvedValueOnce([]);
    const notEligible = await service.isProEligibleForRequest('pro-uuid-2', 'req-uuid-1');
    expect(notEligible).toBe(false);
  });
});
