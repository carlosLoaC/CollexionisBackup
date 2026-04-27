import { Test, TestingModule } from '@nestjs/testing';
import { SearchAccessGuard } from '../src/guards/search-access.guard';
import { SearchController } from '../src/search.controller';
import { SearchService } from '../src/search.service';

describe('SearchController', () => {
  let controller: SearchController;

  const searchServiceMock = {
    globalSearch: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SearchController],
      providers: [{ provide: SearchService, useValue: searchServiceMock }],
    })
      .overrideGuard(SearchAccessGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<SearchController>(SearchController);
    jest.clearAllMocks();
  });

  it('returns wrapped paged global results', async () => {
    searchServiceMock.globalSearch.mockResolvedValueOnce({
      results: [{ id: '1', type: 'collection', name: 'Alpha', score: 0.9 }],
      total: 4,
      hasMore: true,
    });

    const response = await controller.globalSearch('alpha', 1 as any, 2 as any, 'MyCollections');

    expect(searchServiceMock.globalSearch).toHaveBeenCalledWith('alpha', 1, 'MyCollections', 2);
    expect(response).toEqual(
      expect.objectContaining({
        success: true,
        query: 'alpha',
        context: 'MyCollections',
        count: 1,
        total: 4,
        limit: 1,
        offset: 2,
        hasMore: true,
      }),
    );
  });

  it('normalizes invalid pagination params in response payload', async () => {
    searchServiceMock.globalSearch.mockResolvedValueOnce({ results: [], total: 0, hasMore: false });

    const response = await controller.globalSearch('ab', -10 as any, -1 as any, undefined);

    expect(response.limit).toBe(1);
    expect(response.offset).toBe(0);
    expect(response.context).toBeNull();
  });
});
