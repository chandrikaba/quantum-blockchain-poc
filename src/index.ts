import { Node } from './Node';
import { Orderer } from './Orderer';
import { Transaction } from './Transaction';
import { Wallet } from './Wallet';
import { Block } from './Block';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

async function delay(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function main() {
    console.log('===============================================================');
    console.log('Starting Private Permissioned Blockchain Network (Typescript)');
    
    // Load Configuration from UI
    let totalPeers = 4; // Default to 4 peers total
    let totalOrderers = 1;
    let customTx: Transaction | null = null;
    try {
        const configPath = path.join(__dirname, '..', 'network_config.json');
        if (fs.existsSync(configPath)) {
            const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
            totalPeers = config.numPeers || totalPeers;
            totalOrderers = config.numOrderers || totalOrderers;
            
            if (config.transaction) {
                customTx = {
                    id: `tx-${Math.floor(Math.random() * 10000)}`,
                    sender: config.transaction.sender || 'Unknown',
                    receiver: config.transaction.receiver || 'Unknown',
                    payload: { action: config.transaction.asset || 'Action' },
                    timestamp: Date.now()
                };
            }
            console.log(`[UI Settings] Loaded from network_config.json! Starting with ${totalPeers} Peers and ${totalOrderers} Orderers.`);
        }
    } catch(err) {
        console.log(`[UI Settings] No configuration found. Using defaults.`);
    }
    
    let existingLedger: Block[] = [];
    try {
        const statePath = path.join(__dirname, '..', 'network_state.json');
        if (fs.existsSync(statePath)) {
            const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
            if (state.rawLedger) {
                existingLedger = state.rawLedger.map((b: any) => {
                    const blk = new Block(b.index, b.timestamp, b.transactions, b.previousHash);
                    blk.hash = b.hash;
                    return blk;
                });
            }
        }
    } catch(err) {}
    
    console.log(`Architecture: 2 Nodes, ~${totalPeers/2} Peers per Node, ${totalOrderers} Orderer(s) (RAFT)`);
    console.log('===============================================================\n');

    // 1. Initialize Network Components
    const peersPerOrg = Math.max(1, Math.ceil(totalPeers / 2));
    const org1 = new Node('Org1', peersPerOrg);
    const org2 = new Node('Org2', totalPeers - peersPerOrg > 0 ? totalPeers - peersPerOrg : 1);

    console.log(`[Network] Established Node: ${org1.id} with peers: ${org1.peers.map(p => p.id).join(', ')}`);
    console.log(`[Network] Established Node: ${org2.id} with peers: ${org2.peers.map(p => p.id).join(', ')}`);

    // Only 1 orderer acting as the RAFT cluster leader for this simulation
    const orderer = new Orderer(2000); // 2 second block time
    orderer.loadLedger(existingLedger);

    // 2. Register peers and load ledger
    const networkSymmetricKey = crypto.randomBytes(32);
    orderer.joinSecureChannel(networkSymmetricKey);

    org1.peers.forEach(peer => {
        peer.joinSecureChannel(networkSymmetricKey);
        if (existingLedger.length > 0) peer.ledger = [...existingLedger];
        orderer.registerPeer(peer);
    });
    org2.peers.forEach(peer => {
        peer.joinSecureChannel(networkSymmetricKey);
        if (existingLedger.length > 0) peer.ledger = [...existingLedger];
        orderer.registerPeer(peer);
    });

    if (totalOrderers > 1) {
        console.log(`[Network] Instantiated ${totalOrderers - 1} Standby Orderers (RAFT followers)`);
    }

    // 3. Start Orderer service (which starts RAFT consensus and block gen)
    orderer.start();

    // 4. Simulate Client Activity
    console.log('\n[Security] Generating ECDSA Key Pairs for active network clients...');
    const wallets: Record<string, Wallet> = {};
    const getWallet = (identity: string) => {
        if (!wallets[identity]) wallets[identity] = new Wallet(identity);
        return wallets[identity];
    };

    await delay(1000);
    const isGenesisRun = existingLedger.length === 0;

    // Transaction 1
    if (customTx || isGenesisRun) {
        console.log('>>> Client prepares and signs Transaction 1');
        const rawTx1 = customTx || {
            id: 'tx-1001',
            sender: 'UserA_Org1',
            receiver: 'UserB_Org2',
            payload: { action: 'Transfer Asset', assetId: 'AssetX' },
            timestamp: Date.now()
        };
        
        const tx1: Transaction = getWallet(rawTx1.sender).signTransaction(rawTx1 as any);

        console.log(`    [Tx Info] Sender: ${tx1.sender}, Receiver: ${tx1.receiver}, Payload: ${JSON.stringify(tx1.payload)}, Signature: ${tx1.signature?.substring(0, 20)}...`);

        // Client asks peers for endorsement
        const org1EndorsedTx1 = org1.peers[0] ? org1.peers[0].endorseTransaction(tx1) : true;
        const org2EndorsedTx1 = org2.peers[0] ? org2.peers[0].endorseTransaction(tx1) : true;

        if (org1EndorsedTx1 && org2EndorsedTx1) {
            orderer.submitTransaction(tx1);
        }
    }

    await delay(1500);

    if (isGenesisRun) {
        // Transaction 2 & 3 in rapid succession to test batching
        console.log('\n>>> Clients prepare and sign Transaction 2 & 3 concurrently');
        const tx2: Transaction = getWallet('UserC_Org2').signTransaction({
            id: 'tx-1002',
            sender: 'UserC_Org2',
            receiver: 'UserA_Org1',
            payload: { action: 'Transfer Asset', assetId: 'AssetY' },
            timestamp: Date.now()
        });
        
        const tx3: Transaction = getWallet('UserD_Org1').signTransaction({
            id: 'tx-1003',
            sender: 'UserD_Org1',
            receiver: 'UserB_Org2',
            payload: { action: 'Update Record', docId: 'Doc123' },
            timestamp: Date.now()
        });

        if (org1.peers.length > 1 && org2.peers.length > 1) {
            org1.peers[1].endorseTransaction(tx2);
            org2.peers[1].endorseTransaction(tx2);
        }
        orderer.submitTransaction(tx2);

        if (org1.peers.length > 0 && org2.peers.length > 0) {
            org1.peers[0].endorseTransaction(tx3);
            org2.peers[0].endorseTransaction(tx3);
        }
        orderer.submitTransaction(tx3);
    }

    // Wait for the next block to be cut by the Orderer
    await delay(2500);

    console.log('\n===============================================================');
    console.log('Network Synchronization Final State');
    console.log('===============================================================');
    if (org1.peers.length > 0) console.log(`Node 1 (Org1) Peer 1 Ledger Height: ${org1.peers[0].ledger.length}`);
    if (org1.peers.length > 1) console.log(`Node 1 (Org1) Peer 2 Ledger Height: ${org1.peers[1].ledger.length}`);
    if (org2.peers.length > 0) console.log(`Node 2 (Org2) Peer 1 Ledger Height: ${org2.peers[0].ledger.length}`);
    if (org2.peers.length > 1) console.log(`Node 2 (Org2) Peer 2 Ledger Height: ${org2.peers[1].ledger.length}`);

    // Verify consistency
    const peer1Hash = org1.peers[0] ? org1.peers[0].ledger[org1.peers[0].ledger.length - 1].hash : 'N/A';
    const peer4Hash = org2.peers[Math.min(1, org2.peers.length - 1)] ? org2.peers[Math.min(1, org2.peers.length - 1)].ledger[org2.peers[Math.min(1, org2.peers.length - 1)].ledger.length - 1].hash : 'N/A';
    
    
    console.log(`\nLedger Consistency Check:`);
    console.log(`Org1-peer-1 Last Block Hash: ${peer1Hash}`);
    console.log(`Org2-peer-2 Last Block Hash: ${peer4Hash}`);
    console.log(`Consistent State: ${peer1Hash === peer4Hash ? '✅ Yes' : '❌ No'}`);
    // Compute and save State and Balances
    const balances: Record<string, number> = {};
    const defaultBalance = 1000;
    const finalLedger = org1.peers[0] ? org1.peers[0].ledger : [];

    const actionHistory: any[] = [];
    
    for (const block of finalLedger) {
        for (const tx of block.transactions) {
            actionHistory.push({
                blockIndex: block.index,
                txId: tx.id,
                sender: tx.sender,
                receiver: tx.receiver,
                payload: tx.payload,
                timestamp: new Date(tx.timestamp).toISOString()
            });

            // Parse token amount if mentioned, else default to 10
            let amount = 10;
            if (tx.payload && tx.payload.action && typeof tx.payload.action === 'string') {
                const match = tx.payload.action.match(/\d+/);
                if (match) amount = parseInt(match[0]);
            }

            if (balances[tx.sender] === undefined) balances[tx.sender] = defaultBalance;
            if (balances[tx.receiver] === undefined) balances[tx.receiver] = defaultBalance;

            balances[tx.sender] -= amount;
            balances[tx.receiver] += amount;
        }
    }

    const stateToSave = { balances, actionHistory, rawLedger: finalLedger };
    fs.writeFileSync(path.join(__dirname, '..', 'network_state.json'), JSON.stringify(stateToSave, null, 2));
    console.log(`\n[State] World state and action history saved to network_state.json`);

    // Stop the orderer to allow graceful exit
    orderer.stop();
}

main().catch(console.error);
