import { describe, it, expect } from 'vitest';
import { rsaEncrypt } from './ticket';

async function generateTestKeyPair() {
    return crypto.subtle.generateKey(
        { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-1' },
        true,
        ['encrypt', 'decrypt']
    );
}

async function getPublicKeyDer(keyPair: CryptoKeyPair): Promise<ArrayBuffer> {
    return crypto.subtle.exportKey('spki', keyPair.publicKey);
}

describe('rsaEncrypt', () => {
    it('should return a number array', async () => {
        const keyPair = await generateTestKeyPair();
        const der = await getPublicKeyDer(keyPair);
        const result = await rsaEncrypt(der, 'testpassword');

        expect(Array.isArray(result)).toBe(true);
        for (const byte of result) {
            expect(typeof byte).toBe('number');
        }
    });

    it('should return array of length matching key size', async () => {
        const keyPair = await generateTestKeyPair();
        const der = await getPublicKeyDer(keyPair);
        const result = await rsaEncrypt(der, 'testpassword');

        // 2048-bit key produces 256-byte ciphertext
        expect(result).toHaveLength(256);
    });

    it('should produce different output for different passwords', async () => {
        const keyPair = await generateTestKeyPair();
        const der = await getPublicKeyDer(keyPair);

        const result1 = await rsaEncrypt(der, 'password1');
        const result2 = await rsaEncrypt(der, 'password2');

        // OAEP uses random padding, so even the same password would differ,
        // but different passwords should definitely differ
        expect(result1).not.toEqual(result2);
    });

    it('should handle empty password', async () => {
        const keyPair = await generateTestKeyPair();
        const der = await getPublicKeyDer(keyPair);
        const result = await rsaEncrypt(der, '');

        expect(Array.isArray(result)).toBe(true);
        expect(result).toHaveLength(256);
    });

    it('should handle long password', async () => {
        const keyPair = await generateTestKeyPair();
        const der = await getPublicKeyDer(keyPair);
        const longPassword = 'a'.repeat(50);
        const result = await rsaEncrypt(der, longPassword);

        expect(Array.isArray(result)).toBe(true);
        expect(result).toHaveLength(256);
    });

    it('should produce valid ciphertext that can be decrypted', async () => {
        const keyPair = await generateTestKeyPair();
        const der = await getPublicKeyDer(keyPair);
        const password = 'secretpass';

        const encrypted = await rsaEncrypt(der, password);

        // Decrypt with the private key
        const cipherBuffer = new Uint8Array(encrypted).buffer;
        const decrypted = await crypto.subtle.decrypt(
            { name: 'RSA-OAEP' },
            keyPair.privateKey,
            cipherBuffer
        );

        // Verify decrypted bytes match password + null terminator
        const decryptedBytes = new Uint8Array(decrypted);
        expect(decryptedBytes).toHaveLength(password.length + 1);
        for (let i = 0; i < password.length; i++) {
            expect(decryptedBytes[i]).toBe(password.charCodeAt(i));
        }
        expect(decryptedBytes[password.length]).toBe(0); // null terminator
    });

    it('should reject invalid DER public key', async () => {
        const randomBytes = new Uint8Array(128);
        crypto.getRandomValues(randomBytes);

        await expect(rsaEncrypt(randomBytes.buffer, 'password')).rejects.toThrow();
    });

    it('should have all values in 0-255 range', async () => {
        const keyPair = await generateTestKeyPair();
        const der = await getPublicKeyDer(keyPair);
        const result = await rsaEncrypt(der, 'testpassword');

        for (const byte of result) {
            expect(byte).toBeGreaterThanOrEqual(0);
            expect(byte).toBeLessThanOrEqual(255);
            expect(Number.isInteger(byte)).toBe(true);
        }
    });
});
