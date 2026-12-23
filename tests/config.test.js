import { describe, expect, test } from 'bun:test';
import {
  CATEGORIES,
  CATEGORY_ORDER,
  CONSUMABLE_CATEGORIES,
  PERSONA_MASK,
} from '../lib/config.js';

describe('category taxonomy', () => {
  test('the canonical order has all six categories, including Ahorros', () => {
    expect(CATEGORY_ORDER).toEqual([
      'Recibos',
      'Ahorros',
      'Super',
      'Comida',
      'Viajes',
      'Extras',
    ]);
  });

  test('every category has display metadata', () => {
    for (const categoria of CATEGORY_ORDER) {
      expect(CATEGORIES[categoria]).toBeDefined();
      expect(CATEGORIES[categoria].label).toBe(categoria);
      expect(CATEGORIES[categoria].color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  test('only Super, Comida, Viajes and Extras are consumable', () => {
    expect(CONSUMABLE_CATEGORIES).toEqual(['Super', 'Comida', 'Viajes', 'Extras']);
    expect(CONSUMABLE_CATEGORIES).not.toContain('Recibos');
    expect(CONSUMABLE_CATEGORIES).not.toContain('Ahorros');
  });
});

describe('Categorías flow cards', () => {
  test('Delivery is part of the Casa bucket', () => {
    expect(PERSONA_MASK.Delivery).toBe('Casa');
  });
});
