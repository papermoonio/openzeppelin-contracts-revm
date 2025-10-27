/**
 * REVM-compatible fixture loader
 *
 * Replaces @nomicfoundation/hardhat-network-helpers loadFixture
 * for networks that don't support snapshots (eth_snapshot/eth_revert).
 *
 * Instead of taking a snapshot and reverting, this simply re-runs
 * the fixture function each time.
 *
 * Usage:
 *   const { loadLocalFixture } = require('./helpers/local-fixture');
 *
 *   async function fixture() {
 *     const token = await ethers.deployContract('ERC20', ['Token', 'TKN']);
 *     return { token };
 *   }
 *
 *   beforeEach(async function () {
 *     Object.assign(this, await loadLocalFixture(fixture));
 *   });
 *
 * Note: REVM only has 2 built-in funded accounts. If you need more accounts,
 * make sure to fund them in your fixture function by transferring from account[0].
 */

const { ethers } = require('hardhat');

/**
 * Fund additional accounts for REVM testing
 * REVM only provides 2 funded accounts by default
 * @param {number} accountCount - Number of accounts to fund (default: 10)
 * @param {string} fundAmount - Amount to fund each account (default: 100 ETH)
 */
async function fundAccounts(accountCount = 10, fundAmount = '100') {
  const accounts = await ethers.getSigners();

  if (accounts.length > 2) {
    const funder = accounts[0];
    const amount = ethers.parseEther(fundAmount);

    for (let i = 2; i < Math.min(accounts.length, accountCount); i++) {
      const balance = await ethers.provider.getBalance(accounts[i].address);
      if (balance < amount) {
        await funder.sendTransaction({
          to: accounts[i].address,
          value: amount,
        });
      }
    }
  }
}

/**
 * Load fixture by re-executing it (no snapshot)
 * @param {Function} fixture - Async function that deploys contracts and returns test context
 * @returns {Promise<Object>} The fixture result
 */
async function loadLocalFixture(fixture) {
  // Simply execute the fixture function
  // No caching, no snapshots - just redeploy everything
  return await fixture();
}

/**
 * Conditionally use loadFixture or loadLocalFixture based on network
 * @param {Function} fixture - Async function that deploys contracts
 * @returns {Promise<Object>} The fixture result
 */
async function loadFixtureCompat(fixture) {
  const hre = require('hardhat');
  const networkName = hre.network.name;

  // Use snapshot-based loadFixture only on Hardhat Network
  if (networkName === 'hardhat') {
    const { loadFixture } = require('@nomicfoundation/hardhat-network-helpers');
    return await loadFixture(fixture);
  }

  // Use re-deploy approach on external networks (like local REVM)
  return await loadLocalFixture(fixture);
}

module.exports = {
  loadLocalFixture,
  loadFixtureCompat,
  fundAccounts,
};
