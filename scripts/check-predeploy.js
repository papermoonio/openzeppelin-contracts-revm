const hre = require('hardhat');

async function main() {
  console.log('Network:', hre.network.name);
  console.log('\nChecking predeploy object...\n');

  // Check if predeploy exists
  if (hre.predeploy) {
    console.log('✅ predeploy object exists');
    console.log('Keys:', Object.keys(hre.predeploy));

    if (hre.predeploy.entrypoint) {
      console.log('\nEntrypoint versions:');
      for (const [version, address] of Object.entries(hre.predeploy.entrypoint)) {
        console.log(`  ${version}: ${address}`);
      }
    } else {
      console.log('❌ predeploy.entrypoint is undefined');
    }
  } else {
    console.log('❌ predeploy object does not exist');
  }

  // Also check from require
  try {
    const { predeploy } = require('hardhat');
    console.log('\n✅ Can require predeploy from hardhat');
    console.log('predeploy:', predeploy);
  } catch (error) {
    console.log('\n❌ Cannot require predeploy:', error.message);
  }
}

main().catch(console.error);
