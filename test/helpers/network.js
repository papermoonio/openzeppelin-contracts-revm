/**
 * Network detection and compatibility helpers for testing
 *
 * Provides utilities to detect network type and handle
 * test cases that require Hardhat Network-specific features.
 */

const hre = require('hardhat');

/**
 * Check if running on Hardhat Network
 * @returns {boolean} true if network is 'hardhat', false otherwise
 */
function isHardhatNetwork() {
  return hre.network.name === 'hardhat';
}

/**
 * Skip test if NOT running on Hardhat Network
 *
 * Use this helper to skip tests that require Hardhat Network-specific features
 * not available in other networks (REVM, moonbase, mainnet, etc.):
 * - mine() - Manual block mining
 * - evm_setCode - Runtime code modification
 * - evm_snapshot/evm_revert - State snapshots (handled by loadFixture patch)
 * - impersonateAccount - Account impersonation without private key
 * - setBalance - Arbitrary balance setting
 *
 * Usage in test:
 * ```javascript
 * const { skipIfNotHardhat } = require('../helpers/network');
 *
 * it('test that uses mine()', function () {
 *   if (skipIfNotHardhat()) this.skip();
 *   // ... test code
 * });
 * ```
 *
 * @returns {boolean} true if should skip (not on Hardhat), false otherwise
 */
function skipIfNotHardhat() {
  return !isHardhatNetwork();
}

module.exports = {
  isHardhatNetwork,
  skipIfNotHardhat,
};
