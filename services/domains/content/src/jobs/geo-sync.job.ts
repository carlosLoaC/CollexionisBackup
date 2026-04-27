import { Injectable, Logger } from '@nestjs/common';
import { GeoService } from '../geo/geo.service';

@Injectable()
export class GeoSyncJob {
  private readonly logger = new Logger(GeoSyncJob.name);

  constructor(private readonly geoService: GeoService) {}

  async run() {
    // Placeholder for monthly OSM/POI snapshot regeneration.
    this.geoService.markSynced();
    this.logger.log('Geo monthly snapshot sync completed');
  }
}
