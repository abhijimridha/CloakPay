pragma circom 2.1.6;

// Poseidon255 binary Merkle gadgets (arity 2) over BLS12-381.
// MerkleRoot builds the root over a fixed batch; MerkleProof proves membership.
include "commitment.circom"; // Hash2

template MerkleRoot(depth) {
    var N = 1 << depth;
    signal input leaves[N];
    signal output root;

    signal level[depth + 1][N];
    component hashers[N - 1];

    var i;
    for (i = 0; i < N; i++) {
        level[0][i] <== leaves[i];
    }

    var hIdx = 0;
    var width = N;
    var d;
    for (d = 0; d < depth; d++) {
        var half = width \ 2;
        for (i = 0; i < half; i++) {
            hashers[hIdx] = Hash2();
            hashers[hIdx].a <== level[d][2 * i];
            hashers[hIdx].b <== level[d][2 * i + 1];
            level[d + 1][i] <== hashers[hIdx].out;
            hIdx++;
        }
        width = half;
    }

    root <== level[depth][0];
}

// Prove `leaf` is included under `root`.
// pathIndices[i] = 0 -> current node is the LEFT child at level i, else RIGHT.
template MerkleProof(depth) {
    signal input leaf;
    signal input pathElements[depth];
    signal input pathIndices[depth];
    signal output root;

    component hashers[depth];
    signal cur[depth + 1];
    signal left[depth];
    signal right[depth];

    cur[0] <== leaf;
    for (var i = 0; i < depth; i++) {
        pathIndices[i] * (pathIndices[i] - 1) === 0; // boolean

        left[i]  <== cur[i]          + pathIndices[i] * (pathElements[i] - cur[i]);
        right[i] <== pathElements[i] + pathIndices[i] * (cur[i] - pathElements[i]);

        hashers[i] = Hash2();
        hashers[i].a <== left[i];
        hashers[i].b <== right[i];
        cur[i + 1] <== hashers[i].out;
    }

    root <== cur[depth];
}
