// CPF / CNPJ validation by check digits (not just shape).
// Mirror of backend/src/shared/validation/br-document.ts — keep both in sync.

// Strips mask characters (dots, dashes, slashes, spaces) and upper-cases, since
// the alphanumeric CNPJ (in force since July 2026) allows letters.
export function stripDocument(value: string): string {
    return value.replace(/[.\-/\s]/g, '').toUpperCase();
}

export function isValidCpf(value: string): boolean {
    const cpf = stripDocument(value);
    if (!/^\d{11}$/.test(cpf)) return false;
    if (/^(\d)\1{10}$/.test(cpf)) return false;

    const digit = (length: number) => {
        let sum = 0;
        for (let i = 0; i < length; i++) sum += Number(cpf[i]) * (length + 1 - i);
        const rest = (sum * 10) % 11;
        return rest === 10 ? 0 : rest;
    };

    return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
}

// Accepts both the numeric CNPJ and the alphanumeric one: the first 12
// positions may be letters or digits, the 2 check digits are always numeric.
export function isValidCnpj(value: string): boolean {
    const cnpj = stripDocument(value);
    if (!/^[A-Z0-9]{12}\d{2}$/.test(cnpj)) return false;
    if (/^(.)\1{13}$/.test(cnpj)) return false;

    const digit = (length: number) => {
        let sum = 0;
        let weight = 2;
        for (let i = length - 1; i >= 0; i--) {
            sum += (cnpj.charCodeAt(i) - 48) * weight;
            weight = weight === 9 ? 2 : weight + 1;
        }
        const rest = sum % 11;
        return rest < 2 ? 0 : 11 - rest;
    };

    return digit(12) === Number(cnpj[12]) && digit(13) === Number(cnpj[13]);
}

export function isValidCpfOrCnpj(value: string): boolean {
    return isValidCpf(value) || isValidCnpj(value);
}

// Error message for a client document given its PF/PJ type, or null when it is
// acceptable. Empty is acceptable: the document is optional.
export function clientDocumentError(type: 'PF' | 'PJ', value: string | undefined): string | null {
    const document = (value ?? '').trim();
    if (!document) return null;
    if (type === 'PJ') return isValidCnpj(document) ? null : 'CNPJ inválido. Confira os dígitos.';
    return isValidCpf(document) ? null : 'CPF inválido. Confira os dígitos.';
}
