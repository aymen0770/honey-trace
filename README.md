# 🍯 HoneyTrace — DApp Blockchain pour la traçabilité du miel

Conception d'une DApp Blockchain pour la Supply Chain : cas d'usage apicole.
Traçabilité complète, transparente et infalsifiable, de la ruche au consommateur final.

## Fonctionnalités
- Smart contract Solidity (rôles, machine à états, historique immuable)
- 19 tests automatisés (flux complet, sécurité, cas limites)
- DApp React + MetaMask : espaces par rôle (apiculteur, laboratoire, transformateur, distributeur, détaillant, admin)
- Page publique de vérification avec **QR code** et contrôle d'un rapport par empreinte SHA-256
- Rapports de laboratoire : empreinte SHA-256 ou envoi sur **IPFS** (Pinata, optionnel)
- Déploiement local (Hardhat) et public (Sepolia)

## Prérequis
Node.js LTS (22 ou 24) et l'extension MetaMask.

## Démarrage rapide (réseau local)
```bash
npm install
npm run frontend:install
npx hardhat test                  # 19 tests
```
Terminal 1 : `npx hardhat node`
Terminal 2 :
```bash
npm run deploy:local              # déploie, attribue les rôles, écrit frontend/src/contract.json
npm run seed:local                # données de démonstration (2 ruches, 4 lots)
npm run frontend                  # http://localhost:5173
```

### MetaMask (réseau local)
1. Ajouter un réseau : RPC `http://127.0.0.1:8545`, Chain ID `31337`, symbole `ETH`.
2. Importer les comptes de test affichés par `hardhat node` (clé privée) :

| Compte Hardhat | Rôle |
|---|---|
| #0 | Administrateur |
| #1 | Apiculteur |
| #2 | Laboratoire |
| #3 | Transformateur |
| #4 | Distributeur |
| #5 | Détaillant |

⚠️ Ces clés sont publiques : ne les utilisez **jamais** sur un réseau réel.

## Déploiement sur Sepolia
1. Copier `.env.example` en `.env`, renseigner `SEPOLIA_RPC_URL` et `PRIVATE_KEY` (compte de test avec de l'ETH Sepolia).
2. `npm run deploy:sepolia`
3. Attribuer les rôles depuis l'onglet **Admin** de la DApp (ou via les variables `*_ADDRESS` du `.env`).
4. `npm run frontend`, puis choisir le réseau Sepolia dans MetaMask.

## IPFS (optionnel)
Créer `frontend/.env` avec `VITE_PINATA_JWT=<jeton Pinata>`. Sans jeton, l'application enregistre l'empreinte SHA-256 du rapport.

## Commandes utiles
| Commande | Rôle |
|---|---|
| `npm test` | Tests unitaires |
| `npm run coverage` | Couverture de code |
| `npm run gas` | Rapport de consommation de gas |
| `npm --prefix frontend run build` | Build de production de la DApp |

## Structure
```
contracts/HoneyTrace.sol      contrat intelligent
test/                         tests (de base + étendus)
scripts/deploy.js | seed.js   déploiement et données de démo
frontend/                     DApp React (Vite + ethers v6)
docs/CONCEPTION.md            analyse et conception
docs/RAPPORT.md               rapport final
```

## Sécurité
- Ne jamais committer `.env`. Utiliser un compte de test dédié.
- Contrôle d'accès OpenZeppelin AccessControl ; erreurs personnalisées ; historique en ajout seul.
