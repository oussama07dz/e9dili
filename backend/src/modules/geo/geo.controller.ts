import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { GeoService } from './geo.service';

@Controller('geo')
export class GeoController {
  constructor(private readonly geoService: GeoService) {}

  @Get('wilayas')
  async getWilayas(@Query('activeOnly') activeOnly?: string) {
    const isActive = activeOnly === 'true';
    return this.geoService.getWilayas(isActive);
  }

  @Get('wilayas/:code')
  async getWilayaByCode(@Param('code', ParseIntPipe) code: number) {
    return this.geoService.getWilayaByCode(code);
  }

  @Get('wilayas/:code/communes')
  async getCommunesByWilaya(
    @Param('code', ParseIntPipe) code: number,
    @Query('activeOnly') activeOnly?: string,
  ) {
    const isActive = activeOnly === 'true';
    return this.geoService.getCommunesByWilaya(code, isActive);
  }
}
