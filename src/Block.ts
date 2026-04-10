import * as crypto from 'crypto';
import { Transaction } from './Transaction';

export class Block {
    public hash: string;

    constructor(
        public index: number,
        public timestamp: number,
        public transactions: Transaction[],
        public previousHash: string
    ) {
        this.hash = this.calculateHash();
    }

    calculateHash(): string {
        const data = this.index + this.previousHash + this.timestamp + JSON.stringify(this.transactions);
        return crypto.createHash('sha256').update(data).digest('hex');
    }
}
