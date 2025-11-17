/**
 * Network detection and compatibility helpers for testing
 *
 * Provides utilities to detect REVM (local network) and handle
 * test cases that require features not available in REVM.
 */

const hre = require('hardhat');

/**
 * Check if running on REVM (local network)
 * @returns {boolean} true if network is 'local' (REVM), false otherwise
 */
function isLocalNetwork() {
  return hre.network.name === 'local';
}

/**
 * Skip test if running on REVM (local network)
 *
 * Use this helper to skip tests that require Hardhat Network-specific features
 * not available in REVM:
 * - mine() - Manual block mining
 * - evm_setCode - Runtime code modification
 * - evm_snapshot/evm_revert - State snapshots
 * - impersonateAccount - Account impersonation without private key
 * - setBalance - Arbitrary balance setting
 *
 * Usage in test:
 * ```javascript
 * const { skipIfLocalNetwork } = require('../helpers/network');
 *
 * it('test that uses mine()', function () {
 *   if (skipIfLocalNetwork()) this.skip();
 *   // ... test code
 * });
 * ```
 *
 * @returns {boolean} true if should skip (on REVM), false otherwise
 */
function skipIfLocalNetwork() {
  return isLocalNetwork();
}

module.exports = {
  isLocalNetwork,
  skipIfLocalNetwork,
};
