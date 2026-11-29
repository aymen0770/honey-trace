# Analyse et conception — HoneyTrace (Semaine 1)

## 1. Problématique
Le miel est l'un des produits les plus falsifiés au monde (ajout de sirops, fausse origine florale ou géographique).
Les registres papier ou centralisés sont modifiables et peu transparents. Le consommateur ne peut pas vérifier
l'origine ni la qualité du produit.

**Objectif** : une DApp où chaque étape (récolte, analyse, conditionnement, distribution, vente)
est enregistrée de façon immuable et vérifiable par tous.

## 2. Acteurs et rôles
| Acteur | Rôle on-chain | Actions |
|---|---|---|
| Administrateur | `DEFAULT_ADMIN_ROLE` | Attribue les rôles aux acteurs vérifiés |
| Apiculteur | `BEEKEEPER_ROLE` | Enregistre ruches, déclare récoltes, transfère le lot certifié |
| Laboratoire | `LAB_ROLE` | Certifie ou rejette un lot (hash du rapport) |
| Transformateur | `PROCESSOR_ROLE` | Conditionne (n° de lot, nb de pots), transfère |
| Distributeur | `DISTRIBUTOR_ROLE` | Transporte, transfère au détaillant |
| Détaillant | `RETAILER_ROLE` | Reçoit le lot, le met en vente |
| Consommateur | aucun (lecture libre) | Scanne le QR code et vérifie l'authenticité |

## 3. Cas d'usage principaux
1. **UC1** Enregistrer une ruche (localisation, source florale)
2. **UC2** Déclarer une récolte → création d'un lot
3. **UC3** Certifier / rejeter un lot (laboratoire)
4. **UC4** Transférer le lot d'un acteur au suivant (ordre imposé)
5. **UC5** Conditionner le lot (lot de fabrication, nombre de pots)
6. **UC6** Vérifier un lot (consommateur) : historique complet + authenticité

## 4. Cycle de vie d'un lot
```
Harvested --(Lab OK)--> Certified --> Processing --> Distribution --> Retail
     \--(Lab KO)--> Rejected  (bloqué, aucun transfert possible)
```
Règles : seul le propriétaire courant peut transférer ; le destinataire doit détenir le rôle
du maillon suivant ; un lot non certifié ne peut pas quitter l'apiculteur.

## 5. Architecture
```
 Utilisateur ── React DApp ── ethers.js ── MetaMask ──► HoneyTrace.sol (EVM)
                     │                                       │
                     └──────── IPFS (rapports, photos) ◄──── hash (CID) stocké on-chain
```
Principe : on-chain = preuves et états critiques ; off-chain (IPFS) = fichiers volumineux, seul le hash est sur la chaîne.

## 6. Modèle de données (on-chain)
- **Hive** : id, beekeeper, name, location, floralSource, active
- **Batch** : id, hiveId, currentOwner, harvestDate, quantityGrams, honeyType, stage, labReportHash, lotCode, units
- **TraceEvent** : stage, actor, timestamp, location, note (journal append-only par lot)

## 7. Sécurité
- Contrôle d'accès par rôles (OpenZeppelin AccessControl)
- Erreurs personnalisées (`NotOwner`, `WrongStage`, `InvalidRecipient`) → moins de gas, messages clairs
- Historique append-only : aucune fonction de suppression ni de modification d'événement
- Compilé sans avertissement ; 5 tests couvrant le flux complet et les cas d'erreur

## 8. Planning (6 semaines)
| Semaine | Livrable |
|---|---|
| **1** | Analyse, conception, smart contract complet + tests + script de déploiement |
| 2 | Tests étendus (couverture, gas), événements, déploiement Sepolia, rapport d'audit simple (Slither) |
| 3 | Frontend : connexion MetaMask, tableau de bord par rôle, formulaires apiculteur/labo |
| 4 | Frontend : transformateur/distributeur/détaillant + page publique de vérification + QR code |
| 5 | Intégration IPFS (rapports labo, photos), lecture des événements, timeline visuelle |
| 6 | Tests de bout en bout, rapport final, présentation, vidéo de démonstration |
