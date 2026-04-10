import * as crypto from 'crypto';

export interface EncryptedMessage {
    iv: string;
    authTag: string;
    ciphertext: string;
}

/**
 * Handles Symmetric Key based secured messaging between nodes in the network
 * using AES-256-GCM.
 */
export class SecureChannel {
    private sharedKey: Buffer;

    constructor(sharedKey?: Buffer) {
        // Use predefined secret or generate an ephemeral 32-byte (256-bit) key
        this.sharedKey = sharedKey || crypto.randomBytes(32);
    }

    public getKey(): Buffer {
        return this.sharedKey;
    }

    /**
     * Encrypts arbitrary payloads
     */
    public encrypt(payload: any): EncryptedMessage {
        const iv = crypto.randomBytes(12);
        // GCM mode inherently validates authenticity as well as privacy
        const cipher = crypto.createCipheriv('aes-256-gcm', this.sharedKey, iv);
        
        let ciphertext = cipher.update(JSON.stringify(payload), 'utf8', 'hex');
        ciphertext += cipher.final('hex');
        const authTag = cipher.getAuthTag().toString('hex');
        
        return {
            iv: iv.toString('hex'),
            authTag,
            ciphertext
        };
    }

    /**
     * Decrypts and mathematically authenticates AES-256-GCM payloads
     */
    public decrypt(message: EncryptedMessage): any {
        const decipher = crypto.createDecipheriv(
            'aes-256-gcm', 
            this.sharedKey, 
            Buffer.from(message.iv, 'hex')
        );
        decipher.setAuthTag(Buffer.from(message.authTag, 'hex'));
        
        let decrypted = decipher.update(message.ciphertext, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        
        return JSON.parse(decrypted);
    }
}
