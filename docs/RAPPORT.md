# Rapport final — Conception d'une DApp Blockchain pour la Supply Chain : cas d'usage apicole

## 1. Introduction
Le miel est l'un des produits alimentaires les plus falsifiés (ajout de sirops, fausse origine florale ou géographique). Les registres papier ou centralisés peuvent être modifiés a posteriori et ne permettent pas au consommateur de vérifier l'information. Ce projet propose une application décentralisée (DApp) fondée sur la blockchain pour assurer une traçabilité complète, transparente et infalsifiable, de la ruche au consommateur final.

## 2. Problématique et objectifs
**Problématique** : comment permettre à tous les acteurs de la filière apicole de partager un historique fiable d'un lot de miel, sans tiers de confiance unique ?

**Objectifs** : (1) enregistrer chaque étape de façon immuable ; (2) imposer des règles métier vérifiables (qualité avant circulation, ordre des étapes) ; (3) permettre au consommateur de vérifier un lot par QR code ; (4) fournir une interface adaptée à chaque acteur.

## 3. Acteurs et cas d'usage
| Acteur | Rôle on-chain | Actions |
|---|---|---|
| Administrateur | DEFAULT_ADMIN_ROLE | Attribue/retire les rôles |
| Apiculteur | BEEKEEPER_ROLE | Enregistre ruches et récoltes, transfère le lot certifié |
| Laboratoire | LAB_ROLE | Certifie ou rejette un lot (empreinte du rapport) |
| Transformateur | PROCESSOR_ROLE | Conditionne (n° de lot, nb de pots), transfère |
| Distributeur | DISTRIBUTOR_ROLE | Transporte, transfère au détaillant |
| Détaillant | RETAILER_ROLE | Reçoit et met en vente |
| Consommateur | — | Vérifie un lot (lecture libre) |

Cas d'usage : enregistrer une ruche ; déclarer une récolte ; certifier/rejeter ; transférer ; conditionner ; vérifier un lot.

## 4. Choix technologiques
| Couche | Choix | Justification |
|---|---|---|
| Blockchain | Ethereum (EVM), testnet Sepolia | Écosystème mature, outils de test |
| Contrat | Solidity 0.8.24 + OpenZeppelin | Standard de l'industrie, gestion des rôles auditée |
| Environnement | Hardhat | Compilation, tests, déploiement, réseau local |
| Frontend | React + Vite + ethers v6 | Interaction directe avec MetaMask |
| Stockage de fichiers | IPFS (Pinata) ou empreinte SHA-256 | Seule l'empreinte est stockée on-chain (coût réduit) |

## 5. Architecture
```
Utilisateur ── DApp React ── ethers.js ── MetaMask ──► HoneyTrace.sol (EVM)
                   │                                        │
                   └──── IPFS (rapports) ◄──── empreinte/CID stockée on-chain
```
La lecture publique (page de vérification) utilise directement un nœud RPC, sans portefeuille. Les écritures sont signées par l'acteur via MetaMask.

## 6. Conception du smart contract
**Modèle de données** : `Hive` (id, apiculteur, nom, lieu, source florale), `Batch` (id, ruche, propriétaire, date, quantité, type, étape, empreinte du rapport, n° de lot, nb de pots), `TraceEvent` (étape, acteur, horodatage, lieu, note).

**Machine à états d'un lot** :
```
Harvested --(labo OK)--> Certified --> Processing --> Distribution --> Retail
     \--(labo KO)--> Rejected (bloqué)
```
**Règles imposées par le code** : seul le propriétaire courant transfère ; le destinataire doit détenir le rôle de l'étape suivante ; un lot non certifié ou rejeté ne circule pas ; le conditionnement n'est possible que chez le transformateur ; l'historique est en ajout seul (aucune fonction de modification ou de suppression).

**Vérification** : `verifyBatch(id)` renvoie l'authenticité (lot non rejeté et rapport enregistré), le lot, la ruche et le nombre d'événements ; `getHistory(id)` renvoie la chronologie complète.

## 7. Implémentation de la DApp
- **Vérifier** (publique) : recherche par numéro ou QR code, verdict d'authenticité, fiche du lot, chronologie, contrôle d'un fichier de rapport par comparaison SHA-256.
- **Tous les lots** : tableau de bord par étape.
- **Mon espace** (selon les rôles du compte connecté) : formulaires apiculteur ; file d'analyse du laboratoire avec dépôt du rapport ; lots détenus avec conditionnement et transfert.
- **Admin** : attribution et retrait des rôles.
- Les erreurs du contrat (NotOwner, WrongStage, InvalidRecipient…) sont affichées à l'utilisateur.

## 8. Tests et validation
19 tests automatisés (Hardhat/Chai) :
- flux complet de la ruche au détaillant ;
- contrôle des rôles (grant/revoke, accès refusé) ;
- ordre des étapes, rôle du destinataire, propriété du lot ;
- lot rejeté bloqué ; double certification refusée ;
- validations d'entrée (nom vide, quantité nulle, lot de fabrication vide) ;
- identifiants inconnus ; événements émis ; historique ordonné.

Validation d'intégration : déploiement local, jeu de données de démonstration, lecture des lots et de l'historique par les fonctions de la DApp, build de production du frontend.

## 9. Sécurité
- Contrôle d'accès par rôles (OpenZeppelin AccessControl).
- Erreurs personnalisées, pas de dépendance à `tx.origin`, pas d'envoi d'ETH, pas d'appel externe : surface d'attaque réduite (pas de réentrance possible).
- Historique en ajout seul.
- Gestion des clés : `.env` exclu du dépôt, compte dédié aux tests.
- Pour aller plus loin : analyse statique (Slither), audit externe avant tout usage réel.

## 10. Limites et perspectives
- **Problème de l'oracle** : la blockchain garantit qu'une donnée ne change pas après enregistrement, pas qu'elle est vraie à l'entrée. Atténuation : acteurs vérifiés par l'administrateur, rapports de laboratoire empreintés, et à terme capteurs IoT (poids, température) signant leurs mesures.
- **Administration centralisée** : l'attribution des rôles repose sur un administrateur ; évolution possible vers un multisig ou une gouvernance par organisation.
- **Confidentialité** : toutes les données sont publiques sur une chaîne publique ; une chaîne permissionnée ou un L2 peut être envisagé.
- **Coûts** : déploiement sur un L2 pour réduire les frais de gas.
- **Évolutions** : lots fractionnés (un lot de récolte vers plusieurs lots de vente), NFT par pot, application mobile de scan.

## 11. Conclusion
Le projet livre une chaîne de traçabilité fonctionnelle : un contrat testé qui encode les règles de la filière, une DApp utilisable par chaque acteur et une vérification publique par QR code. Il démontre que la blockchain apporte une preuve d'historique non modifiable, à condition d'encadrer l'entrée des données.

## Annexe : planning réalisé
| Étape | Livrable |
|---|---|
| Analyse et conception | `docs/CONCEPTION.md` |
| Smart contract et tests de base | `contracts/`, `test/HoneyTrace.test.js` |
| Tests étendus, déploiement | `test/HoneyTrace.extended.test.js`, `scripts/` |
| DApp, QR code, IPFS | `frontend/` |
| Rapport et démonstration | `docs/RAPPORT.md`, README |
