import { Peer } from './Peer';

export class Node {
    public peers: Peer[] = [];
    public id: string;

    constructor(id: string, peerCount: number) {
        this.id = id;
        for (let i = 0; i < peerCount; i++) {
            this.peers.push(new Peer(`${id}-peer-${i + 1}`, id));
        }
    }
}
