import type { ApiKeyPayload, MagicLinkPayload, AppContext, User } from '../type.js';

function prepareVerificationKey(secret: string, crypto: AppContext['libs']['crypto']) {
    // Match jsonwebtoken's public-key detection before falling back to a symmetric key.
    try {
        return crypto.createPublicKey(secret);
    } catch {
        return crypto.createSecretKey(Buffer.from(secret));
    }
}

export function createAuth(context: AppContext) {
    const apiKeyPayload = context.libs.z.object({
        userId: context.libs.z.number().int().positive(),
        apiKeyVersion: context.libs.z.number().int().nonnegative(),
    });

    const magicLinkPayload = context.libs.z.object({
        email: context.libs.z
            .string()
            .refine((email) => context.utils.validation.isValidEmail(email)),
        exp: context.libs.z.number().optional(),
    });

    const logger = context.logger.tag('service', 'auth');

    const apiVerificationKey = prepareVerificationKey(
        context.config.app.apiKeySecret,
        context.libs.crypto,
    );

    const magicVerificationKey = prepareVerificationKey(
        context.config.app.secretSalt,
        context.libs.crypto,
    );

    return {
        async verifyApiKey(apiKey: string): Promise<(ApiKeyPayload & { user: User }) | null> {
            try {
                const decodedApiKeyPayload = apiKeyPayload.parse(
                    context.libs.jwt.verify(apiKey, apiVerificationKey),
                );

                const user = await context.models.users.read(decodedApiKeyPayload.userId, {
                    key: apiKey,
                    version: decodedApiKeyPayload.apiKeyVersion,
                });

                return user ? { ...decodedApiKeyPayload, user } : null;
            } catch (error) {
                logger.error('Failed to verify API key', { error });

                return null;
            }
        },

        async generateApiKey(payload: ApiKeyPayload): Promise<string> {
            return context.libs.jwt.sign(payload, context.config.app.apiKeySecret);
        },

        verifyMagicLink(token: string): MagicLinkPayload | null {
            try {
                return magicLinkPayload.parse(context.libs.jwt.verify(token, magicVerificationKey));
            } catch (error) {
                logger.error('Failed to verify magic link token', { error });

                return null;
            }
        },

        generateMagicLink(payload: MagicLinkPayload): string {
            return context.libs.jwt.sign(payload, context.config.app.secretSalt, {
                expiresIn: '15m',
            });
        },
    };
}
