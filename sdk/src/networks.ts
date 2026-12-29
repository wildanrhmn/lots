import testnet from '../../deployments/testnet.json' with { type: 'json' };

export interface Network {
  name: 'testnet' | 'mainnet';
  rpcUrl: string;
  passphrase: string;
  beacon: string;
  lots: string;
  /** The native XLM token contract. */
  xlm: string;
}

export const TESTNET: Network = {
  name: 'testnet',
  rpcUrl: 'https://soroban-testnet.stellar.org',
  passphrase: 'Test SDF Network ; September 2015',
  beacon: testnet.beacon,
  lots: testnet.lots,
  xlm: 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC',
};
