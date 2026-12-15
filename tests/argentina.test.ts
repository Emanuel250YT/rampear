import { describe, expect, it } from 'vitest';
import { cuitMatchesDni, isCompanyCuit, isCvu, isValidAlias, isValidCbu, isValidCuit, maskCuit } from '@/server/domain/argentina';

describe('argentine identifiers', () => {
  it('checks CUIT check digits', () => {
    expect(isValidCuit('20-12345678-6')).toBe(true);
    expect(isValidCuit('20123456789')).toBe(false);
    expect(isValidCuit('99123456786')).toBe(false);
  });

  it('tells company CUITs from personal ones', () => {
    expect(isValidCuit('30-71234567-1')).toBe(true);
    expect(isCompanyCuit('30-71234567-1')).toBe(true);
    expect(isCompanyCuit('33712345670')).toBe(true);
    expect(isCompanyCuit('20123456786')).toBe(false);
    expect(isCompanyCuit('27281234566')).toBe(false);
  });

  it('ties a CUIT to its DNI', () => {
    expect(cuitMatchesDni('20123456786', '12345678')).toBe(true);
    expect(cuitMatchesDni('20123456786', '1234567')).toBe(false);
  });

  it('checks CBU and CVU blocks', () => {
    expect(isValidCbu('2850590940090418135201')).toBe(true);
    expect(isValidCbu('2850590940090418135202')).toBe(false);
    expect(isValidCbu('285059094009041813520')).toBe(false);
    expect(isCvu('0000003100012345678901')).toBe(true);
  });

  it('accepts aliases and masks CUITs', () => {
    expect(isValidAlias('juan.perez.ahorro')).toBe(true);
    expect(isValidAlias('abc')).toBe(false);
    expect(maskCuit('20123456786')).toBe('20-•••••678-6');
  });
});
