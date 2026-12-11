import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class GeoService {
  constructor(private prisma: PrismaService) {}

  async getWilayas(activeOnly: boolean = false) {
    return this.prisma.wilaya.findMany({
      where: activeOnly ? { isActive: true } : undefined,
      orderBy: { code: 'asc' },
    });
  }

  async getWilayaByCode(code: number) {
    const wilaya = await this.prisma.wilaya.findUnique({
      where: { code },
      include: {
        communes: {
          orderBy: { nameFr: 'asc' },
        },
      },
    });

    if (!wilaya) {
      throw new NotFoundException(`Wilaya with code ${code} not found`);
    }

    return wilaya;
  }

  async getCommunesByWilaya(wilayaCode: number, activeOnly: boolean = false) {
    return this.prisma.commune.findMany({
      where: {
        wilayaCode,
        ...(activeOnly ? { isActive: true } : {}),
      },
      orderBy: { nameFr: 'asc' },
    });
  }
}
