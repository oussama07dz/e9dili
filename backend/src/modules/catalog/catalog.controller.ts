import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { CatalogService } from './catalog.service';

@ApiTags('Catalog & Services')
@Controller()
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Get('categories')
  @ApiOperation({ summary: 'List all active categories with their services' })
  @ApiResponse({ status: 200, description: 'Categories with active services' })
  async getCategories() {
    return this.catalogService.getCategories();
  }

  @Get('services')
  @ApiOperation({ summary: 'List all active home maintenance services' })
  @ApiResponse({ status: 200, description: 'List of services with category details' })
  async getServices() {
    return this.catalogService.getServices();
  }

  @Get('services/:slug')
  @ApiOperation({ summary: 'Get service details by slug' })
  @ApiParam({ name: 'slug', example: 'reparation-climatiseur' })
  @ApiResponse({ status: 200, description: 'Service details' })
  @ApiResponse({ status: 404, description: 'Service not found' })
  async getServiceBySlug(@Param('slug') slug: string) {
    return this.catalogService.getServiceBySlug(slug);
  }

  @Get('services/:slug/intake')
  @ApiOperation({ summary: 'Get dynamic JSONSchema questionnaire for intake wizard' })
  @ApiParam({ name: 'slug', example: 'reparation-climatiseur' })
  @ApiResponse({ status: 200, description: 'JSONSchema questionnaire with French/Arabic options' })
  @ApiResponse({ status: 404, description: 'Service not found' })
  async getServiceIntakeSchema(@Param('slug') slug: string) {
    return this.catalogService.getServiceIntakeSchema(slug);
  }
}
