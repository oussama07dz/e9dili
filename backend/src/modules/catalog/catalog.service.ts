import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class CatalogService {
  constructor(private prisma: PrismaService) {}

  async getCategories() {
    return this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: 'asc' },
      include: {
        services: {
          where: { isActive: true },
          select: {
            id: true,
            slug: true,
            nameAr: true,
            nameFr: true,
            baseLeadCredits: true,
            isActive: true,
          },
        },
      },
    });
  }

  async getServices() {
    return this.prisma.service.findMany({
      where: { isActive: true },
      include: {
        category: {
          select: {
            id: true,
            slug: true,
            nameAr: true,
            nameFr: true,
            iconName: true,
          },
        },
      },
      orderBy: { nameFr: 'asc' },
    });
  }

  async getServiceBySlug(slug: string) {
    const service = await this.prisma.service.findUnique({
      where: { slug },
      include: {
        category: true,
      },
    });

    if (!service || !service.isActive) {
      throw new NotFoundException(`Service with slug '${slug}' not found`);
    }

    return service;
  }

  async getServiceIntakeSchema(slug: string) {
    const service = await this.getServiceBySlug(slug);
    return {
      serviceId: service.id,
      slug: service.slug,
      nameAr: service.nameAr,
      nameFr: service.nameFr,
      baseLeadCredits: service.baseLeadCredits,
      intakeSchema: service.intakeSchema,
    };
  }
}
