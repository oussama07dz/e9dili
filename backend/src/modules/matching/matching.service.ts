import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

export interface MatchedProResult {
  pro_id: string;
  user_id: string;
  phone_number: string;
  business_name: string;
  subscription_tier: string;
  rating_avg: number;
  distance_km: number;
}

export interface RawProLeadRow {
  id: string;
  service_id: string;
  service_slug: string;
  service_name_fr: string;
  service_name_ar: string;
  base_lead_credits: number;
  wilaya_code: number;
  wilaya_name_fr: string;
  wilaya_name_ar: string;
  commune_id: number;
  commune_name_fr: string;
  commune_name_ar: string;
  urgency: string;
  intake_responses: any;
  voice_note_url: string | null;
  photo_urls: string[];
  status: string;
  max_quotes_allowed: number;
  quotes_received_count: number;
  created_at: Date;
  expires_at: Date;
  distance_km: number;
  existing_chat_room_id: string | null;
}

export interface ProLeadResult {
  id: string;
  urgency: string;
  status: string;
  createdAt: Date;
  expiresAt: Date;
  distanceKm: number;
  existingChatRoomId: string | null;
  intakeResponses: any;
  voiceNoteUrl: string | null;
  photoUrls: string[];
  maxQuotesAllowed: number;
  quotesReceivedCount: number;
  service: {
    id: string;
    slug: string;
    nameFr: string;
    nameAr: string;
    baseLeadCredits: number;
  };
  wilaya: {
    code: number;
    nameFr: string;
    nameAr: string;
  };
  commune: {
    id: number;
    nameFr: string;
    nameAr: string;
  };
}

@Injectable()
export class MatchingService {
  constructor(private prisma: PrismaService) {}

  /**
   * PostGIS Spatial Query to find eligible, approved pros within coverage radius
   * or who explicitly cover the commune.
   * Coordinate order invariant: ST_MakePoint(longitude, latitude) SRID 4326
   */
  async findMatchingProsForRequest(requestId: string): Promise<MatchedProResult[]> {
    const request = await this.prisma.serviceRequest.findUnique({
      where: { id: requestId },
      select: {
        id: true,
        serviceId: true,
        communeId: true,
        latitude: true,
        longitude: true,
        wilaya: { select: { isActive: true } },
        commune: { select: { isActive: true } },
      },
    });

    if (!request) {
      throw new NotFoundException(`Request ${requestId} not found`);
    }

    if (!request.wilaya?.isActive || !request.commune?.isActive) {
      return [];
    }

    const matchedPros = await this.prisma.$queryRawUnsafe<MatchedProResult[]>(
      `
      SELECT 
          p.id AS pro_id,
          p.user_id,
          u.phone_number,
          p.business_name,
          p.subscription_tier,
          p.rating_avg,
          ROUND(
            (ST_Distance(
              ST_SetSRID(ST_MakePoint(p.longitude, p.latitude), 4326)::geography,
              ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
            ) / 1000.0)::numeric, 1
          )::float AS distance_km
      FROM pro_profiles p
      JOIN users u ON u.id = p.user_id
      JOIN pro_services ps ON ps.pro_id = p.id
      JOIN wilayas pw ON pw.code = p.wilaya_code
      JOIN communes pc ON pc.id = p.commune_id
      WHERE 
          ps.service_id = $3::uuid
          AND u.is_active = TRUE
          AND p.is_available = TRUE
          AND p.kyc_status = 'APPROVED'
          AND pw.is_active = TRUE
          AND pc.is_active = TRUE
          AND (
            EXISTS (
              SELECT 1 FROM pro_commune_coverage pcc 
              WHERE pcc.pro_id = p.id AND pcc.commune_id = $4
            )
            OR
            ST_DWithin(
              ST_SetSRID(ST_MakePoint(p.longitude, p.latitude), 4326)::geography,
              ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
              p.coverage_radius_km * 1000
            )
          )
      ORDER BY 
          CASE WHEN p.subscription_tier != 'FREE' THEN 0 ELSE 1 END ASC,
          p.rating_avg DESC,
          distance_km ASC
      LIMIT 20;
      `,
      request.longitude, // $1: Longitude FIRST
      request.latitude,  // $2: Latitude SECOND
      request.serviceId, // $3: Service UUID
      request.communeId, // $4: Commune ID
    );

    return matchedPros;
  }

  /**
   * PostGIS Spatial Query to get incoming leads feed for an artisan.
   * Enforces Anti-Disintermediation: Never returns customer contact or full address notes.
   */
  async getLeadsForPro(proProfileId: string): Promise<ProLeadResult[]> {
    const rows = await this.prisma.$queryRawUnsafe<RawProLeadRow[]>(
      `
      SELECT 
          r.id,
          r.service_id,
          r.wilaya_code,
          r.commune_id,
          r.urgency,
          r.intake_responses,
          r.voice_note_url,
          r.photo_urls,
          r.status,
          r.max_quotes_allowed,
          r.quotes_received_count,
          r.created_at,
          r.expires_at,
          s.name_fr AS service_name_fr,
          s.name_ar AS service_name_ar,
          s.slug AS service_slug,
          s.base_lead_credits,
          c.name_fr AS commune_name_fr,
          c.name_ar AS commune_name_ar,
          w.name_fr AS wilaya_name_fr,
          w.name_ar AS wilaya_name_ar,
          ROUND(
            (ST_Distance(
              ST_SetSRID(ST_MakePoint(p.longitude, p.latitude), 4326)::geography,
              ST_SetSRID(ST_MakePoint(r.longitude, r.latitude), 4326)::geography
            ) / 1000.0)::numeric, 1
          )::float AS distance_km,
          cr.id AS existing_chat_room_id
      FROM service_requests r
      JOIN services s ON s.id = r.service_id
      JOIN communes c ON c.id = r.commune_id
      JOIN wilayas w ON w.code = r.wilaya_code
      JOIN pro_profiles p ON p.id = $1::uuid
      JOIN users u ON u.id = p.user_id
      JOIN pro_services ps ON ps.service_id = r.service_id AND ps.pro_id = p.id
      LEFT JOIN chat_rooms cr ON cr.request_id = r.id AND cr.pro_id = p.id
      WHERE 
          u.is_active = TRUE
          AND p.is_available = TRUE
          AND p.kyc_status = 'APPROVED'
          AND w.is_active = TRUE
          AND c.is_active = TRUE
          AND r.status = 'OPEN'
          AND r.expires_at > NOW()
          AND r.quotes_received_count < r.max_quotes_allowed
          AND NOT EXISTS (
            SELECT 1 FROM quotes q WHERE q.request_id = r.id AND q.pro_id = p.id
          )
          AND (
            EXISTS (
              SELECT 1 FROM pro_commune_coverage pcc 
              WHERE pcc.pro_id = p.id AND pcc.commune_id = r.commune_id
            )
            OR
            ST_DWithin(
              ST_SetSRID(ST_MakePoint(p.longitude, p.latitude), 4326)::geography,
              ST_SetSRID(ST_MakePoint(r.longitude, r.latitude), 4326)::geography,
              p.coverage_radius_km * 1000
            )
          )
      ORDER BY 
          CASE WHEN r.urgency = 'EMERGENCY' THEN 0 ELSE 1 END ASC,
          distance_km ASC,
          r.created_at DESC
      LIMIT 50;
      `,
      proProfileId,
    );

    return rows.map((row) => ({
      id: row.id,
      urgency: row.urgency,
      status: row.status,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      distanceKm: Number(row.distance_km ?? 0),
      existingChatRoomId: row.existing_chat_room_id || null,
      intakeResponses: row.intake_responses || {},
      voiceNoteUrl: row.voice_note_url || null,
      photoUrls: Array.isArray(row.photo_urls) ? row.photo_urls : [],
      maxQuotesAllowed: Number(row.max_quotes_allowed),
      quotesReceivedCount: Number(row.quotes_received_count),
      service: {
        id: row.service_id,
        slug: row.service_slug,
        nameFr: row.service_name_fr,
        nameAr: row.service_name_ar,
        baseLeadCredits: Number(row.base_lead_credits ?? 10),
      },
      wilaya: {
        code: Number(row.wilaya_code),
        nameFr: row.wilaya_name_fr,
        nameAr: row.wilaya_name_ar,
      },
      commune: {
        id: Number(row.commune_id),
        nameFr: row.commune_name_fr,
        nameAr: row.commune_name_ar,
      },
    }));
  }

  /**
   * Checks whether an approved artisan is spatially and service-eligible to
   * initiate a pre-offer chat on an open service request.
   * Coordinate order invariant: ST_MakePoint(longitude, latitude) SRID 4326
   */
  async isProEligibleForRequest(proProfileId: string, requestId: string): Promise<boolean> {
    const rows = await this.prisma.$queryRawUnsafe<Array<{ id: string }>>(
      `
      SELECT r.id
      FROM service_requests r
      JOIN communes c ON c.id = r.commune_id
      JOIN wilayas w ON w.code = r.wilaya_code
      JOIN pro_profiles p ON p.id = $1::uuid
      JOIN users u ON u.id = p.user_id
      JOIN pro_services ps ON ps.service_id = r.service_id AND ps.pro_id = p.id
      WHERE
          r.id = $2::uuid
          AND u.is_active = TRUE
          AND p.is_available = TRUE
          AND p.kyc_status = 'APPROVED'
          AND w.is_active = TRUE
          AND c.is_active = TRUE
          AND r.status IN ('OPEN', 'QUOTED')
          AND r.expires_at > NOW()
          AND r.quotes_received_count < r.max_quotes_allowed
          AND (
            EXISTS (
              SELECT 1 FROM pro_commune_coverage pcc
              WHERE pcc.pro_id = p.id AND pcc.commune_id = r.commune_id
            )
            OR
            ST_DWithin(
              ST_SetSRID(ST_MakePoint(p.longitude, p.latitude), 4326)::geography,
              ST_SetSRID(ST_MakePoint(r.longitude, r.latitude), 4326)::geography,
              p.coverage_radius_km * 1000
            )
          )
      LIMIT 1;
      `,
      proProfileId,
      requestId,
    );

    return Array.isArray(rows) && rows.length > 0;
  }
}
