export function chainName(chainId: number | null): string {
  switch (chainId) {
    case 1:
      return "Ethereum";
    case 11155111:
      return "Sepolia";
    case 17000:
      return "Holesky";
    case 31337:
      return "Hardhat Local";
    default:
      return chainId === null ? "Not connected" : `Chain ${chainId}`;
  }
}

export function explorerTxUrl(chainId: number | null, hash: string): string | null {
  if (chainId === 1) return `https://etherscan.io/tx/${hash}`;
  if (chainId === 11155111) return `https://sepolia.etherscan.io/tx/${hash}`;
  if (chainId === 17000) return `https://holesky.etherscan.io/tx/${hash}`;
  return null;
}
