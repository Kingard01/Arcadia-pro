// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @dev Test-only helpers: base64 decoding and OZ-compatible (sorted-pair) Merkle trees.
library TestUtils {
    function _b64val(uint8 c) private pure returns (uint8) {
        if (c >= 65 && c <= 90) return c - 65; // A-Z
        if (c >= 97 && c <= 122) return c - 71; // a-z
        if (c >= 48 && c <= 57) return c + 4; // 0-9
        if (c == 43) return 62; // +
        if (c == 47) return 63; // /
        revert("bad b64 char");
    }

    function base64Decode(string memory s) internal pure returns (bytes memory out) {
        bytes memory d = bytes(s);
        require(d.length % 4 == 0, "bad b64 len");
        uint256 pad;
        if (d.length > 0 && d[d.length - 1] == "=") pad++;
        if (d.length > 1 && d[d.length - 2] == "=") pad++;
        // forge-lint: disable-next-line(divide-before-multiply)
        out = new bytes((d.length / 4) * 3 - pad);
        uint256 o;
        for (uint256 i; i < d.length; i += 4) {
            uint256 n;
            for (uint256 j; j < 4; ++j) {
                uint8 c = uint8(d[i + j]);
                n = (n << 6) | (c == 61 ? 0 : _b64val(c));
            }
            // forge-lint: disable-next-item(unsafe-typecast)
            if (o < out.length) out[o++] = bytes1(uint8(n >> 16));
            // forge-lint: disable-next-item(unsafe-typecast)
            if (o < out.length) out[o++] = bytes1(uint8(n >> 8));
            // forge-lint: disable-next-item(unsafe-typecast)
            if (o < out.length) out[o++] = bytes1(uint8(n));
        }
    }

    /// @dev Strip a fixed ASCII prefix; reverts if absent.
    function stripPrefix(string memory s, string memory prefix) internal pure returns (string memory) {
        bytes memory b = bytes(s);
        bytes memory p = bytes(prefix);
        require(b.length >= p.length, "short");
        for (uint256 i; i < p.length; ++i) {
            require(b[i] == p[i], "prefix mismatch");
        }
        bytes memory r = new bytes(b.length - p.length);
        for (uint256 i; i < r.length; ++i) {
            r[i] = b[i + p.length];
        }
        return string(r);
    }

    function startsWith(bytes memory b, bytes memory p) internal pure returns (bool) {
        if (b.length < p.length) return false;
        for (uint256 i; i < p.length; ++i) {
            if (b[i] != p[i]) return false;
        }
        return true;
    }

    function contains(bytes memory h, bytes memory n) internal pure returns (bool) {
        if (n.length > h.length) return false;
        for (uint256 i; i <= h.length - n.length; ++i) {
            bool ok = true;
            for (uint256 j; j < n.length; ++j) {
                if (h[i + j] != n[j]) {
                    ok = false;
                    break;
                }
            }
            if (ok) return true;
        }
        return false;
    }

    function hashPair(bytes32 a, bytes32 b) internal pure returns (bytes32) {
        return a < b ? keccak256(abi.encodePacked(a, b)) : keccak256(abi.encodePacked(b, a));
    }

    /// @dev Root and proof for a 4-leaf tree.
    function tree4(bytes32[4] memory leaves, uint256 index)
        internal
        pure
        returns (bytes32 root, bytes32[] memory proof)
    {
        bytes32 n01 = hashPair(leaves[0], leaves[1]);
        bytes32 n23 = hashPair(leaves[2], leaves[3]);
        root = hashPair(n01, n23);
        proof = new bytes32[](2);
        proof[0] = leaves[index ^ 1];
        proof[1] = index < 2 ? n23 : n01;
    }
}
