import { Block } from './Block';
import { Transaction } from './Transaction';
import { Wallet } from './Wallet';
import { SecureChannel, EncryptedMessage } from './SecureChannel';

export class Peer {
    public ledger: Block[] = [];
    public id: string;
    public orgId: string;
    private secureChannel?: SecureChannel;

    constructor(id: string, orgId: string) {
        this.id = id;
        this.orgId = orgId;
    }

    /**
     * Initializes a symmetric key for intra-network secured messaging
     */
    joinSecureChannel(key: Buffer) {
        this.secureChannel = new SecureChannel(key);
    }

    /**
     * Receives a block from the Orderer and validates it before appending to the ledger.
     */
    receiveBlock(block: Block): boolean {
        // Validate block sequence
        if (this.ledger.length > 0) {
            const lastBlock = this.ledger[this.ledger.length - 1];
            if (block.previousHash !== lastBlock.hash) {
                console.error(`[Peer ${this.id}] Rejected block ${block.index}: Invalid previous hash.`);
                return false;
            }
            if (block.index !== lastBlock.index + 1) {
                console.error(`[Peer ${this.id}] Rejected block ${block.index}: Invalid index.`);
                return false;
            }
        } else if (block.index !== 0) {
            console.error(`[Peer ${this.id}] Rejected block ${block.index}: First block must be Genesis (index 0).`);
            return false;
        }

        // Validate hash
        if (block.hash !== block.calculateHash()) {
            console.error(`[Peer ${this.id}] Rejected block ${block.index}: Invalid block hash.`);
            return false;
        }

        this.ledger.push(block);
        console.log(`[Peer ${this.id}] successfully added block ${block.index} to ledger. Current Height: ${this.ledger.length}`);
        return true;
    }

    /**
     * Decrypts an AES-GCM intercepted message and pipes it into the validator.
     */
    receiveSecureMessage(msg: EncryptedMessage): boolean {
        if (!this.secureChannel) {
            console.error(`[Peer ${this.id}] Cannot receive secure msg. No secure channel configured!`);
            return false;
        }

        try {
            console.log(`[Peer ${this.id}] 🔒 Intercepted AES-256-GCM encrypted block payload. Decrypting...`);
            const decrypted = this.secureChannel.decrypt(msg);
            
            // Reconstruct Block instance since JSON parsing drops methods
            const block = new Block(
                decrypted.index,
                decrypted.timestamp,
                decrypted.transactions,
                decrypted.previousHash
            );
            block.hash = decrypted.hash; // Maintain structural cryptographic integrity
            
            return this.receiveBlock(block);
        } catch (err) {
            console.error(`[Peer ${this.id}] ❌ Failed to decrypt secure message! Likely intercepted or corrupted.`);
            return false;
        }
    }

    /**
     * Simulates the execution and endorsement of a transaction.
     * In a real private permissioned chain (like Fabric), peers execute chaincode.
     */
    endorseTransaction(tx: Transaction): boolean {
        // Simplified permission/validation check
        if (!tx.sender || !tx.receiver) {
            console.error(`[Peer ${this.id}] Failed to endorse transaction ${tx.id}. Missing sender/receiver.`);
            return false;
        }
        
        // Cryptographic Security Check!
        if (!Wallet.verifyTransaction(tx)) {
            console.error(`[Peer ${this.id}] ❌ SECURITY ALERT: Invalid Signature for transaction ${tx.id} from ${tx.sender}`);
            return false;
        }

        console.log(`[Peer ${this.id}] Endorsed transaction ${tx.id} for Org ${this.orgId}.`);
        return true;
    }
}
