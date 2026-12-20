import data from './data/tr-il-ilce.json';

export interface Province {
  plate: number;
  name: string;
  districts: readonly string[];
}

/** 81 il and their ilçeler, ordered by plate code. Source: packages/shared/src/data/tr-il-ilce.json */
export const PROVINCES: readonly Province[] = data;

const byName = new Map(PROVINCES.map((p) => [p.name, p]));

export function provinceNames(): string[] {
  return [...PROVINCES].map((p) => p.name).sort((a, b) => a.localeCompare(b, 'tr'));
}

export function districtsOf(province: string): readonly string[] {
  return byName.get(province)?.districts ?? [];
}

export function isValidProvince(province: string): boolean {
  return byName.has(province);
}

export function isValidDistrict(province: string, district: string): boolean {
  return districtsOf(province).includes(district);
}
