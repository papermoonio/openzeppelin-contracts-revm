/**
 * REVM Test Setup and Compatibility Layer
 *
 * This file provides:
 * 1. Auto-patching of loadFixture for REVM (no snapshots)
 * 2. Automatic account funding (REVM only has 2 funded accounts)
 * 3. Skip tests that require unsupported features (setCode, predeploy, etc.)
 */

const { extendEnvironment } = require('hardhat/config');
const Module = require('module');

// Track if accounts have been funded
let accountsFunded = false;

/**
 * Fund additional accounts for REVM
 */
async function fundAccounts(ethers) {
  if (accountsFunded) return;

  try {
    const accounts = await ethers.getSigners();

    if (accounts.length > 2) {
      const funder = accounts[0];
      const fundAmount = ethers.parseEther('100');

      for (let i = 2; i < Math.min(accounts.length, 10); i++) {
        const balance = await ethers.provider.getBalance(accounts[i].address);
        if (balance < fundAmount) {
          const tx = await funder.sendTransaction({
            to: accounts[i].address,
            value: fundAmount,
          });
          await tx.wait();
        }
      }
    }

    accountsFunded = true;
  } catch (error) {
    // Silent fail - tests will handle insufficient funds
  }
}

/**
 * Check if running on REVM
 */
async function isREVM(provider) {
  try {
    const version = await provider.request({ method: 'web3_clientVersion' });
    return version.toLowerCase().includes('revm');
  } catch {
    return false;
  }
}

/**
 * Extend Hardhat environment with REVM helpers
 */
extendEnvironment((hre) => {
  // Add REVM detection helper
  hre.isREVM = async () => {
    const cached = hre._isREVM;
    if (cached !== undefined) return cached;
    hre._isREVM = await isREVM(hre.network.provider);
    return hre._isREVM;
  };

  // Helper to check if running on local REVM network
  hre.isLocalNetwork = () => hre.network.name === 'local';

  // Patch ethers signers to set higher priority fees for REVM (local network only)
  // REVM's priority fee requirement is unstable and varies during operation
  if (hre.network.name === 'local') {
    const originalGetSigners = hre.ethers.getSigners.bind(hre.ethers);

    function patchSigner(signer) {
      if (!signer._patched) {
        const originalSendTransaction = signer.sendTransaction.bind(signer);

        signer.sendTransaction = async function(tx) {
          // Set safe priority fee to handle REVM's varying requirements (observed: 3-652 wei)
          // Note: REVM's requirements change dynamically, so this may not always work
          if (!tx.maxPriorityFeePerGas && !tx.gasPrice) {
            tx.maxPriorityFeePerGas = 1000; // 1000 wei (safe margin above observed requirements)
          }
          if (!tx.maxFeePerGas && !tx.gasPrice) {
            tx.maxFeePerGas = 2000000000; // 2 gwei
          }

          // Add 3x gas buffer to handle REVM's dryrun block.number issue
          // REVM dryrun uses previous block number, causing gas underestimation for Checkpoint operations
          // When dryrun thinks it can UPDATE an existing checkpoint, but actual execution needs to CREATE new one
          if (!tx.gasLimit) {
            try {
              const estimated = await this.estimateGas(tx);
              // 3x buffer for Checkpoint operations (UPDATE vs CREATE mismatch)
              tx.gasLimit = estimated * 3n;
            } catch (error) {
              // If estimation fails, let the transaction proceed without explicit gasLimit
              // The network will use its default gas limit
            }
          }

          return originalSendTransaction(tx);
        };

        signer._patched = true;
      }
      return signer;
    }

    hre.ethers.getSigners = async function() {
      const signers = await originalGetSigners();
      signers.forEach(patchSigner);
      return signers;
    };

    // Patch deployContract to ensure signer is patched
    const originalDeployContract = hre.ethers.deployContract.bind(hre.ethers);
    hre.ethers.deployContract = async function(contractName, args, signer) {
      // Get signers to ensure they're all patched
      await hre.ethers.getSigners();
      return originalDeployContract(contractName, args, signer);
    };

    // Patch getContractFactory to ensure returned factory's signer is patched
    const originalGetContractFactory = hre.ethers.getContractFactory.bind(hre.ethers);
    hre.ethers.getContractFactory = async function(contractName, signer) {
      // Get signers to ensure they're all patched
      await hre.ethers.getSigners();
      return originalGetContractFactory(contractName, signer);
    };
  }

  // Note: hardhat-predeploy plugin will initialize hre.predeploy for hardhat network
  // For local (REVM) network, predeploy contracts won't actually be deployed,
  // but tests may iterate over predeploy.entrypoint, so we provide mock addresses
  if (hre.network.name === 'local') {
    // Provide mock predeploy object for REVM to prevent test loading errors
    // These addresses won't have deployed contracts, but tests can check their existence
    if (!hre.predeploy) {
      hre.predeploy = {};
    }
    if (!hre.predeploy.entrypoint) {
      hre.predeploy.entrypoint = {
        v07: '0x0000000071727De22E5E9d8BAf0edAc6f37da032',
        v08: '0x4337084D9E255Ff0702461CF8895CE9E3b5Ff108',
      };
    }
    if (!hre.predeploy.senderCreator) {
      hre.predeploy.senderCreator = {
        v07: '0xEFC2c1444eBCC4Db75e7613d20C6a62fF67A167C',
        v08: '0x449ED7C3e6Fee6a97311d4b55475DF59C44AdD33',
      };
    }
    if (!hre.predeploy.eip2935) {
      hre.predeploy.eip2935 = {
        target: '0x0000F90827F1C53a10cb7A02335B175320002935',
      };
    }
  }
});

/**
 * Patch Module.require to intercept hardhat-network-helpers
 */
const originalRequire = Module.prototype.require;

Module.prototype.require = function (id) {
  const module = originalRequire.apply(this, arguments);

  // Intercept hardhat-network-helpers
  if (id === '@nomicfoundation/hardhat-network-helpers') {
    const hre = require('hardhat');
    const networkName = hre.network.name;

    // Only patch on non-Hardhat networks
    if (networkName !== 'hardhat') {
      // Create patched loadFixture
      const patchedLoadFixture = async function (fixture) {
        // Fund accounts before running fixture
        await fundAccounts(hre.ethers);

        // Simply execute the fixture function (no snapshots)
        return await fixture();
      };

      // Return patched module with original functions
      return {
        ...module,
        loadFixture: patchedLoadFixture,
      };
    }
  }

  return module;
};

/**
 * Auto-skip test files that require features not supported on REVM
 *
 * For now, we just log which files would be skipped.
 * Actual skipping happens at test runtime when they fail to access entrypoint contracts.
 */
const skippedFiles = new Set();

// Check if we should skip a file (called during test file loading)
function shouldSkipTestFile(filename) {
  if (!filename || !filename.includes('/test/')) return false;

  const hre = require('hardhat');
  if (hre.network.name === 'hardhat') return false;

  // Skip Account Abstraction tests (require deployed ERC-4337 entrypoint)
  if (filename.includes('/test/account/')) {
    if (!skippedFiles.has(filename)) {
      skippedFiles.add(filename);
      const relativePath = filename.split('/test/')[1];
      console.log(`⏭️  Note: ${relativePath} requires ERC-4337 entrypoint (will skip/fail)`);
    }
    return true;
  }

  // Skip tests that explicitly use setCode
  if (filename.includes('Blockhash.test.js')) {
    if (!skippedFiles.has(filename)) {
      skippedFiles.add(filename);
      console.log(`⏭️  Note: Blockhash.test.js requires hardhat_setCode (will skip/fail)`);
    }
    return true;
  }

  return false;
}

// REVM compatibility patches are applied based on network:
// - loadFixture: patched for all non-hardhat networks (no snapshot support)
// - account funding: only for 'local' network (REVM)
// - priority fees: only for 'local' network (REVM)
