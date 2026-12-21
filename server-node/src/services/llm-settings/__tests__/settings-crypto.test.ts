import { describe, it, expect } from 'vitest';
import { randomBytes } from 'node:crypto';
import { openSecret, parseSettingsKey, sealSecret } from '../settings-crypto';

const key = randomBytes(32);

describe('sealSecret / openSecret', () => {
  it('abre o que selou com a mesma chave e o mesmo nome', () => {
    const sealed = sealSecret(key, 'OPENROUTER_API_KEY', 'sk-or-v1-abc');
    expect(sealed.ciphertext).not.toContain('sk-or');
    expect(openSecret(key, 'OPENROUTER_API_KEY', sealed)).toBe('sk-or-v1-abc');
  });

  it('usa iv aleatório: o mesmo valor sela diferente a cada vez', () => {
    const a = sealSecret(key, 'X', 'same');
    const b = sealSecret(key, 'X', 'same');
    expect(a.iv).not.toBe(b.iv);
    expect(a.ciphertext).not.toBe(b.ciphertext);
  });

  it('não abre com outro nome (dado associado)', () => {
    const sealed = sealSecret(key, 'ANTHROPIC_API_KEY', 'sk-ant');
    expect(() => openSecret(key, 'OPENROUTER_API_KEY', sealed)).toThrow();
  });

  it('não abre com outra chave', () => {
    const sealed = sealSecret(key, 'X', 'v');
    expect(() => openSecret(randomBytes(32), 'X', sealed)).toThrow();
  });

  it('recusa tag curta', () => {
    const sealed = sealSecret(key, 'X', 'v');
    const shortTag = Buffer.from(sealed.tag, 'base64').subarray(0, 8).toString('base64');
    expect(() => openSecret(key, 'X', { ...sealed, tag: shortTag })).toThrow(/tag/);
  });

  it('recusa iv de tamanho errado', () => {
    const sealed = sealSecret(key, 'X', 'v');
    expect(() =>
      openSecret(key, 'X', { ...sealed, iv: randomBytes(16).toString('base64') }),
    ).toThrow(/iv/);
  });
});

describe('parseSettingsKey', () => {
  it('aceita 32 bytes em hex', () => {
    const hex = 'ab'.repeat(32);
    expect(parseSettingsKey(hex)).toEqual(Buffer.from(hex, 'hex'));
  });

  it('aceita 32 bytes em base64, com espaços nas pontas', () => {
    const b64 = key.toString('base64');
    expect(parseSettingsKey(`  ${b64}\n`)).toEqual(key);
  });

  it.each(['', 'abc', 'ab'.repeat(31), randomBytes(16).toString('base64'), 'zz'.repeat(32)])(
    'recusa %j',
    (raw) => {
      expect(() => parseSettingsKey(raw)).toThrow(/SETTINGS_KEY/);
    },
  );
});
