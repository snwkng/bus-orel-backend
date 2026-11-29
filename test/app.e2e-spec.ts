import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { getConnectionToken } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { AllExceptionsFilter } from '../src/common/filters/http-exception.filter.js';

describe('App (e2e, mongodb-memory-server)', () => {
  let app: INestApplication;
  let mms: MongoMemoryServer;
  let connection: Connection;

  const admin = { username: 'admin', password: 'pass12345' };
  let accessToken: string;
  let refreshToken: string;

  beforeAll(async () => {
    mms = await MongoMemoryServer.create({
      auth: { enable: true, customRootName: 'e2e', customRootPwd: 'e2e-pass' },
    });
    const url = new URL(mms.getUri());

    Object.assign(process.env, {
      NODE_ENV: 'test',
      PORT: '3000',
      MONGODB_HOST: url.hostname,
      MONGODB_PORT: url.port,
      MONGODB_DATABASE_NAME: 'bus-orel-e2e',
      MONGODB_USERNAME: 'e2e',
      MONGODB_PASSWORD: 'e2e-pass',
      JWT_SECRET: 'e2e-jwt-secret',
      JWT_REFRESH_SECRET: 'e2e-refresh-secret',
      ALLOWED_ORIGINS: 'http://localhost:3000',
      AWS_S3_BUCKET: 'e2e',
      AWS_S3_REGION: 'ru-central1',
      AWS_S3_ENDPOINT: 'https://s3.example.com',
      AWS_ACCESS_KEY: 'e2e',
      AWS_SECRET_KEY: 'e2e',
    });

    // ConfigModule.forRoot валидирует env при импорте модуля,
    // поэтому AppModule импортируем динамически — после установки env
    const { AppModule } = await import('../src/app.module.js');
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();

    connection = moduleRef.get(getConnectionToken());
    await connection.db!.collection('users').insertOne({
      username: admin.username,
      password: await bcrypt.hash(admin.password, 10),
    });
  });

  afterAll(async () => {
    await app?.close();
    await mms?.stop();
  });

  describe('публичные эндпоинты', () => {
    it('GET /api/hotels — пустой список в формате { success, data, meta }', async () => {
      const res = await request(app.getHttpServer()).get('/api/hotels');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toEqual([]);
      expect(res.body.meta.pagination).toMatchObject({
        total: 0,
        page: 1,
        limit: 20,
      });
    });

    it('GET /api/hotels/:id с неизвестным slug — 404 с контрактом ошибки', async () => {
      const res = await request(app.getHttpServer()).get('/api/hotels/bad-id');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.data).toBeNull();
      expect(res.body.error.statusCode).toBe(404);
      expect(res.body.error.message).toEqual(['Страница не найдена']);
    });

    it('GET /api/excursions — пустой список', async () => {
      const res = await request(app.getHttpServer()).get('/api/excursions');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toEqual([]);
    });
  });

  describe('auth flow', () => {
    it('login с неверным паролем — 401', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ username: admin.username, password: 'wrong' });

      expect(res.status).toBe(401);
    });

    it('admin-эндпоинт без токена — 401', async () => {
      const res = await request(app.getHttpServer()).get('/api/admin/hotels');

      expect(res.status).toBe(401);
    });

    it('login — возвращает пару токенов', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send(admin);

      expect(res.status).toBe(202);
      expect(res.body.data.access_token).toEqual(expect.any(String));
      expect(res.body.data.refresh_token).toEqual(expect.any(String));

      accessToken = res.body.data.access_token;
      refreshToken = res.body.data.refresh_token;
    });

    it('refresh — ротация токенов', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Authorization', `Bearer ${refreshToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.access_token).toEqual(expect.any(String));
      expect(res.body.data.refresh_token).toEqual(expect.any(String));

      accessToken = res.body.data.access_token;
      refreshToken = res.body.data.refresh_token;
    });

    it('logout — refresh-токен отзывается', async () => {
      const logoutRes = await request(app.getHttpServer())
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${accessToken}`);
      expect(logoutRes.status).toBe(200);

      const refreshRes = await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Authorization', `Bearer ${refreshToken}`);
      expect(refreshRes.status).toBe(401);
    });
  });

  describe('hotels: admin CRUD + публичная видимость', () => {
    let hotelId: string;

    const hotelPayload = {
      name: 'Аврора',
      type: 'Гостиница',
      minPrice: 9100,
      registryNumber: 'CSO7772222',
      seaType: 'Черное море',
      rooms: [{ name: 'Стандарт', type: 'Стандарт', capacity: 2 }],
    };

    it('login для admin-операций', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send(admin);

      expect(res.status).toBe(202);
      accessToken = res.body.data.access_token;
    });

    it('POST /api/admin/hotels — создаёт отель (published: false)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/admin/hotels')
        .set('Authorization', `Bearer ${accessToken}`)
        .send(hotelPayload);

      expect(res.status).toBe(201);
      expect(res.body.data.name).toBe('Аврора');
      expect(res.body.data.published).toBe(false);
      // ЧПУ генерируется из названия при создании (FEAT-020)
      expect(res.body.data.slug).toBe('avrora');

      hotelId = res.body.data._id;
    });

    it('POST /api/admin/hotels с лишним полем — 400 (forbidNonWhitelisted)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/admin/hotels')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ ...hotelPayload, hackerField: true });

      expect(res.status).toBe(400);
    });

    it('POST /api/admin/hotels без обязательных полей — 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/admin/hotels')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Без комнат' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('неопубликованный отель не виден в публичном списке', async () => {
      const res = await request(app.getHttpServer()).get('/api/hotels');

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
      expect(res.body.meta.pagination.total).toBe(0);
    });

    it('PATCH /api/admin/hotels/published/:id — публикация', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/api/admin/hotels/published/${hotelId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ published: true });

      expect(res.status).toBe(200);
      expect(res.body.data.published).toBe(true);
    });

    it('опубликованный отель появляется в публичном списке и детальной', async () => {
      const listRes = await request(app.getHttpServer()).get('/api/hotels');
      expect(listRes.status).toBe(200);
      expect(listRes.body.data).toHaveLength(1);
      expect(listRes.body.data[0].name).toBe('Аврора');
      expect(listRes.body.meta.pagination.total).toBe(1);
      // проекция списка — только поля карточки (IMP-005)
      expect(listRes.body.data[0].rooms).toBeUndefined();
      expect(listRes.body.data[0].type).toBeUndefined();
      expect(listRes.body.data[0].images?.length ?? 0).toBeLessThanOrEqual(1);

      const oneRes = await request(app.getHttpServer()).get(
        `/api/hotels/${hotelId}`,
      );
      expect(oneRes.status).toBe(200);
      expect(oneRes.body.data.name).toBe('Аврора');
      // детальная отдаёт документ целиком
      expect(oneRes.body.data.rooms).toHaveLength(1);

      // ЧПУ: детальная доступна и по slug (FEAT-020)
      const slugRes = await request(app.getHttpServer()).get(
        '/api/hotels/avrora',
      );
      expect(slugRes.status).toBe(200);
      expect(slugRes.body.data._id).toBe(hotelId);
    });

    it('DELETE /api/admin/hotels/:id — удаление', async () => {
      const res = await request(app.getHttpServer())
        .delete(`/api/admin/hotels/${hotelId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.deletedCount).toBe(1);

      const listRes = await request(app.getHttpServer()).get('/api/hotels');
      expect(listRes.body.meta.pagination.total).toBe(0);
    });
  });

  describe('excursions: поиск в админке по name/type/cities', () => {
    const futureDate = new Date('2099-07-01');

    const excursionTemplate = {
      description: ['День 1'],
      images: [],
      documentName: [],
      thePriceIncludes: [],
      additionallyPaid: [],
      duration: 5,
      price: 10000,
    };

    beforeAll(async () => {
      await connection.db!.collection('excursions').insertMany([
        {
          ...excursionTemplate,
          name: 'Золотое кольцо',
          slug: 'zolotoe-koltso',
          type: 'Обзорная',
          cities: ['Москва', 'Владимир'],
          excursionStartDates: [futureDate],
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          ...excursionTemplate,
          name: 'Карельские водопады',
          type: 'Природная',
          cities: ['Петрозаводск'],
          excursionStartDates: [futureDate],
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ]);
      // справочник типов (FEAT-019): types-list и витрина главной читают его,
      // «Скрытая» — активный тип без экскурсий (не должен попадать в публичные выборки)
      await connection.db!.collection('excursion-types').insertMany([
        {
          name: 'Обзорная',
          active: true,
          showOnHome: true,
          homeOrder: 2,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          name: 'Природная',
          active: true,
          showOnHome: true,
          homeOrder: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          name: 'Скрытая',
          active: true,
          showOnHome: true,
          homeOrder: 0,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ]);
    });

    const search = (q: string) =>
      request(app.getHttpServer())
        .get(`/api/admin/excursions?search=${encodeURIComponent(q)}`)
        .set('Authorization', `Bearer ${accessToken}`);

    it('находит по подстроке в названии', async () => {
      const res = await search('кольцо');

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].name).toBe('Золотое кольцо');
      // проекция списка — без тяжёлых текстовых полей (IMP-005)
      expect(res.body.data[0].description).toBeUndefined();
      expect(res.body.data[0].thePriceIncludes).toBeUndefined();
    });

    it('находит по типу экскурсии', async () => {
      const res = await search('природная');

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].name).toBe('Карельские водопады');
    });

    it('находит по городу маршрута', async () => {
      const res = await search('владимир');

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].name).toBe('Золотое кольцо');
    });

    it('возвращает пустой список при отсутствии совпадений', async () => {
      const res = await search('несуществующее');

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
      expect(res.body.meta.pagination.total).toBe(0);
    });
  });

  describe('excursions: публичный фильтр по типу и types-list', () => {
    // Фикстуры (Обзорная/Природная с будущими датами) вставлены в beforeAll
    // предыдущего describe и общие на весь файл

    it('GET /api/excursions?type= — точное совпадение по типу', async () => {
      const res = await request(app.getHttpServer()).get(
        `/api/excursions?type=${encodeURIComponent('Обзорная')}`,
      );

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].name).toBe('Золотое кольцо');
      expect(res.body.meta.pagination.total).toBe(1);
      // проекция списка — только поля карточки (IMP-005) + type для бейджа (IMP-030)
      expect(res.body.data[0].description).toBeUndefined();
      expect(res.body.data[0].type).toBe('Обзорная');
      expect(res.body.data[0].images?.length ?? 0).toBeLessThanOrEqual(1);
      // slug в публичной list-проекции (FEAT-020)
      expect(res.body.data[0].slug).toBe('zolotoe-koltso');
    });

    it('GET /api/excursions/:slug — детальная по ЧПУ (FEAT-020)', async () => {
      const res = await request(app.getHttpServer()).get(
        '/api/excursions/zolotoe-koltso',
      );

      expect(res.status).toBe(200);
      expect(res.body.data.name).toBe('Золотое кольцо');
    });

    it('GET /api/excursions?type= — регистрозависим, другой регистр не находит', async () => {
      const res = await request(app.getHttpServer()).get(
        `/api/excursions?type=${encodeURIComponent('обзорная')}`,
      );

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
      expect(res.body.meta.pagination.total).toBe(0);
    });

    it('GET /api/excursions/types-list — без авторизации, формат SelectItemDto[]', async () => {
      const res = await request(app.getHttpServer()).get(
        '/api/excursions/types-list',
      );

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      // справочник отдаёт порядок по homeOrder — сравниваем множество имён
      const names = res.body.data
        .map((item: { name: string }) => item.name)
        .sort();
      expect(names).toEqual(['Обзорная', 'Природная']);
      expect(res.body.data[0]).toMatchObject({ id: expect.any(Number) });
    });
  });

  describe('excursion-types: витрина главной (FEAT-019)', () => {
    it('GET /api/excursion-types/home — без авторизации, сортировка по homeOrder', async () => {
      const res = await request(app.getHttpServer()).get(
        '/api/excursion-types/home',
      );

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toContain('max-age=3600');
      // Природная (homeOrder 1) раньше Обзорной (2);
      // «Скрытая» без актуальных экскурсий не попадает в витрину
      const names = res.body.data.map((item: { name: string }) => item.name);
      expect(names).toEqual(['Природная', 'Обзорная']);
      expect(res.body.data[0]).toMatchObject({
        name: 'Природная',
        homeOrder: 1,
      });
    });
  });

  describe('excursion-types: admin CRUD и валидация типа экскурсии (FEAT-019)', () => {
    const excursionPayload = {
      name: 'Тестовая экскурсия',
      description: ['День 1'],
      type: 'Обзорная',
      duration: 1,
      price: 3000,
      excursionStartDates: ['2099-07-01'],
      cities: ['Орёл'],
    };

    let typeId: string;
    let excursionId: string;

    it('POST /api/admin/excursions с типом не из справочника — 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/admin/excursions')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ ...excursionPayload, type: 'Несуществующий' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('POST /api/admin/excursions с активным типом из справочника — 201', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/admin/excursions')
        .set('Authorization', `Bearer ${accessToken}`)
        .send(excursionPayload);

      expect(res.status).toBe(201);
      expect(res.body.data.type).toBe('Обзорная');
      // ЧПУ генерируется из названия при создании (FEAT-020)
      expect(res.body.data.slug).toBe('testovaya-ekskursiya');

      excursionId = res.body.data._id;
    });

    it('POST /api/admin/excursions с тем же названием — slug с суффиксом', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/admin/excursions')
        .set('Authorization', `Bearer ${accessToken}`)
        .send(excursionPayload);

      expect(res.status).toBe(201);
      expect(res.body.data.slug).toBe('testovaya-ekskursiya-2');

      // убираем дубль, чтобы не влиять на счётчики в следующих тестах
      await request(app.getHttpServer())
        .delete(`/api/admin/excursions/${res.body.data._id}`)
        .set('Authorization', `Bearer ${accessToken}`);
    });

    it('PUT /api/admin/excursions/:id с неизвестным типом — 400', async () => {
      const res = await request(app.getHttpServer())
        .put(`/api/admin/excursions/${excursionId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ type: 'Несуществующий' });

      expect(res.status).toBe(400);
    });

    it('POST /api/admin/excursion-types — создание типа', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/admin/excursion-types')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Паломническая', showOnHome: false, homeOrder: 5 });

      expect(res.status).toBe(201);
      expect(res.body.data.name).toBe('Паломническая');
      expect(res.body.data.active).toBe(true);

      typeId = res.body.data._id;
    });

    it('POST /api/admin/excursion-types с занятым названием — 409', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/admin/excursion-types')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Паломническая' });

      expect(res.status).toBe(409);
    });

    it('переименование типа каскадно обновляет экскурсии', async () => {
      const setTypeRes = await request(app.getHttpServer())
        .put(`/api/admin/excursions/${excursionId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ type: 'Паломническая' });
      expect(setTypeRes.status).toBe(200);

      const renameRes = await request(app.getHttpServer())
        .put(`/api/admin/excursion-types/${typeId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Паломнические' });
      expect(renameRes.status).toBe(200);
      expect(renameRes.body.data.name).toBe('Паломнические');

      const excursionRes = await request(app.getHttpServer())
        .get(`/api/admin/excursions/${excursionId}`)
        .set('Authorization', `Bearer ${accessToken}`);
      expect(excursionRes.body.data.type).toBe('Паломнические');
    });

    it('DELETE /api/admin/excursion-types/:id используемого типа — 409', async () => {
      const res = await request(app.getHttpServer())
        .delete(`/api/admin/excursion-types/${typeId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(409);
    });

    it('DELETE /api/admin/excursion-types/:id свободного типа — 200', async () => {
      const freeRes = await request(app.getHttpServer())
        .put(`/api/admin/excursions/${excursionId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ type: 'Обзорная' });
      expect(freeRes.status).toBe(200);

      const res = await request(app.getHttpServer())
        .delete(`/api/admin/excursion-types/${typeId}`)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.deletedCount).toBe(1);
    });

    it('GET /api/admin/excursion-types — пагинированный список', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/admin/excursion-types')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.meta.pagination.total).toBe(3);
      // сортировка по homeOrder, затем по имени
      const orders = res.body.data.map(
        (item: { homeOrder: number }) => item.homeOrder,
      );
      expect(orders).toEqual([0, 1, 2]);
    });

    it('GET /api/admin/excursion-types — счётчики экскурсий по типам', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/admin/excursion-types')
        .set('Authorization', `Bearer ${accessToken}`);

      expect(res.status).toBe(200);
      const byName = Object.fromEntries(
        res.body.data.map(
          (item: {
            name: string;
            excursionsCount: number;
            upcomingExcursionsCount: number;
          }) => [item.name, item],
        ),
      );
      // «Обзорная»: «Золотое кольцо» + «Тестовая экскурсия» (обе с будущими датами)
      expect(byName['Обзорная'].excursionsCount).toBe(2);
      expect(byName['Обзорная'].upcomingExcursionsCount).toBe(2);
      // «Природная»: «Карельские водопады» с будущей датой
      expect(byName['Природная'].excursionsCount).toBe(1);
      expect(byName['Природная'].upcomingExcursionsCount).toBe(1);
      // «Скрытая» — без экскурсий
      expect(byName['Скрытая'].excursionsCount).toBe(0);
      expect(byName['Скрытая'].upcomingExcursionsCount).toBe(0);
    });

    it('PUT /api/admin/excursion-types/order — пересортировка одним запросом', async () => {
      const listRes = await request(app.getHttpServer())
        .get('/api/admin/excursion-types')
        .set('Authorization', `Bearer ${accessToken}`);
      const ids = listRes.body.data
        .map((item: { _id: string }) => item._id)
        .reverse();

      const res = await request(app.getHttpServer())
        .put('/api/admin/excursion-types/order')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ ids });

      expect(res.status).toBe(200);

      const after = await request(app.getHttpServer())
        .get('/api/admin/excursion-types')
        .set('Authorization', `Bearer ${accessToken}`);
      expect(after.body.data.map((item: { _id: string }) => item._id)).toEqual(
        ids,
      );
      expect(
        after.body.data.map((item: { homeOrder: number }) => item.homeOrder),
      ).toEqual([0, 1, 2]);
    });

    it('PUT /api/admin/excursion-types/order с неизвестным id — 400', async () => {
      const res = await request(app.getHttpServer())
        .put('/api/admin/excursion-types/order')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ ids: ['507f1f77bcf86cd799439099'] });

      expect(res.status).toBe(400);
    });

    it('PUT /api/admin/excursion-types/order с некорректным id — 400', async () => {
      const res = await request(app.getHttpServer())
        .put('/api/admin/excursion-types/order')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ ids: ['not-an-object-id'] });

      expect(res.status).toBe(400);
    });
  });
});
