import { slugify } from './slug.util.js';

describe('slugify', () => {
  it('транслитерирует кириллицу в латиницу', () => {
    expect(slugify('Золотое кольцо России')).toBe('zolotoe-koltso-rossii');
    expect(slugify('Карельские водопады')).toBe('karelskie-vodopady');
    expect(slugify('Щигры')).toBe('schigry');
    expect(slugify('Югория')).toBe('yugoriya');
  });

  it('сохраняет латиницу и цифры, приводит регистр', () => {
    expect(slugify('Hotel Aurora 5')).toBe('hotel-aurora-5');
  });

  it('заменяет пробелы и спецсимволы на дефисы, схлопывает повторы', () => {
    expect(slugify('Чёрное  море — отдых!')).toBe('chyornoe-more-otdykh');
    expect(slugify('---test---')).toBe('test');
  });

  it('возвращает пустую строку для названия без букв и цифр', () => {
    expect(slugify('!!!')).toBe('');
  });
});
