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
  resetDraftInStorage,
  resolveInitialLocale,
  saveData,
  saveSettings,
  serializeBackup,
  upsertPartyTemplate,
  type StorageLike,
} from './storage.ts';
import { createBlankDocument, createEmptyParty } from './samples.ts';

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

  it('keeps the saved draft and document preferences when the UI switches to Polish', () => {
    const storage = createMemoryStorage();
    const settings = {
      ...getDefaultSettings('en'),
      defaultCurrency: 'USD' as const,
      lastSellerId: 'tpl-1',
    };
    const data = getDefaultData('en', 'USD');
    data.draft.number = 'CUSTOM/42';
    assert.ok(saveSettings(storage, settings));
    assert.ok(saveData(storage, data));

    const switched = loadSettings(storage, { pathname: '/pl/', languages: ['en-US'] });
    assert.deepEqual(switched.state, { ...settings, uiLocale: 'pl' });
    assert.deepEqual(loadSettings(storage).state, settings);
    assert.ok(saveSettings(storage, switched.state));

    const { state } = loadSettings(storage, { pathname: '/', languages: ['en-US'] });
    assert.deepEqual(state, { ...settings, uiLocale: 'pl' });
    const reloaded = loadData(storage, state.defaultDocLocale, state.defaultCurrency);
    assert.equal(reloaded.state.draft.docLocale, 'en');
    assert.deepEqual(reloaded.state.draft, data.draft);
    assert.equal(storage.store.size, 2);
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

describe('resetDraftInStorage', () => {
  it('resets only the draft using saved document preferences and preserves both template lists', () => {
    const storage = createMemoryStorage();
    const data = getDefaultData('en', 'EUR');
    data.sellers = upsertPartyTemplate([], data.draft.seller, 'Seller').list;
    data.clients = upsertPartyTemplate([], data.draft.buyer, 'Client').list;
    const settings = {
      ...getDefaultSettings('pl'),
      defaultCurrency: 'USD' as const,
      lastSellerId: data.sellers[0].id,
    };
    assert.ok(saveSettings(storage, settings));
    assert.ok(saveData(storage, data));

    resetDraftInStorage(storage, { pathname: '/', languages: ['en-US'] });

    assert.deepEqual(loadSettings(storage).state, settings);
    assert.deepEqual(loadData(storage).state, {
      draft: createBlankDocument('pl', 'USD'),
      sellers: data.sellers,
      clients: data.clients,
    });
  });

  it('uses the URL and browser language when storage is empty', () => {
    for (const [pathname, language, locale, currency] of [
      ['/', 'en-US', 'en', 'EUR'],
      ['/', 'pl-PL', 'pl', 'PLN'],
      ['/pl/', 'en-US', 'pl', 'PLN'],
    ] as const) {
      const storage = createMemoryStorage();
      resetDraftInStorage(storage, { pathname, languages: [language] });

      assert.deepEqual(loadData(storage).state.draft, createBlankDocument(locale, currency));
      assert.deepEqual([...storage.store.keys()], [DATA_KEY]);
    }
  });

  it('saves the resolved UI locale and keeps document preferences if the draft write fails', () => {
    const storage = createMemoryStorage();
    const settings = { ...getDefaultSettings('en'), defaultCurrency: 'USD' as const };
    assert.ok(saveSettings(storage, settings));
    const write = storage.setItem;
    storage.setItem = (key, value) => {
      if (key === DATA_KEY) throw new Error('QuotaExceededError');
      write(key, value);
    };

    resetDraftInStorage(storage, { pathname: '/pl/', languages: ['en-US'] });

    assert.deepEqual(loadSettings(storage).state, { ...settings, uiLocale: 'pl' });
    assert.equal(storage.getItem(DATA_KEY), null);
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

describe('resolveInitialLocale', () => {
  it('forces pl on /pl and /pl/ even when saved locale is en', () => {
    assert.equal(
      resolveInitialLocale({ pathname: '/pl', savedLocale: 'en', languages: ['en-US'] }),
      'pl',
    );
    assert.equal(
      resolveInitialLocale({ pathname: '/pl/', savedLocale: 'en', languages: ['en-US'] }),
      'pl',
    );
  });

  it('respects explicit saved locale on / over navigator languages', () => {
    assert.equal(
      resolveInitialLocale({ pathname: '/', savedLocale: 'en', languages: ['pl-PL', 'en-US'] }),
      'en',
    );
    assert.equal(
      resolveInitialLocale({ pathname: '/', savedLocale: 'pl', languages: ['en-US'] }),
      'pl',
    );
  });

  it('detects pl from languages when no locale is saved on /', () => {
    assert.equal(
      resolveInitialLocale({ pathname: '/', savedLocale: null, languages: ['pl-PL', 'en-US'] }),
      'pl',
    );
    assert.equal(
      resolveInitialLocale({ pathname: '/', savedLocale: undefined, languages: ['PL'] }),
      'pl',
    );
  });

  it('falls back to en on / without saved locale and non-pl or missing languages', () => {
    assert.equal(
      resolveInitialLocale({ pathname: '/', savedLocale: null, languages: ['en-US'] }),
      'en',
    );
    assert.equal(
      resolveInitialLocale({ pathname: '/', savedLocale: null, languages: [] }),
      'en',
    );
    assert.equal(
      resolveInitialLocale({ pathname: '/', savedLocale: null, languages: undefined }),
      'en',
    );
  });

  it('uses the URL and browser language for a fresh draft when storage is unavailable', () => {
    for (const [pathname, language, locale, currency] of [
      ['/', 'en-US', 'en', 'EUR'],
      ['/', 'pl-PL', 'pl', 'PLN'],
      ['/pl/', 'en-US', 'pl', 'PLN'],
    ] as const) {
      const { state } = loadSettings(null, { pathname, languages: [language] });
      const { draft } = loadData(null, state.defaultDocLocale, state.defaultCurrency).state;
      assert.equal(state.uiLocale, locale);
      assert.equal(draft.docLocale, locale);
      assert.equal(draft.currency, currency);
    }
  });

  it('initializes default docLocale and currency consistently from detected locale when storage is empty', () => {
    const empty = createMemoryStorage();
    const enRes = loadSettings(empty, { pathname: '/', languages: ['en-US'] });
    assert.equal(enRes.state.uiLocale, 'en');
    assert.equal(enRes.state.defaultDocLocale, 'en');
    assert.equal(enRes.state.defaultCurrency, 'EUR');

    const plRes = loadSettings(empty, { pathname: '/pl/', languages: ['en-US'] });
    assert.equal(plRes.state.uiLocale, 'pl');
    assert.equal(plRes.state.defaultDocLocale, 'pl');
    assert.equal(plRes.state.defaultCurrency, 'PLN');

    // Does not overwrite existing user docLocale/currency when only URL forces /pl/
    saveSettings(empty, {
      uiLocale: 'en',
      defaultDocLocale: 'en',
      defaultCurrency: 'USD',
      lastSellerId: null,
    });
    const savedOnPl = loadSettings(empty, { pathname: '/pl/', languages: ['en-US'] });
    assert.equal(savedOnPl.state.uiLocale, 'pl');
    assert.equal(savedOnPl.state.defaultDocLocale, 'en');
    assert.equal(savedOnPl.state.defaultCurrency, 'USD');
  });
});
