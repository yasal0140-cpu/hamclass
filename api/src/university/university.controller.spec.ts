import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import UniversityController from './university.controller';
import UniversityService from './university.service';

const mockUniversityService = {
  listUniversities: jest.fn(),
};

describe('UniversityController', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UniversityController],
      providers: [
        {
          provide: UniversityService,
          useValue: mockUniversityService,
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/v1/universities', () => {
    it('returns active universities without authentication (public endpoint)', async () => {
      const universities = [
        { id: 'uni-1', name: 'University of Tehran', city: 'Tehran' },
        { id: 'uni-2', name: 'Tehran University', city: 'Tehran' },
      ];
      mockUniversityService.listUniversities.mockResolvedValue(universities);

      const response = await request(app.getHttpServer())
        .get('/api/v1/universities?search=')
        .expect(200);

      expect(response.body).toEqual(universities);
      expect(mockUniversityService.listUniversities).toHaveBeenCalledWith('');
    });

    it('returns all active universities when search is empty string', async () => {
      mockUniversityService.listUniversities.mockResolvedValue([]);

      await request(app.getHttpServer())
        .get('/api/v1/universities')
        .expect(200);

      expect(mockUniversityService.listUniversities).toHaveBeenCalledWith(undefined);
    });
  });
});
