const hre = require('hardhat');

async function main() {
  const signers = await hre.ethers.getSigners();
  console.log('Total signers:', signers.length);
  for (let i = 0; i < Math.min(10, signers.length); i++) {
    const balance = await hre.ethers.provider.getBalance(signers[i].address);
    console.log(`  [${i}]: ${signers[i].address} (${hre.ethers.formatEther(balance)} ETH)`);
  }
}

main().catch(console.error);
