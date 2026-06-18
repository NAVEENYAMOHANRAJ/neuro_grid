import hashlib
import json
import secrets
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple


def _hash(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def generate_packet_hash(payload: Dict[str, Any]) -> str:
    """Generate a deterministic SHA-256 hash for a JSON-compatible payload."""
    normalized = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return _hash(normalized)


def build_merkle_tree(rows: List[Dict[str, Any]]) -> str:
    """Bundle rows into a Merkle Tree structure."""
    if not rows:
        return _hash(b"")

    leaves = []
    for row in rows:
        leaf_data = json.dumps(row, sort_keys=True, separators=(",", ":")).encode("utf-8")
        leaves.append(_hash(leaf_data))

    level = leaves
    while len(level) > 1:
        next_level = []
        for i in range(0, len(level), 2):
            left = level[i]
            right = level[i + 1] if i + 1 < len(level) else level[i]
            combined = (left + right).encode("utf-8")
            next_level.append(_hash(combined))
        level = next_level
    return level[0]


def create_digital_fingerprint(
    current_data: Dict[str, Any],
    previous_hash: str,
    merkle_root: str,
) -> Dict[str, str]:
    """Digital Fingerprint: {current_hash, previous_hash, merkle_root, security_nonce}."""
    current_hash = generate_packet_hash(current_data)
    nonce = secrets.token_hex(16)
    return {
        "current_hash": current_hash,
        "previous_hash": previous_hash,
        "merkle_root": merkle_root,
        "security_nonce": nonce,
    }


def merkle_root_for_sensor_batch(rows: List[Dict[str, Any]], bundle_size: int = 10) -> str:
    """Bundle every N rows of sensor data into a Merkle Root."""
    if not rows:
        return _hash(b"")

    bundled_hashes = []
    for i in range(0, len(rows), bundle_size):
        chunk = rows[i : i + bundle_size]
        chunk_hash = build_merkle_tree(chunk)
        bundled_hashes.append(chunk_hash)

    level = bundled_hashes
    while len(level) > 1:
        next_level = []
        for i in range(0, len(level), 2):
            left = level[i]
            right = level[i + 1] if i + 1 < len(level) else level[i]
            combined = (left + right).encode("utf-8")
            next_level.append(_hash(combined))
        level = next_level
    return level[0]


@dataclass
class Block:
    """A single block in the blockchain."""

    index: int
    timestamp: str
    data: Dict[str, Any]
    previous_hash: str
    current_hash: str
    merkle_root: str
    nonce: str

    def to_dict(self) -> Dict[str, Any]:
        return {
            "index": self.index,
            "timestamp": self.timestamp,
            "data": self.data,
            "previous_hash": self.previous_hash,
            "current_hash": self.current_hash,
            "merkle_root": self.merkle_root,
            "nonce": self.nonce,
        }


class Blockchain:
    """Full blockchain with chain validation logic."""

    def __init__(self) -> None:
        self.chain: List[Block] = []
        self._last_valid_index: int = -1

    def add_block(
        self,
        index: int,
        timestamp: str,
        data: Dict[str, Any],
        previous_hash: str,
        current_hash: str,
        merkle_root: str,
        nonce: str,
    ) -> Block:
        block = Block(
            index=index,
            timestamp=timestamp,
            data=data,
            previous_hash=previous_hash,
            current_hash=current_hash,
            merkle_root=merkle_root,
            nonce=nonce,
        )
        self.chain.append(block)
        if len(self.chain) > 200:
            self.chain.pop(0)
        return block

    def get_block_by_hash(self, block_hash: str) -> Optional[Block]:
        for b in self.chain:
            if b.current_hash == block_hash or block_hash in b.current_hash:
                return b
        return None

    def search_blocks(self, query: str) -> List[Block]:
        """Search blocks by hash, index, or content."""
        query_lower = query.lower()
        results = []
        for b in self.chain:
            if (
                query_lower in b.current_hash.lower()
                or query_lower in b.previous_hash.lower()
                or query_lower in b.merkle_root.lower()
                or str(b.index) == query
            ):
                results.append(b)
        return results

    def is_chain_valid(self) -> Tuple[bool, Optional[str]]:
        """
        Validate the entire chain.
        Returns (is_valid, error_message).
        """
        if not self.chain:
            return True, None

        for i in range(1, len(self.chain)):
            current = self.chain[i]
            previous = self.chain[i - 1]

            # Verify previous_hash links correctly
            if current.previous_hash != previous.current_hash:
                return False, f"Chain broken at index {i}: previous_hash mismatch"

            # Verify current_hash matches recomputed hash of data
            computed = generate_packet_hash(current.data)
            if current.current_hash != computed:
                return False, f"Chain broken at index {i}: hash tampering detected"

        return True, None

    def get_chain_summary(self) -> Dict[str, Any]:
        valid, error = self.is_chain_valid()
        return {
            "valid": valid,
            "error": error,
            "length": len(self.chain),
            "last_index": self.chain[-1].index if self.chain else None,
        }


def merkle_root_from_hashes(leaf_hashes: List[str]) -> str:
    """Compute a Merkle root from pre-hashed leaves (hex strings)."""
    if not leaf_hashes:
        return _hash(b"")

    level = list(leaf_hashes)
    while len(level) > 1:
        next_level = []
        for i in range(0, len(level), 2):
            left = level[i]
            right = level[i + 1] if i + 1 < len(level) else level[i]
            next_level.append(_hash((left + right).encode("utf-8")))
        level = next_level
    return level[0]


def merkle_proof(leaf_hashes: List[str], target_index: int) -> List[Dict[str, str]]:
    """
    Generate a Merkle proof for a leaf index.
    Returns a list of {sibling, position} where position is 'left' or 'right'
    relative to the target at each level.
    """
    if not leaf_hashes:
        return []
    if target_index < 0 or target_index >= len(leaf_hashes):
        return []

    proof: List[Dict[str, str]] = []
    idx = target_index
    level = list(leaf_hashes)

    while len(level) > 1:
        if idx % 2 == 0:
            sib_idx = idx + 1 if idx + 1 < len(level) else idx
            proof.append({"sibling": level[sib_idx], "position": "right"})
        else:
            sib_idx = idx - 1
            proof.append({"sibling": level[sib_idx], "position": "left"})

        next_level = []
        for i in range(0, len(level), 2):
            left = level[i]
            right = level[i + 1] if i + 1 < len(level) else level[i]
            next_level.append(_hash((left + right).encode("utf-8")))
        level = next_level
        idx //= 2

    return proof
