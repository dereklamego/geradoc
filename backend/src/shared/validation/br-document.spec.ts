import { describe, it, expect } from 'vitest';
import { isValidCpf, isValidCnpj, isValidCpfOrCnpj } from './br-document.ts';

describe('isValidCpf', () => {
    it('accepts valid CPFs, masked or not', () => {
        expect(isValidCpf('529.982.247-25')).toBe(true);
        expect(isValidCpf('52998224725')).toBe(true);
        expect(isValidCpf('111.444.777-35')).toBe(true);
    });

    it('rejects wrong check digits, repeated digits and wrong length', () => {
        expect(isValidCpf('529.982.247-26')).toBe(false);
        expect(isValidCpf('123.456.789-00')).toBe(false);
        expect(isValidCpf('111.111.111-11')).toBe(false);
        expect(isValidCpf('5299822472')).toBe(false);
        expect(isValidCpf('')).toBe(false);
    });
});

describe('isValidCnpj', () => {
    it('accepts valid numeric CNPJs, masked or not', () => {
        expect(isValidCnpj('11.222.333/0001-81')).toBe(true);
        expect(isValidCnpj('11222333000181')).toBe(true);
        expect(isValidCnpj('11.444.777/0001-61')).toBe(true);
    });

    it('accepts the alphanumeric CNPJ (official Receita Federal example)', () => {
        expect(isValidCnpj('12.ABC.345/01DE-35')).toBe(true);
        expect(isValidCnpj('12abc34501de35')).toBe(true);
    });

    it('rejects wrong check digits, repeated digits and wrong length', () => {
        expect(isValidCnpj('11.222.333/0001-82')).toBe(false);
        expect(isValidCnpj('12.ABC.345/01DE-36')).toBe(false);
        expect(isValidCnpj('00.000.000/0000-00')).toBe(false);
        expect(isValidCnpj('1122233300018')).toBe(false);
    });
});

describe('isValidCpfOrCnpj', () => {
    it('accepts either document type', () => {
        expect(isValidCpfOrCnpj('529.982.247-25')).toBe(true);
        expect(isValidCpfOrCnpj('11.222.333/0001-81')).toBe(true);
        expect(isValidCpfOrCnpj('12345')).toBe(false);
    });
});
