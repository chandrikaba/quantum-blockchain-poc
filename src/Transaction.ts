/**
 * Represents a standard transaction in our private blockchain.
 */
export interface Transaction {
    id: string;
    sender: string;
    receiver: string;
    payload: any;
    timestamp: number;
    signature?: string;
    publicKey?: string;
}
