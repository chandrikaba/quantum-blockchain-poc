import * as crypto from 'crypto';
import { Transaction } from './Transaction';

export class Wallet {
    public publicKey: string;
    public privateKey: string;
    public identity: string;

    constructor(identity: string) {
        this.identity = identity;
        // Node 14+ standard ECDSA keypair generation
        const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
            namedCurve: 'secp256k1',
            publicKeyEncoding: { type: 'spki', format: 'pem' },
            privateKeyEncoding: { type: 'sec1', format: 'pem' }
        });
        this.publicKey = publicKey;
        this.privateKey = privateKey;
    }

    /**
     * Signs transaction data securely
     */
    signTransaction(tx: Pick<Transaction, 'id' | 'sender' | 'receiver' | 'payload' | 'timestamp'>): Transaction {
        const dataStr = tx.id + tx.sender + tx.receiver + JSON.stringify(tx.payload) + tx.timestamp;
        const sign = crypto.createSign('SHA256');
        sign.update(dataStr);
        sign.end();
        const signature = sign.sign(this.privateKey, 'hex');
        
        return {
            ...tx,
            publicKey: this.publicKey,
            signature
        };
    }

    /**
     * Cryptographically verifies a signed transaction
     */
    static verifyTransaction(tx: Transaction): boolean {
        if (!tx.signature || !tx.publicKey) {
            return false;
        }
        
        const dataStr = tx.id + tx.sender + tx.receiver + JSON.stringify(tx.payload) + tx.timestamp;
        const verify = crypto.createVerify('SHA256');
        verify.update(dataStr);
        verify.end();
        
        return verify.verify(tx.publicKey, tx.signature, 'hex');
    }
}
