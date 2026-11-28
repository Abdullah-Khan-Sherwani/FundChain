export const NETWORKS = {
  31337: {
    chainId: 31337,
    chainIdHex: '0x7a69',
    name: 'Hardhat Local',
    shortName: 'Hardhat',
    rpcUrl: 'http://127.0.0.1:8545',
    currency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
    explorerUrl: null,
  },
  11155111: {
    chainId: 11155111,
    chainIdHex: '0xaa36a7',
    name: 'Sepolia Testnet',
    shortName: 'Sepolia',
    rpcUrl: 'https://rpc.sepolia.org',
    currency: { name: 'Sepolia Ether', symbol: 'ETH', decimals: 18 },
    explorerUrl: 'https://sepolia.etherscan.io',
  },
};

export function getNetworkInfo(chainId) {
  if (!chainId) return { name: 'Not Connected', shortName: 'Disconnected', supported: false };
  const known = NETWORKS[Number(chainId)];
  if (known) return { ...known, supported: true };
  return {
    chainId: Number(chainId),
    name: `Chain #${chainId}`,
    shortName: `#${chainId}`,
    supported: false,
    explorerUrl: null,
  };
}

export function getExplorerTxUrl(chainId, txHash) {
  const net = NETWORKS[Number(chainId)];
  if (!net || !net.explorerUrl || !txHash) return null;
  return `${net.explorerUrl}/tx/${txHash}`;
}

export function getExplorerAddressUrl(chainId, address) {
  const net = NETWORKS[Number(chainId)];
  if (!net || !net.explorerUrl || !address) return null;
  return `${net.explorerUrl}/address/${address}`;
}

export async function switchOrAddNetwork(chainId) {
  if (!window.ethereum) {
    throw new Error('MetaMask is not installed.');
  }
  const target = NETWORKS[Number(chainId)];
  if (!target) {
    throw new Error(`Unsupported network ID: ${chainId}`);
  }
  try {
    await window.ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: target.chainIdHex }],
    });
  } catch (err) {
    if (err.code === 4902) {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: target.chainIdHex,
            chainName: target.name,
            rpcUrls: [target.rpcUrl],
            nativeCurrency: target.currency,
            blockExplorerUrls: target.explorerUrl ? [target.explorerUrl] : [],
          },
        ],
      });
    } else {
      throw err;
    }
  }
}
