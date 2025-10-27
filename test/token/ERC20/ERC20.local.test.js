const { ethers } = require('hardhat');
const { expect } = require('chai');
const { loadLocalFixture } = require('../../helpers/local-fixture');

const name = 'My Token';
const symbol = 'MTKN';
const initialSupply = 100n;

describe('ERC20 (REVM Compatible)', function () {
  async function deployTokenFixture() {
    const accounts = await ethers.getSigners();

    // Fund additional accounts if needed (REVM only has 2 funded accounts by default)
    if (accounts.length > 2) {
      const funder = accounts[0];
      const fundAmount = ethers.parseEther('100');

      // Fund accounts 2-9 from account 0
      for (let i = 2; i < Math.min(accounts.length, 10); i++) {
        const balance = await ethers.provider.getBalance(accounts[i].address);
        if (balance < fundAmount) {
          await funder.sendTransaction({
            to: accounts[i].address,
            value: fundAmount,
          });
        }
      }
    }

    const [holder, recipient, spender] = accounts;

    const token = await ethers.deployContract('$ERC20', [name, symbol]);
    await token.$_mint(holder, initialSupply);

    return { accounts, holder, recipient, spender, token };
  }

  beforeEach(async function () {
    const fixture = await loadLocalFixture(deployTokenFixture);
    Object.assign(this, fixture);
  });

  describe('metadata', function () {
    it('has a name', async function () {
      expect(await this.token.name()).to.equal(name);
    });

    it('has a symbol', async function () {
      expect(await this.token.symbol()).to.equal(symbol);
    });

    it('has 18 decimals', async function () {
      expect(await this.token.decimals()).to.equal(18n);
    });
  });

  describe('total supply', function () {
    it('returns the total token value', async function () {
      expect(await this.token.totalSupply()).to.equal(initialSupply);
    });
  });

  describe('balanceOf', function () {
    it('returns zero when account has no tokens', async function () {
      expect(await this.token.balanceOf(this.recipient)).to.equal(0n);
    });

    it('returns the amount of tokens owned by the account', async function () {
      expect(await this.token.balanceOf(this.holder)).to.equal(initialSupply);
    });
  });

  describe('transfer', function () {
    it('transfers tokens between accounts', async function () {
      const amount = 50n;

      await expect(this.token.connect(this.holder).transfer(this.recipient, amount))
        .to.emit(this.token, 'Transfer')
        .withArgs(this.holder.address, this.recipient.address, amount);

      expect(await this.token.balanceOf(this.holder)).to.equal(initialSupply - amount);
      expect(await this.token.balanceOf(this.recipient)).to.equal(amount);
    });

    it('reverts when sender has insufficient balance', async function () {
      const amount = initialSupply + 1n;

      await expect(this.token.connect(this.holder).transfer(this.recipient, amount))
        .to.be.revertedWithCustomError(this.token, 'ERC20InsufficientBalance')
        .withArgs(this.holder.address, initialSupply, amount);
    });

    it('reverts when transferring to zero address', async function () {
      await expect(this.token.connect(this.holder).transfer(ethers.ZeroAddress, 50n))
        .to.be.revertedWithCustomError(this.token, 'ERC20InvalidReceiver')
        .withArgs(ethers.ZeroAddress);
    });
  });

  describe('approve', function () {
    it('approves the requested amount', async function () {
      const amount = 50n;

      await expect(this.token.connect(this.holder).approve(this.spender, amount))
        .to.emit(this.token, 'Approval')
        .withArgs(this.holder.address, this.spender.address, amount);

      expect(await this.token.allowance(this.holder, this.spender)).to.equal(amount);
    });

    it('replaces the current allowance', async function () {
      await this.token.connect(this.holder).approve(this.spender, 100n);
      await this.token.connect(this.holder).approve(this.spender, 50n);

      expect(await this.token.allowance(this.holder, this.spender)).to.equal(50n);
    });
  });

  describe('transferFrom', function () {
    beforeEach(async function () {
      // Approve spender
      await this.token.connect(this.holder).approve(this.spender, 100n);
    });

    it('transfers tokens using allowance', async function () {
      const amount = 50n;

      await expect(this.token.connect(this.spender).transferFrom(this.holder, this.recipient, amount))
        .to.emit(this.token, 'Transfer')
        .withArgs(this.holder.address, this.recipient.address, amount);

      expect(await this.token.balanceOf(this.holder)).to.equal(initialSupply - amount);
      expect(await this.token.balanceOf(this.recipient)).to.equal(amount);
      expect(await this.token.allowance(this.holder, this.spender)).to.equal(50n);
    });

    it('reverts when allowance is insufficient', async function () {
      const amount = 150n;

      await expect(this.token.connect(this.spender).transferFrom(this.holder, this.recipient, amount))
        .to.be.revertedWithCustomError(this.token, 'ERC20InsufficientAllowance')
        .withArgs(this.spender.address, 100n, amount);
    });
  });

  describe('_mint', function () {
    it('increases recipient balance', async function () {
      const amount = 50n;

      await expect(this.token.$_mint(this.recipient, amount))
        .to.emit(this.token, 'Transfer')
        .withArgs(ethers.ZeroAddress, this.recipient.address, amount);

      expect(await this.token.balanceOf(this.recipient)).to.equal(amount);
      expect(await this.token.totalSupply()).to.equal(initialSupply + amount);
    });

    it('reverts when minting to zero address', async function () {
      await expect(this.token.$_mint(ethers.ZeroAddress, 50n))
        .to.be.revertedWithCustomError(this.token, 'ERC20InvalidReceiver')
        .withArgs(ethers.ZeroAddress);
    });
  });

  describe('_burn', function () {
    it('decreases holder balance', async function () {
      const amount = 50n;

      await expect(this.token.$_burn(this.holder, amount))
        .to.emit(this.token, 'Transfer')
        .withArgs(this.holder.address, ethers.ZeroAddress, amount);

      expect(await this.token.balanceOf(this.holder)).to.equal(initialSupply - amount);
      expect(await this.token.totalSupply()).to.equal(initialSupply - amount);
    });

    it('reverts when burning more than balance', async function () {
      const amount = initialSupply + 1n;

      await expect(this.token.$_burn(this.holder, amount))
        .to.be.revertedWithCustomError(this.token, 'ERC20InsufficientBalance')
        .withArgs(this.holder.address, initialSupply, amount);
    });
  });
});
