import { z } from 'zod';

// E-mails are compared and stored trimmed and in lower case, so
// "Fulano@x.com " and "fulano@x.com" are the same account.
export const emailField = z
    .string()
    .trim()
    .toLowerCase()
    .max(254, 'E-mail muito longo.')
    .email('Informe um e-mail válido.');

// Length only (NIST SP 800-63B): no composition rules. The upper bound keeps a
// huge password from tying up the server in the Argon2 hash.
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 128;
export const passwordField = z
    .string()
    .min(PASSWORD_MIN, `A senha precisa ter pelo menos ${PASSWORD_MIN} caracteres.`)
    .max(PASSWORD_MAX, `A senha pode ter no máximo ${PASSWORD_MAX} caracteres.`);

export const registerSchema = z.object({
    email: emailField,
    password: passwordField,
    name: z
        .string()
        .trim()
        .min(2, 'Informe seu nome.')
        .max(100, 'O nome pode ter no máximo 100 caracteres.'),
    acceptTerms: z.literal(true, 'É preciso aceitar os Termos de Uso e a Política de Privacidade.'),
});

export const loginSchema = z.object({
    email: emailField,
    // Not limited to the sign-up rules: only checked against the stored hash.
    password: z.string().max(PASSWORD_MAX, 'E-mail ou senha incorretos.'),
});

export const forgotPasswordSchema = z.object({ email: emailField });

export const tokenSchema = z.object({ token: z.string().min(1).max(200) });

export const resetPasswordSchema = z.object({
    token: z.string().min(1).max(200),
    password: passwordField,
});

export const changePasswordSchema = z.object({
    currentPassword: z.string().max(PASSWORD_MAX),
    newPassword: passwordField,
});

export const deleteAccountSchema = z.object({
    // Required for accounts with a password; accounts without one (Google)
    // confirm by typing "EXCLUIR".
    password: z.string().max(PASSWORD_MAX).optional(),
    confirmation: z.string().max(20).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

// Parses a request body, answering 400 with the first rule broken (in
// Portuguese, ready for the screen) instead of the generic validation error.
export function parseBody<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
    const result = schema.safeParse(body ?? {});
    if (result.success) return result.data;
    const error = new Error(result.error.issues[0]?.message || 'Dados inválidos.');
    (error as any).statusCode = 400;
    (error as any).code = 'BAD_REQUEST';
    throw error;
}
