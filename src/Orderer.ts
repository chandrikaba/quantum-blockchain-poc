import { Block } from './Block';
import { Transaction } from './Transaction';
import { Peer } from './Peer';
import { SecureChannel } from './SecureChannel';

/**
 * State representing a node in a RAFT cluster.
 * For this simulation, the Orderer encapsulates the RAFT leader.
 */
class RaftState {
    public currentTerm: number = 0;
    public votedFor: string | null = null;
    public log: Transaction[] = [];
    public commitIndex: number = 0;
    public lastApplied: number = 0;
    public isLeader: boolean = true; // Simulating the leader status internally
}

/**
 * Ordering Service Node with RAFT consensus mechanism.
 * Batches endorsed transactions into blocks and distributes them to permissioned peers.
 */
export class Orderer {
    private pendingTransactions: Transaction[] = [];
    private networkPeers: Peer[] = [];
    private blockInterval: NodeJS.Timeout | null = null;
    private blockCreationTimeMs: number;
    private raftState: RaftState;
    private blockIndex: number = 0;
    private lastBlockHash: string = "0";
    private secureChannel?: SecureChannel;

    constructor(blockCreationTimeMs: number = 2000) {
        this.blockCreationTimeMs = blockCreationTimeMs;
        this.raftState = new RaftState();
        console.log('[Orderer] Initialized Ordering Service using RAFT consensus.');
    }

    /**
     * Initializes a symmetric key for broadcasting blocks securely
     */
    joinSecureChannel(key: Buffer) {
        this.secureChannel = new SecureChannel(key);
        console.log('[Orderer] Joined secure AEC-256-GCM communications channel.');
    }

    /**
     * Loads an existing ledger to continue from a previous state.
     */
    loadLedger(ledger: Block[]) {
        if (ledger && ledger.length > 0) {
            this.blockIndex = ledger.length;
            this.lastBlockHash = ledger[ledger.length - 1].hash;
            console.log(`[Orderer] Loaded existing ledger height: ${ledger.length}. Resuming from block ${this.blockIndex}.`);
        }
    }

    /**
     * Registers a peer to the channel/network to receive blocks.
     */
    registerPeer(peer: Peer) {
        this.networkPeers.push(peer);
        console.log(`[Orderer] Registered peer ${peer.id} to network channel.`);
    }

    /**
     * Receives transactions from clients/peers, ensuring they are ordered using RAFT.
     */
    submitTransaction(tx: Transaction) {
        console.log(`[Orderer] Received transaction ${tx.id} for ordering.`);
        
        // Simulating RAFT consensus process
        if (this.raftState.isLeader) {
            // Leader appends to its log
            this.raftState.log.push(tx);
            // Simulating log replication to follower orderers (not implemented in 1-node)
            // Simulating heartbeat/commit
            this.raftState.commitIndex++;
            
            // Queue for block formation
            this.pendingTransactions.push(tx);
        } else {
            console.error('[Orderer] Not the RAFT leader, cannot process transaction.');
        }
    }

    /**
     * Starts the periodic block creation process.
     */
    start() {
        console.log('[Orderer] Starting block generation process...');
        // Create Genesis block first if needed
        if (this.blockIndex === 0) {
            this.createBlock(true);
        }

        this.blockInterval = setInterval(() => {
            if (this.pendingTransactions.length > 0) {
                this.createBlock();
            }
        }, this.blockCreationTimeMs);
    }

    /**
     * Stops the orderer service.
     */
    stop() {
        if (this.blockInterval) {
            clearInterval(this.blockInterval);
            this.blockInterval = null;
        }
        console.log('[Orderer] Service stopped.');
    }

    /**
     * Forms a block from pending transactions and broadcasts it to all registered peers.
     */
    private createBlock(isGenesis: boolean = false) {
        const transactionsToBlock = isGenesis ? [] : [...this.pendingTransactions];
        if (!isGenesis) {
            this.pendingTransactions = [];
            console.log(`[Orderer] RAFT Leader forming block ${this.blockIndex} with ${transactionsToBlock.length} transactions...`);
        } else {
            console.log(`[Orderer] Forming Genesis Block...`);
        }

        const newBlock = new Block(
            this.blockIndex,
            Date.now(),
            transactionsToBlock,
            this.lastBlockHash
        );
        
        // Update Orderer state
        this.lastBlockHash = newBlock.hash;
        this.blockIndex++;
        
        // Distribute to network peers via gRPC/Gossip (simulated via synchronous call)
        if (this.secureChannel) {
            console.log(`[Orderer] Encrypting block ${newBlock.index} for secure distribution...`);
            const encryptedPayload = this.secureChannel.encrypt(newBlock);
            this.networkPeers.forEach(peer => {
                peer.receiveSecureMessage(encryptedPayload);
            });
        } else {
            // Fallback plain channel
            this.networkPeers.forEach(peer => {
                peer.receiveBlock(newBlock);
            });
        }
        
        console.log(`[Orderer] Block ${newBlock.index} successfully broadcasted to ${this.networkPeers.length} peers.\n`);
    }
}
