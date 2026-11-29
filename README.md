# HoneyTrace — DApp Blockchain pour la traçabilité du miel

Conception d'une DApp Blockchain pour la Supply Chain : cas d'usage apicole.
Traçabilité complète, transparente et infalsifiable : de la ruche au consommateur final.

## Stack
| Couche | Technologie |
|---|---|
| Smart contract | Solidity 0.8.24 + OpenZeppelin AccessControl |
| Environnement | Hardhat (réseau local, tests Chai/Mocha) |
| Frontend (Semaine 3-4) | React + Vite + ethers.js + MetaMask |
| Stockage off-chain (Semaine 5) | IPFS (rapports de laboratoire, photos) |
| Réseau de test | Sepolia |

## Démarrage rapide
```bash
npm install
npx hardhat test              # exécuter les tests
npx hardhat node              # terminal 1 : blockchain locale
npm run deploy:local          # terminal 2 : déploiement + rôles de démo
```

## Structure
```
contracts/HoneyTrace.sol   # logique métier on-chain
test/HoneyTrace.test.js    # tests unitaires
scripts/deploy.js          # déploiement
docs/CONCEPTION.md         # analyse, acteurs, cas d'usage, architecture, planning
```
