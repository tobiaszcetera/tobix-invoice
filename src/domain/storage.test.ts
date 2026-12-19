import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DATA_KEY,
  SETTINGS_KEY,
  deletePartyTemplate,
  getDefaultData,
  getDefaultSettings,
  loadData,
  loadSettings,
  parseAndValidateBackup,
  saveData,
  saveSettings,
  serializeBackup,
  upsertPartyTemplate,
  type StorageLike,
} from './storage.ts';
import { createEmptyParty } from './samples.ts';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

function createThrowingStorage(): StorageLike {
  return {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {
      throw new Error('SecurityError');
    },
  };
}

describe('storage (strictly 2 keys)', () => {
  it('saves and loads settings and data under exact two keys', () => {
    const storage = createMemoryStorage();
    const settings = {
      uiLocale: 'en' as const,
      defaultDocLocale: 'pl' as const,
      defaultCurrency: 'EUR' as const,
      lastSellerId: 'tpl-1',
    };
    const data = getDefaultData('pl', 'EUR');

    assert.equal(saveSettings(storage, settings), true);
    assert.equal(saveData(storage, data), true);

    assert.deepEqual([...storage.store.keys()].sort(), [DATA_KEY, SETTINGS_KEY].sort());

    const loadedSettings = loadSettings(storage);
    assert.equal(loadedSettings.ok, true);
    assert.deepEqual(loadedSettings.state, settings);

    const loadedData = loadData(storage);
    assert.equal(loadedData.ok, true);
    assert.equal(loadedData.state.draft.currency, 'EUR');
  });

  it('recovers gracefully from corrupted JSON and throwing/missing storage', () => {
    const corrupt = createMemoryStorage();
    corrupt.store.set(SETTINGS_KEY, '{not-json');
    corrupt.store.set(DATA_KEY, 'null');

    const sRes = loadSettings(corrupt);
    assert.equal(sRes.ok, false);
    assert.deepEqual(sRes.state, getDefaultSettings());

    const dRes = loadData(corrupt);
    assert.equal(dRes.ok, true);
    assert.equal(dRes.state.draft.docLocale, 'pl');

    const throwing = createThrowingStorage();
    assert.equal(loadSettings(throwing).ok, false);
    assert.equal(loadData(throwing).ok, false);
    assert.equal(saveSettings(throwing, getDefaultSettings()), false);
    assert.equal(saveData(throwing, getDefaultData()), false);

    assert.equal(loadSettings(null).ok, false);
    assert.equal(saveData(null, getDefaultData()), false);
  });
});

describe('template CRUD', () => {
  it('creates, overwrites, and deletes party templates', () => {
    const party = {
      ...createEmptyParty(),
      name: 'Studio Łódź Sp. z o.o.',
      taxId: '7250000000',
    };
    const created = upsertPartyTemplate([], party, 'Klient Łódź', null, '2026-12-19T00:00:00Z');
    assert.equal(created.list.length, 1);
    assert.equal(created.template.label, 'Klient Łódź');

    const updatedParty = { ...party, email: 'biuro@lodz.example' };
    const updated = upsertPartyTemplate(
      created.list,
      updatedParty,
      'Klient Łódź v2',
      created.template.id,
      '2026-12-19T01:00:00Z',
    );
    assert.equal(updated.list.length, 1);
    assert.equal(updated.template.id, created.template.id);
    assert.equal(updated.template.label, 'Klient Łódź v2');
    assert.equal(updated.template.email, 'biuro@lodz.example');

    const deleted = deletePartyTemplate(updated.list, created.template.id);
    assert.equal(deleted.length, 0);

    assert.throws(() => upsertPartyTemplate([], createEmptyParty(), '   '));
  });
});

describe('JSON backup export/import', () => {
  it('round-trips valid backup and rejects invalid payloads', () => {
    const settings = getDefaultSettings();
    const data = getDefaultData('en', 'USD');
    const serialized = serializeBackup(settings, data);
    const parsed = parseAndValidateBackup(serialized);

    assert.ok(parsed);
    assert.equal(parsed.settings.uiLocale, settings.uiLocale);
    assert.equal(parsed.data.draft.currency, 'USD');
    assert.equal(parsed.data.draft.docLocale, 'en');

    assert.equal(parseAndValidateBackup(''), null);
    assert.equal(parseAndValidateBackup('{bad'), null);
    assert.equal(parseAndValidateBackup(JSON.stringify({ schema: 'other', version: 1 })), null);
    assert.equal(parseAndValidateBackup(JSON.stringify({ schema: 'invoicepixel-backup', version: 2 })), null);
    assert.equal(parseAndValidateBackup('x'.repeat(2 * 1024 * 1024 + 10)), null);
  });

  it('rejects JSON backup whose totals exceed MAX_SAFE_TOTAL_MINOR', () => {
    const settings = getDefaultSettings();
    const data = getDefaultData('pl', 'PLN');
    data.draft.items = Array.from({ length: 20 }, (_, i) => ({
      id: `boom-${i}`,
      description: 'Extreme line',
      qtyMilli: 999_999_000,
      unit: 'szt.',
      unitPriceMinor: 999_999_999,
      discountBps: 0,
      vatRate: '23',
    }));

    // Build payload directly to bypass serializeBackup's validator.
    const rawOversized = JSON.stringify({
      schema: 'invoicepixel-backup',
      version: 1,
      exportedAt: '2026-12-19T00:00:00.000Z',
      settings,
      data,
    });
    assert.equal(parseAndValidateBackup(rawOversized), null);
  });
});
