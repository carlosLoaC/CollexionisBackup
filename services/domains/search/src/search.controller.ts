import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { SearchAccessGuard } from './guards/search-access.guard';
import { SearchService } from './search.service';

@ApiTags('search')
@Controller('search')
@UseGuards(SearchAccessGuard)
export class SearchController {
  constructor(private searchService: SearchService) {}

  /**
   * Búsqueda global
   */
  @Get('global')
  @ApiQuery({ name: 'q', description: 'Search query', example: 'pokemon' })
  @ApiQuery({ name: 'limit', description: 'Results limit', required: false, example: 50 })
  @ApiQuery({ name: 'offset', description: 'Results offset', required: false, example: 0 })
  @ApiQuery({ name: 'context', description: 'Active tab/panel context for result prioritization', required: false, example: 'MyCollections' })
  async globalSearch(
    @Query('q') query: string,
    @Query('limit') limit?: number,
    @Query('offset') offset?: number,
    @Query('context') context?: string,
  ) {
    const page = await this.searchService.globalSearch(query, limit, context, offset);
    return {
      success: true,
      query,
      context: context || null,
      count: page.results.length,
      total: page.total,
      limit: Math.max(1, Math.min(100, Number(limit) || 50)),
      offset: Math.max(0, Number(offset) || 0),
      hasMore: page.hasMore,
      results: page.results,
    };
  }
}
