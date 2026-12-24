# Contrat des données de la formation : ce que l'app garde de chaque membre, et sous quelle forme

Ce contrat porte la version de chaque ligne, la notion de chaque trace, la clé et
l'empreinte de chaque vidéo, et le dictionnaire de toutes les colonnes au point 10. À qui sert cette page : à l'app
refaite, et à quiconque devra relire ou déplacer ces données sans en perdre une. Elle dit ce que le code fait à l'ouverture du
module 1, rien de plus. Les noms entre accents graves sont ceux du code : c'est lui qui fait foi, cette page le résume.
Chemins sous `apps/web/`.

## 1. Les règles (décisions de l'administrateur, à garder dans l'app refaite)

1. Rien de ce qu'un membre fait dans la formation ne se perd. Ce qui n'est pas gardé est écrit au point 4.
2. La durée est la vie du compte. Rien n'expire avant. Décision maintenue (K16 : la règle tient
   contre la note juridique qui proposait 13 mois pour le suivi et 2 ans pour le reste) :
   tout est gardé tant que son compte existe ; ses traces (`learning_traces`) partent aussi quand il retire son accord du
   suivi. Les deux effacements sont déjà codés ; aucune purge à date n'est codée, et aucune n'est à coder.
3. Ce que le membre efface lui-même s'efface. Aujourd'hui il ne peut pas effacer UNE réponse depuis l'app : il écrit à
   l'adresse de contact, et la procédure est au point 9.
4. Ce que la loi oblige à effacer s'efface à la suppression du compte (le déroulé exact est au point 6). C'est la seule
   suppression définitive permise.
5. Un texte marqué « détresse », sa lettre et le lien de son graphique ne sont jamais envoyés à une IA.
6. Le niveau de détresse n'est gardé nulle part : l'écran montre l'aide, rien n'est signalé.
7. Tout ce qui est gardé sort dans l'export du membre, et ce que l'app déduit de lui y figure à part.

## 2. Les tables, et ce qui y est écrit au module 1

Toutes portent `user_id` (jamais reçu du navigateur : toujours celui de la session) et s'effacent en cascade avec le compte.

### `learning_events` : le journal, une ligne par fait

La base refuse toute modification, toute suppression directe et tout vidage de cette table (déclencheurs « ajout seul » ; seule
la cascade du compte passe).
Colonnes : `event_key` (unique par membre : un renvoi n'écrit pas deux lignes), `kind`, `unit_key`, `objectif_id`, `payload`
(JSON, un contrat strict par genre : `EvenementSchema`, `src/lib/pedagogie/evenements.ts`), `content_hash`, `occurred_at`
(l'heure du navigateur, jamais fiable), `recorded_at` (l'heure du serveur), `schema_version` (la forme de la ligne :
1 est posée par la base, aucun écrivain ne l'envoie ; une forme suivante écrit son numéro : 2 existe pour `learning_traces`,
voir « Les deux formes d'une trace »).

- `event_key` est tiré par le navigateur pour ce qu'il envoie. Pour une complétion que le serveur construit lui-même (une vidéo
  et son étape, une carte et son étape, un retour de séance), la clé est dérivée : une forme d'UUID version 5 tirée de
  sha256(`<clé reçue>:<unit_key>`) (`cleDerivee`, `src/lib/pedagogie/empreinte.ts`), et `occurred_at` est l'heure reçue avec la
  clé d'origine.
- `content_hash` n'est rempli que sur la complétion d'une carte et sur un geste d'exercice : c'est l'empreinte de la carte
  servie (le `hash` de sa ligne dans `formation_contenus`). Il est vide sur toutes les autres lignes.
- L'ordre : `recorded_at` seulement. Les lignes d'une même écriture (les auto-évaluations et leur complétion ; une carte et son
  étape) ont la même heure : aucun ordre fiable entre elles.
- La base écrit les genres et les étapes avec `_` là où le code écrit `-`.

| Genre (`kind`)        | Écrit quand                                                                                             | Clé (`unit_key`)                                                                                                | Charge (`payload`)                                                                                                                                                                                                                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `unite_deverrouillee` | il touche « Commencer » ; un second toucher écrit une seconde ligne, lue comme une seule                | la première étape du premier module                                                                             | `{ source: "premiere-visite" }`                                                                                                                                                                                                                                                                                                           |
| `unite_completee`     | une étape, une vidéo, une carte ou un retour de séance est fait                                         | `<module>.<etape>`, `<module>.video.<cle>`, `<module>.carte.<carte>`, `<module>.seance`                         | `{}`                                                                                                                                                                                                                                                                                                                                      |
| `video_declaree_vue`  | il dit « j'ai déjà vu cette vidéo », à chaque essai, même raté                                          | `<module>.video.<cle>` (point 7)                                                                                | `{}`                                                                                                                                                                                                                                                                                                                                      |
| `auto_evaluation`     | son auto-évaluation : une ligne par objectif des cartes servies, écrites ensemble avec la complétion    | aucune (l'objectif est dans `objectif_id`)                                                                      | `{ objectifId, reponse, contexte: "chaud", version: 1 }`, `reponse` valant `je-sais-le-faire`, `pas-encore` ou `je-ne-sais-pas`                                                                                                                                                                                                           |
| `exercice_joue`       | un geste dans un exercice d'une carte, un moment d'une carte en scène, une fiche, un acte d'une épreuve | `<module>.carte.<carte>` ; `pratique` ; `fiche.` et un endroit (point 3 bis) ; `epreuve.<module>` (point 3 ter) | voir le point 3                                                                                                                                                                                                                                                                                                                           |
| `rappel`              | jamais au module 1 : le contrat existe, aucun écran n'écrit                                             |                                                                                                                 |                                                                                                                                                                                                                                                                                                                                           |
| `preference_modifiee` | un de ses choix, dans « Tes choix » ou à « Avant de commencer »                                         | aucune                                                                                                          | `{ champ, valeur }` ; pour le choix du suivi (`refusSuivi`), aussi `mots` : la version des mots de l'écran où il a choisi (`avant-de-commencer.2` ou `tes-choix.1` ; `avant-de-commencer.1` sur les choix d'avant, `src/lib/pedagogie/mots-du-suivi.ts`), posée par le serveur, jamais reçue ; une ligne écrite avant ce champ n'en a pas |

`unite_deverrouillee` ouvre la formation (sans elle toutes les étapes sont fermées) ; ensuite seul `unite_completee` fait avancer
le parcours ; un geste d'exercice ne fait bouger aucune étape.

### `learning_quiz_attempts` : une ligne par réponse à une question, en ajout seul comme le journal

Trois écrivains : le test de fin de module, la question qui accompagne « j'ai déjà vu cette vidéo », et une révision
(`series_id` commence par `revision.`).
Colonnes : `attempt_key` (unique par membre), `series_id` (un envoi), `ordre` (le rang dans l'envoi : c'est lui qui donne
l'ordre, `answered_at` étant le même pour toute une série ; la question de la vidéo a `ordre` 0), `item_id` et `notion_id`,
`reussie`, `binaire`, `contexte_neuf`, `content_hash` (l'empreinte de la question jugée), `answered_at` (heure du serveur),
`presented_at` (l'heure où le serveur a servi la question, voir « L'heure d'affichage » plus bas ; vide quand elle n'a pas pu
être lue, et sur toute ligne d'avant la mise en ligne de cette heure), et `choix`.
`choix` est la liste des TEXTES des options choisies, lus par le serveur dans la question jugée ; il est vide (null) sur toute
ligne d'avant ce champ. La ligne ne garde pas les options proposées : pour les relire il faut la question, par son
empreinte (point 7) ; l'ordre où elles étaient montrées se recalcule (« L'ordre des options montré », plus bas). Une réponse qui ne nomme aucune option de la question est refusée, et le test entier avec elle, rien n'est
écrit. Une réponse renvoyée sous une clé déjà gardée est jugée par la ligne gardée. Refaire le test ajoute des lignes.
`piege` (migration `20261202120000_formation_piege`) : le code de l'idée fausse que vise l'option choisie, lu par le
serveur dans la question de cas jugée (la réserve, famille `banque-cas`, que seules les révisions posent), en minuscules et
tirets, 64 caractères au plus. Vide sur une réponse juste, sur une question sans piège, quand il nomme plusieurs options, et sur
toute ligne d'avant cette colonne. Aucun écran ne le montre (l'écran de l'administrateur avant un appel s'en sert pour reconnaître une même idée fausse choisie
deux fois, et n'affiche que l'option choisie) ; l'export de ses données le porte (version 7), car c'est une déduction sur
lui. Une question de cas est une situation neuve la première fois : sa ligne a donc `contexte_neuf` vrai, même quand son idée a
une minute de vidéo ; reposée (un point que le cours ne demande pas n'a que ses cas), sa ligne l'a faux. Le même cas peut aussi
avoir deux lignes du même instant, toutes deux vraies, si deux envois de deux onglets se croisent : les deux places du jour sont
alors prises, et les comptes par question différente n'en voient qu'une.
`deroule` (JSON, ou vide) : plus écrite ; la façon de répondre va dans
`learning_traces`, sous son accord (plus bas). Vide sur toute ligne neuve. Elle n'a jamais gardé la façon de répondre d'un
membre réel : la colonne n'existe que sur la branche de travail, jamais en ligne (vérifié : la migration qui
la crée, `20261118210000_formation_deroule`, est absente des deux branches principales).

### `formation_free_answers` : ce qu'il écrit, une ligne par question et par moment

Colonnes : `question_key`, `moment`, `question_text` (l'énoncé tel qu'il l'a vu, gardé avec sa réponse), `answer_text`,
`created_at`, `updated_at`, `presented_at` (l'heure où le serveur a servi la page de la question, voir « L'heure
d'affichage » plus bas ; vide pour `lien`, pour « pas encore tradé », quand elle n'a pas pu être lue, et sur toute ligne
d'avant la mise en ligne de cette heure), et `ai_response`, `ai_responded_at` (aucun écrivain : toujours vides au module 1).
Le même texte renvoyé est accepté sans nouvelle ligne ; un autre texte est refusé (« déjà répondu »). C'est le code seul qui
n'écrit qu'une fois : la base, elle, n'interdit pas de modifier cette table.
Moments écrits au module 1 : `pre` (le texte de l'option touchée avant une carte ; tout second envoi est refusé ; c'est aussi le moment de
l'avant-test d'un module, posé avant sa vidéo sur des questions de son test de fin nommées par la famille de contenu
`avant-test`, sous la clé `<module>.avant-test-<id de la question>` : le texte de l'option touchée et l'énoncé vu,
jamais juste ou faux, ni certitude, ni heure d'affichage (aucun jeton lu ; l'heure de la réponse, elle, est gardée, comme pour tout `pre`), aucune tentative dans
`learning_quiz_attempts`, rien pour les notions, les révisions, les maîtrises, le contrôle ni l'écran avant un appel ;
à la fin du module, il est montré à côté de sa réponse au même item dans sa dernière série du test, juste ou pas
calculé à l'affichage sur la banque servie, jamais gardé ; `avant-test.ts`, `avant-test-actions.ts`), `carte` (sa
réponse à une carte), `lien` (l'adresse de son graphique TradingView, réécrite par le lecteur d'adresses ; `question_text` est
la question de l'app), `avant` et `apres` (le miroir du module), `si-alors` (sa phrase, jamais montrée dans l'admin), `lettre`
(écrite au module 1 seulement, rendue datée au miroir du dernier module ouvert, comme `lien` et le `carte` de la carte 8 le sont à
ceux des modules 2, 4 et du dernier, avec ce qu'il a écrit seul devant un graphique à chacun de ces modules), `seance` (son retour, rangé sous la clé du module SUIVANT ; « pas encore tradé » range la phrase de l'app, pas la sienne ; « Continuer »
sans phrase n'écrit qu'une complétion). Le texte est gardé nettoyé, y compris quand il évoque une détresse. Tant qu'aucune IA ne
lit les réponses, l'app n'y cherche aucune tentative de manipulation et n'envoie aucun signalement à l'outil d'erreurs
(`UNE_IA_LIT_LES_TEXTES`, `src/lib/pedagogie/rapport-erreur.ts`).
`deroule` (JSON, ou vide) : plus écrite, comme celle des questions à choix (même raison, même
vérification) ; la façon d'écrire va dans `learning_traces`, sous son accord, jamais pour `pre`, `lien` ni « pas encore tradé ».

### Le déroulé d'une réponse

Il n'est gardé que s'il a accepté le suivi, dans
`learning_traces` (genre `reponse`, une ligne par réponse, voir plus bas), écrit une fois après la réponse, jamais modifié,
jamais dans la ligne de la réponse ; il sort dans l'export et s'efface quand il retire son accord. Sans accord, rien n'est
gardé, et la réponse, elle, est rangée comme avant, avec son heure d'affichage. Mesuré par le navigateur
(`src/lib/pedagogie/deroule-mesure.ts`) : c'est une donnée déclarée, jamais une preuve. Il ne contient que des nombres, des
booléens et des vides (null) : la mesure reçoit des longueurs, le type de saisie du navigateur, l'état de la page (visible ou
cachée) et, pour une question, l'option cochée ; elle lit sa propre horloge et ne garde que ses comptes, un drapeau (brouillon
repris), quelques instants et durées, et la dernière option cochée (pour compter un changement), jamais un texte, et ne rend
aucune option ; et le serveur jette tout déroulé qui n'a pas exactement sa forme (`src/lib/pedagogie/deroule.ts`, schémas
stricts). Jamais un mot effacé, jamais l'option abandonnée d'une question (sa ligne de la section 9) : sur une question à deux
options, où un seul changement désignerait l'option quittée, le serveur ne garde AUCUN déroulé (`derouleDuChoix` de
`actions.ts`, qui compte les options de la question au moment de l'envoi : une question vue à deux options et passée à trois
avant l'envoi garderait le sien ; choisi pour que le
« jamais » de sa ligne reste vrai ; son annonce « à chaque question » ne vaut alors plus pour ces questions, l'app y garde
moins qu'annoncé ; dans le contenu relu, aucune question n'a deux options ; avant d'en écrire une, la question de
l'hésitation sur ces questions revient à l'administrateur). Un déroulé absent ou mal formé
laisse la colonne vide : la réponse est rangée comme avant, une mesure ne refuse jamais une réponse. Une page cachée au moment
où un écran s'affiche compte son temps caché dès l'affichage, et une sortie : il est arrivé sur une page déjà cachée (un onglet
ouvert en arrière-plan), ou, à la question de la vidéo, la question suivante d'une réponse ratée s'est affichée pendant son
absence (la sortie faite pendant l'envoi compte alors sur cette question suivante).

- Réponse écrite (`formation_free_answers`) : `v` (1), `avantPremiereFrappeMs` et `ecritureMs` (vides sans saisie), `totalMs`
  (de l'affichage du champ à l'envoi), `cacheMs` et `sorties` (page cachée), `frappes`, `pauses` (écarts de 2 secondes et
  plus entre deux saisies) et `pauseMaxMs`, `effacements` et `caracteresEffaces` (en nombre, jamais les mots), `collages` et
  `caracteresColles`, `brouillonRepris` (le champ est parti d'un brouillon de l'onglet : les temps ne couvrent que cette
  visite), `essais` (envois tentés).
- Question à choix (`learning_quiz_attempts`) : `v`, `avantPremierChoixMs` et `dernierChoixMs` (depuis l'affichage de
  l'écran), `changements` (combien de fois il change, jamais quelle option), `totalMs`, `cacheMs`, `sorties`, `essais` ;
  pour la question du retour, l'affichage est l'ouverture de sa feuille, et la feuille refermée compte comme la page cachée ;
  sur la page « À revoir », c'est la touche qui montre la question ;
  aucun sur une question à deux options. Ce qui se déduit quand même : (1) la même ligne garde `choix` et `reussie`, donc un
  changement suivi d'une bonne réponse dit que l'option quittée était fausse, sans dire laquelle (trois options ou plus) ;
  (2) à la question de la vidéo, un envoi rangé par le serveur mais dit raté à l'écran (sa réponse perdue en route, ou une
  panne du serveur après l'écriture), puis renvoyé avec une autre option, laisse DEUX réponses envoyées (deux clés : une
  autre option fait un envoi neuf, `porte-video.tsx`, `valider`) ; la première est une réponse qu'il a envoyée, gardée comme
  toute réponse envoyée ; sur trois options ou plus, le déroulé de la seconde (`essais` 2 ou plus, `changements` 1 ou plus)
  dit qu'il en a changé ; sur deux options, la seconde n'en a aucun, et les deux réponses suffisent à le montrer. Chemin rare
  (une panne entre l'écriture et la réponse) ; le test du module, lui, garde les mêmes clés après une panne, et sa première
  réponse rangée décide.
  Limites dites : une sélection remplacée compte ses caractères retirés de façon approchée ; le temps d'une question du test
  court depuis l'affichage de l'écran entier (toutes les questions y sont) ; après un refus du test, la mesure continue sur la
  série neuve (ses temps courent depuis le premier affichage, ses essais s'additionnent).

### `learning_traces` : la lecture des cartes, les vidéos et la façon de répondre, seulement sous son accord

Quatre genres (`TRACE_KINDS`, `src/lib/pedagogie/traces.ts`) : `carte` et `video` (envoyés par le navigateur pendant qu'il lit
une carte ou regarde une vidéo), `ecran` (envoyé de même : le test d'un module ou une révision, ouverts puis quittés ou
envoyés), et `reponse` (écrit par le serveur seul, `src/lib/pedagogie/noter-deroule.ts` : le navigateur
ne peut pas en envoyer). Colonnes : `trace_key` (unique par membre : un renvoi n'écrit rien), `kind`, `unit_key` (la carte, la
vidéo ou la question), `visite` (pour `reponse` : la série, ou pour une réponse écrite la clé de la trace, dérivée de la réponse), `payload` (le contenu, déjà
vérifié ; pour `reponse`, le déroulé décrit ci-dessus), `content_hash` (l'empreinte de la question quand l'app l'a), `occurred_at`
(heure du serveur pour `reponse`), `recorded_at`, et `appareil` (`telephone` ou `ordinateur`, jamais
la marque ; la classe seule, lue par le serveur dans l'en-tête de la requête, `src/lib/pedagogie/appareil-requete.ts` ; une
pause ou un effacement ne veut pas dire la même chose sur les deux).
L'accord se lit à chaque écriture, sous le verrou du membre et dans la même transaction (`verrouillerSuivi`) : jamais choisi
vaut refusé. Le même verrou sert au retrait : retirer son accord efface TOUTES ses traces, dans la même transaction ; deux
onglets passent l'un après l'autre (une trace écrite d'abord est effacée, un refus d'abord fait que la trace n'écrit rien).
Au plus 500 lignes par jour et par unité (`LIGNES_PAR_JOUR`). Une panne de la base ne refuse jamais sa réponse : elle est
rapportée par son seul nom (`formation.deroule`). Export : toutes ses traces avec leur contenu. Suppression du compte : effacées
en cascade.
S'y ajoutent : `schema_version`, comme le journal ; `notions` (une liste JSON, lue par le
serveur, jamais reçue : toutes les notions de la carte servie pour `carte`, car une carte peut en enseigner plusieurs, et
la notion de la question pour `reponse` ; vide pour `video`, pour une réponse écrite et sur les lignes d'avant) ; pour
`video`, `content_hash` est l'empreinte de la vidéo (sha256 de `<identifiant Vimeo>:<durée en secondes du parcours>`,
posée par le serveur, jamais la durée que le navigateur annonce : une vidéo refaite a une autre empreinte), et
`unit_key` porte le numéro écrit à la main sur la vidéo (point 7).

### Les deux formes d'une trace (`schema_version`), et l'accord qui permet la seconde

- Forme 1 : ce que disent les mots d'accord `avant-de-commencer.1` et `tes-choix.1`. Une carte : `visibleMs`,
  `blocsAtteints`, `blocsTotal`, `remontees`. Une vidéo : ses plages, sa position, son temps, ses pauses et ses sauts en nombre, sa fin.
- Forme 2, gardée si le membre a accepté les mots `avant-de-commencer.2` : les mêmes champs, plus :
  - pour une carte, `cause` et `dernierGeste`, toujours ensemble. `cause` dit pourquoi la tranche s'est finie : `quittee` (la
    page est quittée), `cachee` (un autre onglet, un téléphone verrouillé), `inactif` (cinq minutes sans aucun geste) ou, pour un
    `ecran` seul, `envoyee`. Jamais « distrait » : l'app ne le sait pas. `dernierGeste` est l'heure de son dernier geste à
    l'horloge du navigateur (l'heure où la tranche s'est ouverte, s'il n'a rien touché) : `occurred_at` est l'heure de
    l'envoi, qui peut venir treize heures plus tard quand un ordinateur est refermé puis rouvert. Une tranche `inactif` se finit
    cinq minutes après `dernierGeste`, ou à la mise en veille si elle vient avant : la veille n'est jamais comptée, et le
    premier geste au réveil ouvre une autre tranche.
  - pour une vidéo, `pauseMaxMs`, sa plus longue pause, comptée depuis son début même si elle a commencé dans la tranche
    d'avant ; la tranche d'avant porte ce qu'elle durait déjà. Page cachée ou non, une pause est une pause.
  - le genre `ecran` : `unit_key` vaut `<module>.test-de-notion` ou `<module>.revision` ; la mesure est celle d'une carte, ses
    blocs sont les questions. Dès que ses réponses partent, toute fin se dit `envoyee`, page rechargée ou cachée comprise ; un
    envoi perdu lui rend ses causes. Un abandon ne se lit jamais dans la trace seule (`envoyee` veut dire « partie », pas
    « reçue ») : il se lit avec le journal des réponses. Un test ouvert est abandonné quand aucune ligne `learning_quiz_attempts` ni
    aucune complétion de son étape ne suit ; la trace dit alors quand et comment il est parti. La
    lecture des corrections n'est jamais mesurée : la mesure s'arrête quand le formulaire quitte l'écran.
- Un accord ancien ne couvre pas une mesure neuve. Chaque version des mots de l'accord dit la forme qu'elle annonce
  (`FORMES_ANNONCEES`, `src/lib/pedagogie/mots-du-suivi.ts`). À chaque écriture d'une forme 2, le serveur relit, sous le
  verrou, la version que le membre a acceptée en dernier (`formeAcceptee`) : si elle annonce la forme 1, la carte et la vidéo
  s'écrivent en forme 1, sans les champs neufs, et l'`ecran` ne s'écrit pas ; les deux écrans, eux, ne sont même pas écoutés
  (`ecranSuivi`). Une seule version annonce la forme 2 : `avant-de-commencer.2`, dont l'écran dit « où tu hésites, combien
  de fois tu effaces, quand tu t'arrêtes » (la `.1` disait « où tu hésites, ce que tu effaces ») ; la section 9 de la page
  de confidentialité nomme chaque champ neuf, et un test refuse l'un sans l'autre.
- Qui reste en forme 1 : un membre qui a accepté la `.1`, et un membre qui accepte dans « Tes choix » (`tes-choix.1`),
  même après avoir refusé sous la `.2`. Rien ne le fait passer en forme 2 : « Avant de commencer » ne se montre plus à qui
  a choisi.
- Un écran « Avant de commencer » ouvert avant une mise à jour des mots, puis touché après : chaque bouton envoie la version
  des mots affichés ; un accord d'une autre version n'écrit rien et remontre l'écran, un refus passe toujours.
- La forme 1 reste acceptée pour toujours : un onglet ouvert avant une mise à jour l'envoie encore. Une mesure qui échoue, dans
  le navigateur ou au serveur, ne refuse jamais une réponse. L'export porte les deux formes entières, avec leur numéro ;
  retirer son accord ou supprimer son compte efface tout, l'`ecran` compris.

### Qui lit quoi : l'écran de l'administrateur avant un appel

`/admin/formation/membres/<identifiant>`, réservé à l'administrateur actif, en lecture seule : aucune donnée neuve, aucune
écriture, sauf une ligne d'audit par affichage (le membre, rien d'autre : ni les points, ni leur nombre). Les points sont
calculés à la lecture (`src/lib/pedagogie/avant-appel.ts`, seuils dans `seuils.ts`, tous des hypothèses) et ne sont gardés
nulle part ; un point s'en va dès que ses réponses changent, ou dès que sa notion n'est plus dans le cours (aucune carte ne
l'enseigne, aucune question ne la demande). Aucune note, aucun classement, aucune comparaison. Dans un module, un point raté
à chaque fois vient en premier ; un point raté une seule fois vient à la fin, replié, et « Rien à reprendre » ne s'écrit que
s'il ne reste aucune erreur en cours. « Passé vite » ne se dit que d'une carte franchie ou d'une vidéo ouverte APRÈS son
accord : l'app lit pour cela la date de son dernier accord (`preference_modifiee` de `refusSuivi`), jamais montrée. Une réponse donnée à une question réécrite depuis (`content_hash`) reste
montrée, sans l'énoncé ni la minute d'aujourd'hui. L'heure d'un choix de « Tes choix » n'entre pas dans la dernière activité.

| Donnée                                                     | Ce que l'écran en fait                                                                                                                                                                                                                       | Son accord du suivi    |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `learning_events` : étapes, entrée, vidéo déclarée vue     | où il en est, l'arrêt en route (sept jours sans rien) ; une vidéo déclarée vue AVANT sa première trace n'est jamais dite sautée (la porte écrit la déclaration à chaque réponse), ni une carte ou une vidéo franchie avant sa première trace | non demandé            |
| `learning_events` : `erreur_expliquee`                     | « Pas compris », « Pas d'accord », deux fois « Oublié », deux fois « Trop vite » ; la raison à côté de la réponse                                                                                                                            | non demandé            |
| `learning_quiz_attempts`, sauf `presented_at` et `deroule` | sûr et faux, la même idée fausse deux fois, juste en devinant, le point qui retombe (`signalerAEliott`), le point raté et pas encore repris ; la preuve montre la question, son choix, sa certitude, la date et la minute                    | non demandé            |
| `formation_free_answers`                                   | la date de la dernière seulement : aucun texte n'est lu, donc aucun texte de détresse                                                                                                                                                        | non demandé            |
| `formation_preferences` : `suivi_refuse`                   | décide si les traces sont lues ; sinon l'écran dit seulement qu'il n'a pas accepté                                                                                                                                                           | c'est lui              |
| `learning_traces`, `carte` et `video`, avec `notions`      | vu mais pas compris, passé vite, revient au même endroit, remonte dans cette carte, toujours avec une erreur ou une réponse devinée sur le point                                                                                             | exigé : sinon pas lues |
| `learning_traces`, `reponse`                               | rien                                                                                                                                                                                                                                         | (pas lues)             |

Ces points sont une déduction sur le membre (règle 7) : son export les porte, dans `deduit` (`pointsAReprendre`, `arret`),
recalculés à l'export par le même code. La page de confidentialité (section 9, « Ce que l'app calcule ») les nomme.

### L'heure d'affichage (`presented_at`)

L'heure où le serveur a servi une question, pour mesurer le temps de chaque réponse. Rien
n'est écrit à l'affichage : le serveur signe un jeton (`src/lib/pedagogie/jeton-affichage.ts`, une clé dérivée du secret du
serveur), lié au membre, à la question et, pour une réponse écrite, à son moment (une heure « avant » ne date jamais une réponse
« après ») ; la réponse le rapporte, et l'action relit l'heure. Jamais l'horloge du navigateur. Un jeton absent, faux, d'un
autre membre ou d'une autre question, venu du futur ou de plus de 30 jours ne pose aucune heure, et ne refuse jamais la réponse.
Limites dites :

- Le test du module : une seule heure pour toute la série, celle de la page servie ; chaque question n'a pas la sienne.
- Les réponses écrites (`avant`, `apres`, `carte`, `si-alors`, `lettre`, `seance`) : l'heure où le serveur a servi la page qui
  porte le champ, pas celle où il est arrivé au champ en descendant. Chaque action relit la page (par exemple l'envoi de sa
  phrase « si... alors », qui laisse la lettre à l'écran) : le champ garde la première heure reçue, jamais celle de la
  relecture ; seul un vrai rechargement de la page lui en donne une neuve. Il en va de même pour le test. Chaque champ s'affiche avec sa page, jamais derrière un
  geste plus tard. La pré-question (`pre`) sait lire un jeton, mais aucun écran ne la pose encore.
- La question après la vidéo : signée quand la question s'affiche (après « J'ai déjà vu cette vidéo »), à la demande de la page ;
  c'est donc le navigateur qui choisit le moment de la demande : une page trafiquée peut raccourcir son propre temps, comme le
  déroulé, qui est lui aussi une donnée déclarée. Une révision, rangée derrière « Revoir » (sur l'accueil au retour, et sur la
  page « À revoir »), suit la même règle : son heure est demandée quand sa question se montre, jamais signée avec la page ; pas
  arrivée avant l'envoi de sa réponse, elle est vide.

### L'ordre des options montré

Les options d'une question ne sont plus montrées dans l'ordre de la banque, qui laissait deviner la place de la
bonne réponse. Ce qui part et ce qui est gardé ne changent pas : l'écran envoie toujours le rang de l'option dans la banque, et
`choix`, `piege`, `reussie` et `content_hash` désignent la même option qu'avant.

Cet ordre doit pouvoir se relire : pour mesurer une option (est-elle choisie parce qu'elle est en tête ?), il faut savoir où elle
était. Aucune colonne ne le garde, parce que les lignes suffisent à le recalculer, par `ordreMontre(options, { graine, essai })`
(`src/lib/pedagogie/melange-options.ts`, version `m1`), qui rend les rangs de la banque dans l'ordre montré :

- `options` : celles de la question, dans l'ordre de la banque, à la version que dit `content_hash` (point 7) ;
- `graine` : `graineMelange(user_id, item_id)`, les 16 premiers caractères de sha256 de `["melange",<user_id>,<item_id>]` ;
- `essai` : le nombre de lignes du même membre à la même question (`user_id`, `item_id`) dont `answered_at` est plus ancien que le
  `presented_at` de la ligne relue ; si `presented_at` est vide, plus ancien que son `answered_at`. Les trois écrivains confondus.
  Une ligne d'avant le mélange compte dans ce nombre, mais elle, était montrée dans l'ordre de la banque.

Cette comparaison demande deux heures accordées : `presented_at` est l'heure de l'app, `answered_at` celle de la base. En production
les deux tournent sur la même machine, et `ops/docker/docker-compose.prod.yml` ne règle aucun fuseau. Avant une première relecture,
compare quand même les deux heures de quelques réponses : la base de `docker-compose.dev.yml`, elle, est réglée sur Paris.

Ne bougent jamais, et restent dans l'ordre de la banque : oui ou non, vrai ou faux, et une question dont une option parle de la
liste elle-même (« Toutes », « Aucune des autres », « Les deux premières », « l'option B »). La règle est `melangeable`, dans le
même fichier. Un changement qui déplace un tirage prend une version neuve, écrite ici avec sa date : sans elle, les lignes d'avant
ne se relisent plus.

Limites dites :

- Sans `presented_at`, deux onglets ou un envoi perdu refait avec une autre option décalent la seconde ligne d'un rang. Avec lui, il
  ne reste qu'un cas, celui de la porte de la vidéo : son compte est lu avec la page, et l'heure prise quand la question s'affiche.
  Si la même question reçoit une réponse ailleurs entre les deux, la ligne se recalcule un rang trop loin.
- Le mélange commence à sa mise en ligne (date à écrire ici ce jour-là). Une page ouverte avant et répondue après était
  encore dans l'ordre de la banque.
- Si ce compte n'a pas pu être lu (rapporté sous `formation.melange`), l'ordre montré est celui d'un premier affichage.
- Le calcul demande le `user_id` de la base : il se fait dans la base, jamais depuis un export sans cet identifiant.
- L'ordre montré n'est pas une preuve : la page porte la banque dans son ordre, et un navigateur trafiqué peut l'afficher autrement.

### `formation_gains` : ce que ses réponses ont prouvé, une ligne par palier, niveau ou badge gagné

- Ce que la table révèle : ce que le membre sait faire, daté (un palier d'une des huit familles, un niveau, un badge). Jamais
  un score, jamais une comparaison entre membres.
- Ce qu'on en fait : le lui montrer (« Tes maîtrises », le gain du moment à la fin d'un module), puis la refonte. Aucun
  autre usage.
- Qui l'écrit : le serveur seul (`src/lib/pedagogie/maitrises-ecriture.ts`), après une tentative de test ou de révision,
  une erreur expliquée, un texte envoyé ou une carte faite, jamais pendant le rendu d'une page. La règle est pure
  (`src/lib/pedagogie/maitrises.ts`, `constaterGains`) et relit les lignes déjà gardées : aucune colonne neuve ailleurs.
  Une panne de cette écriture n'arrête jamais son geste ; l'action suivante range ce qui manquait.
- En ajout seul comme le journal (mêmes déclencheurs) : un gain ne se perd jamais, même si une notion repasse « à
  revoir ». La clé est unique par membre : un second calcul n'écrit rien. Effacée avec le compte (la cascade passe).
  Exportée avec le compte (version 9 du fichier).
- Les membres qui ont répondu avant la table : un script d'une fois (`scripts/formation-gains-rejouer.ts`), à sec par
  défaut, qui refuse toute option inconnue.

### `formation_echanges` : ce qu'Eliott répond à un texte du membre, et ce que le membre lui demande

- Éteinte par défaut : rien ne s'y écrit tant que le réglage `PEDAGOGIE_REPONSES_ELIOTT` n'est pas à `oui` et que l'écran
  « Avant de commencer » dit encore que personne ne répond (`src/lib/pedagogie/reponse-eliott-reglage.ts`).
- Une ligne par geste, rattachée à UNE réponse écrite : `demande` (le membre demande à Eliott de lui répondre, une fois par
  réponse), `reponse` (les mots d'Eliott ; une correction est une ligne de plus, les précédentes restent), `lue` (cette
  version a été montrée au membre).
- Qui l'écrit et qui la lit : `src/lib/pedagogie/reponse-eliott.ts` seul, et l'export du membre. Un membre n'atteint une
  ligne que par SA réponse. Eliott voit les demandes et ses mots ; il ne voit pas `lue`. Rien ne part par e-mail.
- En ajout seul (mêmes déclencheurs que le journal). Effacée avec le compte, ou avec la réponse que le membre fait effacer.

### `formation_refus` : les trades qu'il a laissés passer, notés en une touche

- Éteinte par défaut : rien ne s'y lit ni ne s'y écrit tant que le réglage `PEDAGOGIE_REFUS` n'est pas à `oui` et que la page de
  confidentialité ne porte pas la phrase qui l'annonce, mot pour mot (`src/lib/pedagogie/refus-reglage.ts`).
- Une ligne par jour (celui de Paris), paire et porte : ces quatre colonnes sont sa clé, une même porte sur une même paire le
  même jour ne compte qu'une fois. Ni l'heure, ni le prix, ni un texte ; pas d'identifiant, car les nôtres portent l'heure.
- Qui l'écrit et qui la lit : `src/lib/pedagogie/refus.ts` seul, et l'export du membre. Il faut avoir fini la carte « Dire
  non ». Aucun autre membre n'y accède, et aucun écran de l'administrateur ne la montre.
- Ce qu'on en fait : lui montrer combien de fois il a dit non ces sept derniers jours. Jamais un score.
- Pas en ajout seul : « Annuler » retire la ligne (point 4). Effacée avec le compte (la cascade).

### Tables qui existent et que rien n'écrit au module 1

`formation_preferences` (le refus de l'adaptation : l'action existe, aucun écran ne l'appelle ; elle sort « rien » dans l'export),
`learning_unit_states` (sortie du schéma depuis), `formation_deliveries`, `training_ex_antes`. Désormais,
`formation_preferences` est écrite : « Tes choix » et « Avant de commencer » (son refus des révisions, son choix du suivi).

### Le compte rendu de replay (modules 4 et 5)

Un seul par module, en deux temps, écrit par la page `/formation/compte-rendu/<module>` (`lib/pedagogie/compte-rendu-serveur.ts`).
Aucune table neuve, aucune migration : trois lignes dans des tables déjà au contrat, déjà exportées et déjà effacées avec le compte.

- **L'avant** : une ligne `training_ex_antes`, `ex_ante_key` = `<module>.compte-rendu`, `instrument_version` = `compte-rendu-replay-v1`,
  `exercise_ref` vide, `rubrics` = les six rubriques avant de `RUBRIQUES_COMPTE_RENDU` (textes nettoyés, 600 signes au plus
  chacune). Scellée par le serveur (`sealed_at`), en ajout seul : jamais modifiée ; un second envoi du même texte ne
  réécrit rien, un autre texte est refusé.
- **L'après** : une ligne `formation_free_answers`, `question_key` = `<module>.compte-rendu`, `moment` = `apres` (ce qu'il en
  retient, 4000 signes au plus), écrite dans la même transaction que la fin de l'étape (`learning_events`, `unite_completee`,
  `unit_key` = `<module>.compte-rendu`, clé d'évènement dérivée du membre et de l'étape : un double envoi n'écrit rien deux fois).
  Refusée tant qu'aucun avant n'est scellé pour ce module.
- **L'issue, facultative** : une ligne `formation_free_answers`, même clé, `moment` = `resultatR` (le seul nom que
  `CHAMP_ISSUE` donne à ce qu'aucune correction ne lit), valeur parmi `cible`, `invalidation`, `ni-l-un-ni-l-autre`. Jamais un
  nombre : le R n'est enseigné qu'au module 5. Jamais une note, jamais une entrée de la progression ni des paliers.
- **Qui lit** : l'administrateur voit l'après et l'issue dans « Réponses » (toute réponse sauf `pre` et `si-alors`) ; l'avant n'y est pas
  encore. L'accompagnement ne reçoit que l'avant (`FaitsMembre.comptesRendus[].exAnte`) : l'après et l'issue, reconnus par
  `estCompteRendu(question_key)`, ne doivent jamais entrer dans `reponsesLibres` (à tenir par le chargeur de la phase 12).
- Le réglage du suivi n'est jamais lu : le dépôt se fait quel qu'il soit, comme la question libre.

### Ce que l'interrupteur d'ouverture ajoute

- `formation_reglage` : une seule ligne, d'identifiant `ouverture`, qui porte l'état de la formation (`fermee`, `test`,
  `tous`), sa date d'ouverture et deux listes, `comptes_test` et `comptes_test_vus` ; aucune donnée de membre, sauf les
  identifiants des comptes de test, retirés des deux listes à la purge définitive du compte par un déclencheur de la base.
- L'accord d'un testeur : un événement daté du journal des gestes (`learning_events`), gardé, exporté et effacé avec le
  compte comme toute ligne du journal.

### Ce que le compteur d'erreurs ajoute

- `formation_erreurs_appareil` : une ligne par jour (heure de Paris) et par classe d'appareil (`iphone`, `android`,
  `ordinateur`), avec un compte. Une erreur du navigateur sur une page de la formation y ajoute 1, au plus une fois par
  chargement de page ; l'erreur d'un script que la page ne peut pas lire (une autre origine, une extension du navigateur)
  n'est pas comptée. Les chiffres la donnent jour par jour, jamais en une somme. Aucune donnée de membre : ni identifiant, ni texte de l'erreur, ni page, ni version du navigateur ; la
  classe est déduite par le serveur de l'en-tête que tout navigateur envoie, et rien d'autre de cet en-tête n'est gardé. Un
  compte n'y laisse rien : l'export et la suppression d'un compte n'ont rien à y lire ni à y effacer.

## 3. Un geste d'exercice (`exercice_joue`) : le sens de chaque champ

Une ligne par geste, jamais un état, jamais une note. Le serveur ne garde un geste que si « Commencer » a été touché, si le
module est ouvert, si les cartes d'avant sont faites, et si la carte telle que le membre la lit porte cet exercice.
Chaque charge porte `exercice` (le nom de l'exercice) et `version: 1` : une forme future vivra à côté, sans réécrire celle-ci.

- `{ exercice: "simulateur-risque", reglage, dimensionnement, risque, graine, prediction, version }`. `reglage` (`serie` ou
  `double`) est celui de la carte. `risque` est son pourcentage par trade. `prediction` est sa réponse à « au pire, combien de
  pertes de suite », donnée avant de voir, ou vide. `dimensionnement` vaut `fixe` ou `double-apres-perte`. `graine` avec
  `risque` et `dimensionnement` sert à redessiner les trades qu'il a vus, tant que le moteur `src/lib/pedagogie/simulateur.ts`
  et son système imaginaire ne changent pas (à prouver par un test avant de s'y fier). Une ligne à chaque lancer qui diffère du
  dernier envoyé par cette page.
- `{ exercice: "vingt-avenirs", prediction: "objectif" | "stop", version }`. Ce qu'il a prédit avant les bougies ; une ligne
  par passage sur la page.
- `{ exercice: "quatre-cases", gagnant, perdant, version }`. Où sont ses deux trades après ce geste : le mot de la colonne (une
  décision de la carte servie, jamais un texte du navigateur), ou vide pour un trade pas encore rangé ou repris.
- `{ exercice: "dire-non", situation, choix: "passe" | "prends", version }`. Une ligne par choix : le rang de la situation
  dans le bloc de la carte servie (de 1) et ce qu'il a choisi, jamais si c'était juste. Le juste se relit dans la carte, par son
  empreinte (`content_hash`) ; rejouer une situation ajoute une ligne.
- `{ exercice: "scene", moment, valeurs, version }`. Un moment d'une carte en scène, au moment où il passe au suivant : ses
  réponses par leur nom, en rangs et en nombres seulement (le rang d'un choix, un nombre qu'il a réglé, ce qu'il a rangé). Chaque
  nom et chaque réponse sont ceux que la carte servie déclare (`gestesDeScene`, `src/lib/pedagogie/fiches.ts`) ; un seul qui ne
  l'est pas, et rien de l'envoi n'est gardé. Lu par la même carte rouverte (`repriseDeLaCarte`,
  `src/lib/pedagogie/fiches-serveur.ts`), tant que son empreinte n'a pas changé : un rang ne veut rien dire dans une autre version.
  Dans un onglet qui ne sait rien d'elle, une carte pas finie s'ouvre, par ces seules lignes, au premier moment qui attend encore
  quelque chose de lui (`ouvrirAilleurs`, `src/lib/pedagogie/scene.ts`) : sa place n'est gardée nulle part ailleurs que dans l'onglet.
- `{ exercice: "fiche", fiche, sujet, moment, valeurs, version }`. Une fiche, ou un morceau de fiche (point 3 bis), par les clés
  de ses réponses, jamais par leurs rangs ni leurs mots. `moment` est celui de la carte qui l'a demandée, vide ailleurs.

## 3 bis. Les fiches : ce qu'il dit de son trading, et qui revient

Huit fiches, en données (`FICHES`, `src/lib/pedagogie/fiches.ts`), un seul code : un trade, sa règle, son ordre de cartes, sa photo
de départ, sa société, ses écarts, plus sa lecture seul devant un marché et sa question du matin.

- Où elles sont rangées : dans le journal, comme tout geste d'exercice. Une table à part aurait donné un index par fiche, au prix
  d'une migration, de six colonnes de plus à décrire, à exporter et à restaurer, pour quelques dizaines de lignes par membre ; le
  journal a déjà l'ajout seul, la clé unique, l'export et la cascade.
- Clé (`unit_key`) : la carte ; ou `fiche.ouverture.<module>`, `fiche.fin.<module>`, `fiche.compte-rendu.<module>`,
  `fiche.visite`. Hors d'une carte, le serveur n'écrit que ce qui revient à ce membre, à cet endroit, à cet instant.
- Une réponse changée ajoute une ligne : la dernière vaut, jusqu'à ce que la fiche suivante soit commencée ; ensuite l'ancienne
  ne bouge plus dans la comparaison.
- Son ancienne réponse ne part à l'écran qu'après la nouvelle (`fichesIci`, `src/lib/pedagogie/fiches-retour.ts`).
- Un champ que rien ne redemande ni ne rappelle n'entre pas dans une fiche : un test le refuse.
- Ce que la page de confidentialité couvre, et comment : un geste dans une carte est un de « tes essais dans les exercices » et
  une de « tes réponses aux cartes » ; sa règle à l'ouverture d'un module est « ton retour de séance ». Ce qu'elle exclut n'est
  jamais gardé : l'endroit touché sur un dessin (« ni l'endroit où tu cliques ou touches l'écran ») et le choix abandonné.
- Compter une réponse dans le temps (`comptesDuMembre`) est éteint : il faut le réglage `PEDAGOGIE_FICHES_COMPTE` à `oui` et, mot
  pour mot, sa phrase dans « Ce que l'app calcule ». Avant de l'allumer, l'export doit porter ces comptes dans `deduit` (règle 7).
- Aucun écran ne les montre encore, ni au membre ni à l'administrateur.

### 3 ter. Un acte d'une épreuve (`epreuve.<module>`)

L'épreuve de fin d'un module est la suite de ses actes, un par ligne, et rien d'autre : le serveur la rejoue pour savoir où il en
est. Écrites par le serveur seul (`src/lib/pedagogie/epreuve/`), jamais par la porte des gestes.

- `passage` et `rang` : le numéro du passage et la place de l'acte dedans. La clé de la ligne en est tirée : un acte rejoué, envoyé
  de deux onglets ou d'une page laissée en arrière trouve sa place prise et n'écrit rien.
- `matins`, `instant` : les marchés tirés pour lui, sous des noms qui n'en disent rien (`matin-03`), car son export est ouvert
  pendant l'épreuve.
- `acte` : `questions` (la série scellée) ; `lecture` (`lit`, `certitude`) ; `cherche` (`quoi`) ; `plan` (`sens`, `ligne`, `stop`,
  `risque`, `heure`) ; `geste` (huit noms) ; `dit` (`suivi` ou `ecart`) ; `instant` (`rang` de bougie) ; `case` (quatre noms).
- Aucun verdict n'est gardé : il se recalcule des actes. Ce qu'un verdict change se garde ailleurs : le badge (`formation_gains`), et
  l'état d'un objectif, calculé à la lecture.
- Un matin sans rien à décider (aucun trade, sa ligne jamais approchée) n'est ni un écart ni une réussite ; deux de suite, le geste
  « matin » n'est pas montré.
- L'étape de l'épreuve (`unite_completee`, `<module>.test-de-notion`) est écrite avec le dernier acte, réussie ou non, sous une clé
  tirée du module : ses questions envoyées n'ouvrent pas l'étape suivante.
- Tant que le dernier acte n'est pas écrit, la série de ses réponses n'est lue ni par le contrôle, ni par les maîtrises, ni par les
  corrections, ni par les révisions. **Une seule porte reste ouverte, exprès : la copie de ses données** (`reussie` et `piege`, comme
  toujours), car son droit d'accès ne se suspend pas ; ses réponses sont scellées, la lire ne lui donne aucune seconde chance.
- Entre deux passages, une révision ne pose aucune des questions déjà tirées pour le suivant.
- Les réponses d'un passage après le premier portent une série `epreuve.<passage>.<clé>` : ses questions sont celles que le serveur a
  tirées, et le contrôle ne juge que celles-là.

## 4. Ce qui n'est pas gardé

Exprès : un texte tapé puis non envoyé, et tout mot effacé (le déroulé n'en garde que le nombre) ; sans son accord du suivi, la lecture d'une carte et la position dans une vidéo (avec son accord, elles sont dans
`learning_traces`) ; les corrections lues ; le niveau
de détresse ; les bougies rejouées aux vingt avenirs ; les options proposées à une question (seules les choisies le sont) ;
un refus noté puis annulé, et l'heure d'un refus (`formation_refus` ne garde que le jour) ;
l'endroit qu'il touche sur le dessin d'une carte en scène, le prix où il pose une ligne, et une réponse qu'il change avant qu'elle
soit partie.
Par une borne, et c'est dit ici : un geste au-delà de 500 sur une même carte en 24 heures glissantes (signalé à l'équipe une
fois par membre, par carte et par jour, sans nommer le membre) ; un geste dont l'envoi échoue deux fois (il est retenté une fois,
deux secondes après, seulement si la requête n'est pas arrivée ou si le serveur a échoué, et seulement tant que la page est
ouverte ; un moment d'une carte en scène, lui, attend dans le navigateur, trente jours au plus, point 5) ; un second texte différent sur une question déjà répondue ; un second choix sur une pré-question.

## 5. Ce qui ne vit que dans le navigateur (perdu en fermant l'onglet)

`sessionStorage` : `fx-carte-brouillon:<question>` (et `:lien`), à chaque frappe, retiré à l'envoi ; à côté, `:attente`, l'adresse
de la carte dont la phrase facultative n'est pas partie (jamais un mot d'elle), pour l'y ramener : retiré avec le brouillon ;
`fx-carte-rangement:<numéro de carte>.<exercice>`, le rangement des quatre cases pour l'affichage (le journal le garde aussi) ;
`fx-reprise-page`, `fx-reprise-page:perdus`, `fx-reprise-morceau` (reprise technique : des adresses et des noms de fichiers,
aucun texte du membre).
`localStorage`, un seul usage (`src/components/pedagogie/scene/garder.ts`) : `fx-geste:<nom opaque>:<module>.<carte>.<moment>`, les
gestes d'une carte en scène pas encore reçus par le serveur, une place par moment, retirés dès qu'il a répondu, trente jours au plus.
Jamais un texte. Le nom opaque est celui des brouillons : la page d'un autre membre n'envoie pas ces gestes, et le serveur refuse
un envoi dont le nom n'est pas celui de la session.

## 6. Export, suppression, sauvegarde

- Export du membre : les dix tables (avec `formation_gains`, `formation_echanges` et `formation_refus`), toutes leurs colonnes sauf `user_id` et `auteur_id` (`CHAMPS_PEDAGOGIE`, `src/lib/account/export.ts` ; un
  test refuse une colonne qui n'est ni exportée ni exclue avec sa raison). Version du fichier : `schemaVersion` 11. Le
  téléchargement direct est un fichier `fxmily-data-…json` ; dans l'archive complète, il s'appelle `data.json`. Ce que l'app
  déduit de lui est dans un seau à part, `deduit`. Le journal y est trié par `recorded_at`. Les états des notions n'y portent
  plus `signaleeAEliott` : rien ne lisait ce signal, et il se recalcule des tentatives gardées ;
  l'écran de l'administrateur avant un appel le recalcule à la lecture (« Qui lit quoi », point 2).
- Suppression du compte : 24 heures pendant lesquelles il peut annuler ; puis l'identité est effacée par la tâche de chaque
  jour ; puis, 30 jours après cet effacement, les lignes partent par la cascade (`src/lib/account/deletion.ts`).
- Sauvegarde : une copie chiffrée de toute la base chaque jour, gardée 8 à 9 jours sur le serveur (le script efface au-delà de
  7 jours pleins, `-mtime +7`, une fois par jour) ; une copie hors du serveur,
  gardée 30 jours, seulement quand le stockage distant est branché (`ops/cron/fxmily-backup`) : à vérifier en production avant
  l'ouverture.

## 7. Ce qu'il faut garder AVEC ces données pour pouvoir les relire

1. Le contenu derrière chaque empreinte. `content_hash` (journal et tentatives) désigne une carte ou une question de
   `formation_contenus`, qui ne garde qu'UNE ligne par contenu : une carte modifiée remplace son corps, et une ancienne
   empreinte peut ne plus avoir son texte dans la base. Il faut donc garder le dépôt du cours, où chaque version chargée reste
   un commit. `kb_version` ne dit que la ligne d'aujourd'hui, et par le commit d'une copie sans parent, celle que le vrai
   navigateur a jouée : il n'est pas dans le dépôt du cours. Lequel servait quand se lit dans le journal des chargements : une
   ligne par chargement joué (l'heure, le commit entier du dépôt du cours, la portée, l'empreinte du fichier, la base, puis
   `kb_version`, qui relie la ligne à la base), ajoutée par `ops/scripts/charger-cours.sh` dans `FXMILY_CHARGEMENTS`
   (`/opt/fxmily/chargements-cours.tsv`), jamais réécrite ; s'il ne peut pas l'écrire, il ne charge rien. Le premier chargement
   a précédé ce journal : sa ligne se pose à la main, et en production un journal absent ou vide
   refuse tout chargement. Une répétition sur une autre base écrit à côté (`chargements-cours.essai.tsv`). Ce journal se garde
   avec les sauvegardes. Il n'y a pas de table d'historique.
2. Le dictionnaire des clés, qui dépend des fichiers du cours et de `src/lib/pedagogie/parcours.ts` : `<module>`, `<etape>`
   (`video`, `carte`, `auto-evaluation`, `question-libre`, `test-de-notion`), `<cle>` d'une vidéo (le numéro écrit à la main sur elle, jamais réutilisé, point 4 ci-dessous), `<carte>`,
   `objectif_id`, `notion_id`, `item_id`, `question_key` par moment, et les mots des colonnes des quatre cases.
3. La règle « une forme future vit à côté de l'ancienne » vaut pour toutes les charges, pas seulement pour les exercices.
   Chaque ligne du journal et des traces dit sa forme (`schema_version` : 1 pour le journal, 1 ou 2 pour les traces).
4. La clé d'une vidéo. Autrefois, le `<n>` de `<module>.video.<n>` était le RANG de la vidéo
   dans son module : une vidéo refaite à la même place (la vidéo de réglages du module 2, à refaire sans les moyennes
   mobiles) aurait gardé les traces de l'ancienne. Depuis, `<n>` est un numéro écrit à la main sur chaque vidéo (`cle`,
   `src/lib/pedagogie/parcours.ts`), unique dans son module et jamais réutilisé : une vidéo refaite prend le numéro
   suivant, l'ancienne garde le sien (archivée, jamais retirée). Chaque trace de vidéo porte aussi l'empreinte de sa vidéo.
   Les numéros donnés ce jour sont les rangs qu'ils remplacent : toute ligne d'avant (bases d'essai seulement, aucune
   donnée de la formation n'existe en production) se relit telle quelle, par cette table.

   | Module                         | Rang d'avant | Clé d'aujourd'hui                             | Vidéo (Vimeo)                                  |
   | ------------------------------ | ------------ | --------------------------------------------- | ---------------------------------------------- |
   | `independance-education`       | 1            | `independance-education.video.1`              | 1224381885                                     |
   | `parametres-tradingview`       | 1            | `parametres-tradingview.video.1`              | 1224254123                                     |
   | `prop-firms`                   | 1            | `prop-firms.video.1` (archivée)               | 1136399814                                     |
   | `comprehension-de-marche`      | 1, 2, 3      | `comprehension-de-marche.video.1` à `.3`      | 1224034094, 1217738742, 1224410356             |
   | `analyse-technique-et-gestion` | 1, 2, 3, 4   | `analyse-technique-et-gestion.video.1` à `.4` | 1215237065, 1215237066, 1224412609, 1215581743 |

   Toute page et toute action lisent une clé par ce numéro, jamais par le rang : la déclaration « J'ai déjà vu cette
   vidéo » trouve sa vidéo par le numéro (`videoDeCle`), et l'affiche comme la page d'une vidéo prennent le numéro porté
   par la vidéo elle-même (`VideoVue.cle`, `VideoDuModule.cle`), sans la rechercher ni prendre un numéro de repli.

5. Les mots de l'accord du suivi. Chaque choix du suivi garde la version des mots de l'écran où
   il a été fait (`mots`, `src/lib/pedagogie/mots-du-suivi.ts`). Une version couvre TOUS les mots que son écran montre au
   moment du choix, dans l'ordre de l'écran : pour « Avant de commencer », le surtitre, le titre, la phrase de qui lit
   (`qui-lit.phrase`), le titre et le texte du suivi, les deux boutons, la carte des révisions (dans ses deux états),
   « changer d'avis » et le texte du lien ; pour « Tes choix », son bloc (le titre, la ligne des révisions, la ligne du
   suivi dans ses trois états), pas le reste de la page Formation. Les empreintes des mots de chaque version sont
   épinglées dans son test, et un test de chaque écran lit les mots rendus contre sa liste. Les premières listes
   oubliaient des mots de l'écran, dont `qui-lit.phrase` ; complétées avant toute ouverture, elles gardent leur
   numéro `.1` : aucune donnée de la formation n'existe en production, donc aucun accord n'a été écrit sous l'ancienne
   liste (bases d'essai seulement). Dès l'ouverture, un mot changé prend la version suivante, jamais la même.
   - Le lien « Ce que l'app garde » ouvre la page de confidentialité (`/legal/privacy#formation`) : la version couvre le
     texte du lien, pas la page qu'il ouvre, qui a son propre texte. Pour savoir ce que cette page disait le jour d'un
     accord, il faut garder son historique à côté (le dépôt, à chaque version publiée).
   - `avant-de-commencer.1` : un choix d'avant peut la porter, sa ligne et son empreinte restent. La `.2` n'en diffère que
     par ce que le suivi annonce (point des deux formes, plus haut).
   - Limite connue : l'écran se déduit de `premierChoix`, un champ que la page envoie à l'action du serveur. Un appel
     trafiqué par le membre lui-même, sur son propre compte, peut écrire la version de l'autre écran, jamais une version
     inconnue. Laissée ainsi (risque faible, sur ses seules données) ; la correction serait une action du serveur par
     écran, l'écran écrit en dur, ce qui change l'écrivain que nomme le témoin du journal.

## 8. Ce qui reste à prouver ou à écrire

- La procédure pour CORRIGER une réponse à la demande d'un membre (le journal et les tentatives refusent toute
  modification directe). L'effacer est écrit au point 9 ; son script reste à jouer sur le serveur : ses tests, puis un
  essai sur faux membres avec une restauration de répétition et le rejeu du journal.
- Un test qui prouve que `graine`, `risque` et `dimensionnement` redessinent les mêmes trades.
- La vitesse de lecture des vidéos (A6.6) : rien n'est écrit tant qu'une sonde sur le vrai lecteur (ordinateur, iPhone,
  Android) n'a pas montré la forme de son message.
- Les bases légales du point 10 sont proposées : à confirmer contre la page de confidentialité.
- La règle des heures (point 11) sur le serveur réel : `SHOW timezone` doit rendre `UTC` ou `Etc/UTC` avant l'ouverture, et
  une ligne fraîche du journal, relue en SQL, doit porter l'heure UTC. Le test lit le schéma, les contrats d'envoi et le
  réglage de production ; il n'ouvre aucune base.
- Les textes de xAPI 2.0 (heures, acteur, contexte) et les adresses des verbes et du profil vidéo, à relire avant d'écrire
  le convertisseur.
- Les RFC 4151 (la forme `tag:` et le sens de sa date) et 8141 (le dépôt d'un espace `urn:`), sur lesquelles repose le choix
  de l'adresse de base du point 11 : à relire avant l'ouverture, car après elle ne change plus.
- Aucun `item_id` repris pour une autre question (point 11) : à chaque chargement après l'ouverture, comparer les
  identifiants des banques à ceux de toutes les versions chargées depuis l'ouverture (point 7, ligne 1). Rien ne le refuse
  aujourd'hui : ce contrôle est à écrire avant l'ouverture.
- Que rien de la règle 5 ne part vers une IA : aucun chemin d'IA n'existe au module 1, la règle est à tenir quand il existera.
- L'essai de restauration de l'app compte les tables, pas les lignes de la formation ; la preuve ligne à ligne existe sur le
  banc, pas encore dans l'essai de l'app.

## 9. Effacer UNE réponse à la demande d'un membre

Ce qui s'efface : une ligne de `formation_free_answers` (une réponse, à une question, à un moment). Le journal et les
tentatives ne portent aucun texte tapé et refusent toute suppression directe : ils restent. Le script :
`scripts/formation-effacer-reponse.ts` (ses décisions : `src/lib/pedagogie/effacer-reponse-core.ts`). Délai : un mois.

1. Le membre écrit à l'adresse de contact. L'administrateur reçoit l'e-mail et le transmet à l'opérateur (celui qui tient la
   mise en ligne), avec la date de la demande.
2. L'opérateur écrit l'adresse du membre dans un fichier, et, si le membre cite un passage plutôt qu'une question, ce passage
   dans un second fichier. Jamais sur la ligne de commande : l'historique du terminal et la liste des processus la
   garderaient. Ces fichiers sont lisibles de l'opérateur seul et ne sont jamais commités. Le script les retire lui-même
   quand l'effacement réussit (étape 4) : sans cela, le passage effacé resterait en clair sur le serveur. Après un refus
   ou un essai à blanc, ils restent, pour corriger et relancer ; l'opérateur ne les efface jamais à la main.

   Le journal des effacements vit hors du serveur, sur le PC de l'opérateur
   (`<données de l'opérateur>\registres\fxmily\effacements.log`), pour survivre à la perte du serveur et ne jamais être
   restauré avec la base : une ligne par effacement (date, empreinte sha256 de l'identifiant de la réponse, clé, moment,
   date de la demande, longueur), aucun texte. Avant chaque exécution, l'opérateur en pose une copie de travail sur le
   serveur (vide la première fois) et la nomme dans `--journal`, qui ne peut pas être l'un des deux fichiers d'entrée
   (refus `journal_is_input_file`). Juste après, il la rapporte sur le PC, vérifie que les lignes d'avant n'ont pas
   changé et qu'une seule s'est ajoutée après `EFFACEE=1` (aucune après un refus ou un essai à blanc), puis retire la
   copie du serveur.

3. L'opérateur joue le script À BLANC (sans `--confirmer`) :

   ```
   NODE_ENV=production node node_modules/tsx/dist/cli.mjs --tsconfig scripts/tsconfig.envoi.json \
     scripts/formation-effacer-reponse.ts --membre-fichier <f> --demande-le <AAAA-MM-JJ> --journal <f> \
     [--cle <clé>] [--moment <moment>] [--extrait-fichier <f>]
   ```

   Il montre le nombre de réponses trouvées, la clé, le moment, la date de la réponse, sa longueur, la date de la demande
   et les jours écoulés ; jamais le texte, l'adresse ni un identifiant. Le passage se compare sans tenir compte des
   majuscules, des guillemets ni des espaces, et compte au moins 12 caractères. Aucune réponse, ou plus d'une : refus ;
   s'il y en a plusieurs, il nomme leurs clés et moments, et l'opérateur ajoute `--cle` ou `--moment`, ou fait préciser le
   membre par l'administrateur. Une réponse de carte a une ligne sœur au moment `lien` (le lien de son graphique), et parfois une
   au moment `pre` : chacune est une réponse à part ; l'opérateur fait demander au membre, par l'administrateur, si elles partent
   aussi, et chacune s'efface par sa propre exécution (`--cle` et `--moment`).

4. L'opérateur montre à l'administrateur cette sortie exacte, avec la demande. Sur son oui à cette demande précise, et sa clé
   du serveur, il rejoue la même commande avec `--confirmer`. En une transaction : la ligne part (par membre, clé et
   moment, exactement une, sinon tout est annulé), une ligne `AuditLog` `formation.reponse.effacee` est écrite (clé,
   moment, date de la demande, longueur, aucun texte), une ligne est ajoutée à la copie de travail du journal (étape 2),
   puis les deux fichiers d'entrée sont retirés. Si l'une des quatre échoue, rien n'est effacé en base (code 2) ; les
   fichiers encore là servent à relancer, et la clé et le moment donnés à blanc suffisent si le passage est déjà parti.
   La sortie finit par `EFFACEE=1`. Après un code 2, la copie de travail du journal peut porter une ligne complète
   pour une réponse NON effacée (le retrait des fichiers a échoué après l'écriture de la ligne) : elle ne se rapporte
   jamais telle quelle ; l'opérateur relance jusqu'à `EFFACEE=1` (une relance ajoute sa propre ligne, et un rejeu
   d'une réponse déjà effacée ne fait rien), sinon il retire de la copie toute ligne écrite par une exécution sortie
   en code 2, vérifie par un rejeu à blanc, puis rapporte. Une ligne de journal coupée (disque plein pendant l'écriture) vient d'une
   transaction annulée et ne nomme aucun effacement, mais elle rend le journal illisible au rejeu
   (`journal_line_invalid`, avec son numéro) : l'opérateur retire cette seule ligne de la copie de travail, vérifie par un
   rejeu à blanc que le journal se relit, puis le rapporte.
5. L'administrateur répond au membre : la réponse est effacée de l'app ; les copies chiffrées de la base la gardent jusqu'à 30 jours,
   puis elle disparaît avec elles (ce que dit la page de la formation).

Après toute restauration qui remplace la base de l'app (pas à pas : `docs/runbook-backup-restore.md`, étape 5 du
restore manuel), avant de la rouvrir aux membres : une copie d'avant l'effacement ramène la réponse et perd la ligne
d'audit. L'opérateur pose sur le serveur une copie du journal du PC, joue `--rejouer-journal --journal <copie>` à blanc
(lignes, réponses revenues, déjà absentes), puis avec
`--confirmer` : chaque réponse revenue est effacée de nouveau, par son identifiant (une réponse écrite plus tard à la même
question reste), avec une ligne d'audit marquée `rejeu`. Le rejeu se rejoue sans dommage ; un journal absent ou une ligne
illisible est refusé avant tout effacement.

Écart voulu, à connaître : aucune sauvegarde du texte effacé n'est faite avant l'effacement (elle l'annulerait). C'est la
seule exception écrite à la règle de ne jamais effacer pour de bon : ce que la loi oblige à effacer, sur le oui de l'administrateur, par un
programme vérifié. Les deux fichiers d'entrée (adresse, passage) partent sous la même exception : par le même programme,
dans la même exécution, sur le même oui. Corriger une réponse n'est pas couvert (point 8).

## 10. Le dictionnaire des colonnes

Chaque colonne de chaque table de la formation, avec ce qu'elle mesure, le signe de réussite qu'elle sert, sa durée de
garde, sa base légale, son nom dans xAPI ou Caliper, ce qu'elle révèle et ce qu'on en fait. Un test (`src/lib/pedagogie/contrat-donnees.test.ts`) lit les
tables dans `prisma/schema.prisma` (toute table `learning_` ou `formation_`, et `training_ex_antes`) et rougit quand une
colonne n'a pas sa ligne ici, quand une ligne nomme une colonne qui n'existe plus, ou quand une case est vide ou vague.

- Signe, ses quatre signes de réussite : `processus` (il suit son processus), `comprend` (il comprend), `autonomie` (il a
  moins besoin de lui), `résultats` (il montre ses résultats sans être jugé) ; `preuve` : aucun signe, c'est la preuve
  d'un accord ou d'un choix ; `aucun` : une colonne technique (identifiant, horloge, mécanique). La correspondance est
  proposée, à confirmer.
- Garde : `compte` (tant que son compte existe, effacée avec lui) ; `accord` (tant que son compte existe et qu'il garde
  son accord du suivi, effacée aussi quand il le retire) ; `sans membre` (rien d'un membre). Voir la règle 2 : aucune
  purge à date.
- Base légale, proposée et à confirmer contre la page de confidentialité (non relue ligne à ligne) :
  `contrat` (l'exécution du contrat de la formation, RGPD art. 6.1.b) ; `accord` (son consentement, RGPD art. 6.1.a, et
  article 82 de la loi Informatique et Libertés pour une mesure lue dans son navigateur) ; `obligation` (pouvoir prouver
  l'accord, RGPD art. 7.1 et 6.1.c) ; `aucune` (rien d'un membre). Le genre et le contenu du journal portent les deux
  premières : la plupart des faits servent le contrat, le choix du suivi (`preference_modifiee`, champ `refusSuivi`, et
  sa version des mots `mots`) est la preuve de l'accord.
- xAPI ou Caliper : où la colonne irait si les lignes étaient converties. Déduit de la connaissance générale des deux
  normes : leurs textes n'ont pas été relus, faute de réseau. On garde la ligne brute, on convertit à l'export.
  Les noms à écrire dans une déclaration (adresses, extensions, verbes) sont au point 11.
- Ce qu'elle révèle : un fait, jamais un jugement sur lui.
- Ce qu'on en fera : un ou plusieurs noms de la table des usages, juste en dessous, et eux seuls. `aucun` dit qu'aucun
  écran ne la lit et qu'aucun usage annoncé ne l'attend ; la raison suit, et le test tient la liste de ces colonnes.

### Les usages

Chaque colonne dit son usage, ou dit qu'elle n'en a pas. Un usage `existe` quand le code nommé lit la colonne ; il est `éteint`
quand il est écrit mais fermé par un réglage ; il est `prévu` quand la page de confidentialité l'annonce et que rien ne le
fait encore. Un usage neuf prend d'abord ses mots dans la page. L'export et l'effacement couvrent toutes les colonnes d'un
membre (point 6) : ce sont ses droits, jamais une raison de garder. Une colonne sous accord ne se lit qu'avec cet accord, quel
que soit l'usage ; un usage où l'accord est `exigé` ne prend aucune colonne gardée sans lui.

| Usage         | État   | Accord du suivi | Ce que le membre en reçoit                                                                                             | Où le code la lit                                                                                                            | Les mots de la page                                                                                                                       |
| ------------- | ------ | --------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `parcours`    | existe | non demandé     | il rouvre la formation à l'étape où il s'est arrêté                                                                    | `src/lib/pedagogie/faits.ts`, `src/lib/pedagogie/acces-formation.ts`                                                         | « te montrer où tu en es »                                                                                                                |
| `correction`  | existe | non demandé     | son test corrigé, avec à quel point il se disait sûr                                                                   | `src/lib/pedagogie/fin-du-module.ts`, `src/lib/pedagogie/controle-lecture.ts`                                                | « corriger tes réponses au test »                                                                                                         |
| `revisions`   | existe | non demandé     | la bonne question revient au bon moment, et il lit pourquoi                                                            | `src/lib/pedagogie/revisions-lecture.ts`, `src/lib/pedagogie/faits.ts`                                                       | « choisir tes révisions »                                                                                                                 |
| `avant-apres` | existe | non demandé     | il relit ce qu'il a écrit, son « avant » à côté de son « après »                                                       | `src/lib/pedagogie/fin-du-module.ts`, `src/lib/pedagogie/fiches-serveur.ts`, `src/lib/pedagogie/compte-rendu-serveur.ts`     | « te remontrer ce que tu as écrit »                                                                                                       |
| `maitrises`   | existe | non demandé     | ses paliers, ses badges et son niveau, avec leur date                                                                  | `src/lib/pedagogie/maitrises-ecriture.ts`, `src/lib/pedagogie/controle-lecture.ts`, `src/lib/pedagogie/maitrises-lecture.ts` | « les paliers, les badges et le niveau »                                                                                                  |
| `pratique`    | existe | non demandé     | la pratique lui propose un exercice qu'il n'a pas encore joué                                                          | `src/lib/pedagogie/pratique/lecture.ts`                                                                                      | « tes essais servent à te montrer où tu en es »                                                                                           |
| `video`       | existe | exigé           | sa vidéo repart où il l'a laissée                                                                                      | `src/app/(pedagogie)/formation/page.tsx`                                                                                     | « reprendre ta vidéo où tu l’as laissée »                                                                                                 |
| `appel`       | existe | non demandé     | avant un appel, l'administrateur voit les points du cours à reprendre avec lui ; ses traces, seulement avec son accord | `src/lib/admin/avant-appel-service.ts`, `src/lib/pedagogie/faits.ts`                                                         | « les points du cours à reprendre avec Eliott avant un appel »                                                                            |
| `lecture`     | existe | non demandé     | l'administrateur lit ce qu'il a écrit, sauf sa phrase « si... alors », pour l'accompagner                              | `src/lib/admin/formation-answers-service.ts`                                                                                 | « peut aussi lire tout cela pour t’accompagner »                                                                                          |
| `choix`       | existe | non demandé     | ses choix sont appliqués à chaque écriture, et l'app peut prouver quand il a accepté                                   | `src/lib/pedagogie/changer-preference.ts`, `src/lib/pedagogie/noter-trace.ts`                                                | « tu peux changer d’avis quand tu veux »                                                                                                  |
| `aide`        | existe | non demandé     | des numéros d'aide s'affichent si son texte dit une détresse ; rien n'est gardé ni signalé                             | `src/lib/pedagogie/fin-du-module.ts`                                                                                         | « t’afficher ces numéros »                                                                                                                |
| `reponse`     | éteint | non demandé     | l'administrateur répond à son texte dans l'app                                                                         | `src/lib/pedagogie/reponse-eliott.ts`                                                                                        | aucun, tant que le réglage le ferme                                                                                                       |
| `refus`       | éteint | non demandé     | il voit combien de fois il a dit non ces sept derniers jours                                                           | `src/lib/pedagogie/refus.ts`                                                                                                 | aucun, tant que le réglage le ferme                                                                                                       |
| `bilan`       | prévu  | non demandé     | il voit comment il avance dans le temps, comparé à lui seul                                                            | aucun encore                                                                                                                 | ses réponses et leur temps : « te montrer où tu en es » ; le reste : « bilan détaillé de ta progression que l’app te montrera plus tard » |
| `cours`       | prévu  | exigé           | une carte où beaucoup de membres bloquent est réécrite plus clairement                                                 | aucun encore                                                                                                                 | « améliorer le cours »                                                                                                                    |
| `mecanique`   | existe | non demandé     | sa ligne est à lui, écrite une seule fois, relisible sous sa forme, et s'efface avec son compte                        | `prisma/schema.prisma`                                                                                                       | « garder ton travail pour que rien ne se perde »                                                                                          |
| `fiches`      | existe | non demandé     | sa fiche revient au bon endroit, son ancienne réponse à côté de la nouvelle ; sa carte rouverte retrouve ses gestes    | `src/lib/pedagogie/fiches-serveur.ts`                                                                                        | « te montrer où tu en es »                                                                                                                |
| `contenu`     | existe | aucun membre    | le cours affiché, et la version que désigne une empreinte                                                              | `prisma/schema.prisma`                                                                                                       | sans objet                                                                                                                                |
| `ouverture`   | existe | aucun membre    | qui peut entrer dans la formation, et depuis quand                                                                     | `prisma/schema.prisma`                                                                                                       | sans objet                                                                                                                                |
| `pannes`      | existe | aucun membre    | une panne propre à un type d'appareil se voit le jour même                                                             | `prisma/schema.prisma`                                                                                                       | sans objet                                                                                                                                |

Les colonnes `aucun` sont de deux sortes. Vides : personne ne les remplit, elles ne disent rien d'un membre
(`formation_deliveries` en entier, les deux `deroule`, `ai_response` et son heure, `register`, `show_all`,
`not_me_anymore_at`, `exercise_ref`). Lues par l'export seul : `learning_events.occurred_at`, `learning_traces.occurred_at`,
`formation_gains.genre`, `formation_gains.preuve`, `formation_echanges.auteur_id` et `formation_refus.porte`.

### Le dictionnaire

| Colonne                                    | Ce qu'elle mesure                                                                                               | Signe                          | Garde       | Base légale         | xAPI ou Caliper                                                                                          | Ce qu'elle révèle                                                                                                                                                     | Ce qu'on en fera                                                            |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------- | ------------------------------ | ----------- | ------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `learning_events.id`                       | l'identifiant interne de la ligne                                                                               | aucun                          | compte      | contrat             | aucun nom : identifiant interne de la ligne                                                              | rien sur lui : un numéro de ligne                                                                                                                                     | `mecanique`                                                                 |
| `learning_events.user_id`                  | le membre (celui de la session, jamais reçu du navigateur)                                                      | aucun                          | compte      | contrat             | xAPI `actor` ; Caliper `actor` (remplacé à l'export)                                                     | à quel compte la ligne appartient                                                                                                                                     | `mecanique`                                                                 |
| `learning_events.event_key`                | l'identifiant unique du fait (un renvoi n'écrit rien)                                                           | aucun                          | compte      | contrat             | xAPI `id` ; Caliper `id`                                                                                 | rien sur lui : un numéro d'envoi                                                                                                                                      | `mecanique`                                                                 |
| `learning_events.kind`                     | le genre du fait, d'une liste fermée (correspondance plus bas)                                                  | processus, comprend, autonomie | compte      | contrat, obligation | xAPI `verb` ; Caliper `action`                                                                           | quel geste il a fait                                                                                                                                                  | `parcours`, `avant-apres`, `maitrises`, `appel`, `choix`                    |
| `learning_events.unit_key`                 | l'étape, la vidéo, la carte ou le retour de séance concerné                                                     | processus                      | compte      | contrat             | xAPI `object.id` ; Caliper `object.id`                                                                   | sur quelle étape, carte ou vidéo                                                                                                                                      | `parcours`, `appel`, `fiches`, `correction`, `maitrises`                    |
| `learning_events.objectif_id`              | l'objectif d'une auto-évaluation ou d'un rappel                                                                 | autonomie                      | compte      | contrat             | xAPI `context.contextActivities.parent` ; Caliper `object.isPartOf`                                      | sur quel objectif il s'est évalué                                                                                                                                     | `avant-apres`                                                               |
| `learning_events.payload`                  | le contenu du fait, un contrat strict par genre                                                                 | processus, comprend, autonomie | compte      | contrat, obligation | xAPI `result` et `context.extensions` ; Caliper `generated` et `extensions`                              | sa réponse d'auto-évaluation, la raison d'une erreur, ce qu'il a réglé ou prédit, son choix, ou ses réponses sur un de ses trades, sa règle, son risque ou sa société | `avant-apres`, `appel`, `maitrises`, `choix`, `pratique`, `bilan`, `fiches` |
| `learning_events.content_hash`             | l'empreinte de la carte servie (complétion d'une carte, geste d'exercice)                                       | aucun                          | compte      | contrat             | xAPI `context.revision` ; Caliper `object.version`                                                       | quelle version de la carte il avait sous les yeux                                                                                                                     | `bilan`, `fiches`                                                           |
| `learning_events.occurred_at`              | l'heure du navigateur, jamais fiable                                                                            | aucun                          | compte      | contrat             | xAPI `timestamp` ; Caliper `eventTime`                                                                   | l'heure affichée par son appareil                                                                                                                                     | aucun : exportée, l'ordre vient de l'heure du serveur                       |
| `learning_events.recorded_at`              | l'heure du serveur, qui donne l'ordre                                                                           | aucun                          | compte      | contrat             | xAPI `stored` ; Caliper `extensions`                                                                     | quand il l'a fait                                                                                                                                                     | `parcours`, `avant-apres`, `appel`, `fiches`, `maitrises`                   |
| `learning_events.schema_version`           | la forme de la ligne (1 aujourd'hui)                                                                            | aucun                          | compte      | contrat             | xAPI `context.extensions` (pas `version`, celle de la norme) ; Caliper `extensions`                      | rien sur lui : un numéro de forme                                                                                                                                     | `mecanique`                                                                 |
| `formation_gains.id`                       | l'identifiant interne de la ligne                                                                               | aucun                          | compte      | contrat             | aucun nom : identifiant interne de la ligne                                                              | rien sur lui : un numéro de ligne                                                                                                                                     | `mecanique`                                                                 |
| `formation_gains.user_id`                  | le membre (celui de la session, jamais reçu du navigateur)                                                      | aucun                          | compte      | contrat             | xAPI `actor` ; Caliper `actor` (remplacé à l'export)                                                     | à quel compte la ligne appartient                                                                                                                                     | `mecanique`                                                                 |
| `formation_gains.genre`                    | le genre du gain : palier, niveau ou badge                                                                      | comprend, autonomie            | compte      | contrat             | xAPI `object.definition.type` ; Caliper `object.type`                                                    | quel genre de gain il a obtenu                                                                                                                                        | aucun : exportée, la clé dit déjà le genre                                  |
| `formation_gains.cle`                      | le gain lui-même, d'une liste fermée (`maitrises.ts`)                                                           | comprend, autonomie            | compte      | contrat             | xAPI `object.id` ; Caliper `object.id`                                                                   | quel palier, badge ou niveau il a atteint                                                                                                                             | `maitrises`                                                                 |
| `formation_gains.gagne_le`                 | l'heure du serveur de la réponse ou du texte qui a complété la preuve                                           | aucun                          | compte      | contrat             | xAPI `timestamp` ; Caliper `eventTime`                                                                   | le jour où il l'a atteint                                                                                                                                             | `maitrises`                                                                 |
| `formation_gains.preuve`                   | les identifiants des réponses ou des faits qui le prouvent, jamais un texte de lui                              | comprend                       | compte      | contrat             | xAPI `context.statement` (les déclarations qui le prouvent) ; Caliper `generated`                        | lesquelles de ses réponses l'ont prouvé                                                                                                                               | aucun : exportée, aucun écran ne la montre                                  |
| `formation_gains.version_regle`            | la version de la règle qui l'a donné (1 aujourd'hui)                                                            | aucun                          | compte      | contrat             | xAPI `context.revision` ; Caliper `object.version`                                                       | rien sur lui : un numéro de règle                                                                                                                                     | `mecanique`                                                                 |
| `formation_gains.created_at`               | l'heure du serveur à l'écriture de la ligne                                                                     | aucun                          | compte      | contrat             | aucun nom : heure technique de la ligne, jamais envoyée                                                  | rien de plus que la date du gain                                                                                                                                      | `mecanique`                                                                 |
| `learning_traces.id`                       | l'identifiant interne de la ligne                                                                               | aucun                          | accord      | accord              | aucun nom : identifiant interne de la ligne                                                              | rien sur lui : un numéro de ligne                                                                                                                                     | `mecanique`                                                                 |
| `learning_traces.user_id`                  | le membre (celui de la session, jamais reçu du navigateur)                                                      | aucun                          | accord      | accord              | xAPI `actor` ; Caliper `actor` (remplacé à l'export)                                                     | à quel compte la ligne appartient                                                                                                                                     | `mecanique`                                                                 |
| `learning_traces.trace_key`                | l'identifiant unique de la tranche (un renvoi n'écrit rien)                                                     | aucun                          | accord      | accord              | xAPI `id` ; Caliper `id`                                                                                 | rien sur lui : un numéro d'envoi                                                                                                                                      | `mecanique`                                                                 |
| `learning_traces.kind`                     | `carte`, `video`, `ecran` ou `reponse`                                                                          | processus, comprend            | accord      | accord              | xAPI `verb` ; Caliper `action`                                                                           | s'il lisait, regardait ou répondait                                                                                                                                   | `video`, `appel`, `bilan`                                                   |
| `learning_traces.unit_key`                 | la carte, la vidéo (son numéro), le test ou la révision d'un module, ou la question                             | processus                      | accord      | accord              | xAPI `object.id` ; Caliper `object.id`                                                                   | quelle carte, vidéo ou question                                                                                                                                       | `video`, `appel`, `bilan`, `cours`                                          |
| `learning_traces.visite`                   | un chargement de page ou une lecture de vidéo ; pour `reponse`, la série                                        | processus                      | accord      | accord              | xAPI `context.extensions` ; Caliper `session.id`                                                         | ce qu'il a fait d'une seule traite                                                                                                                                    | `video`, `appel`                                                            |
| `learning_traces.payload`                  | la mesure : temps visible, blocs atteints, remontées, fin ; plages, pauses, sauts ; ou le déroulé d'une réponse | processus, comprend            | accord      | accord              | xAPI `result.extensions` ; Caliper `extensions` (les gestes du profil média se refont depuis les plages) | temps à l'écran, passages vus, pauses, retours, effacements en nombre                                                                                                 | `video`, `appel`, `bilan`, `cours`                                          |
| `learning_traces.content_hash`             | l'empreinte de la carte servie, de la vidéo (identifiant et durée) ou de la question ; vide pour un `ecran`     | aucun                          | accord      | accord              | xAPI `context.revision` ; Caliper `object.version`                                                       | quelle version de la carte ou de la vidéo il a vue                                                                                                                    | `cours`, `bilan`                                                            |
| `learning_traces.occurred_at`              | l'heure du navigateur (du serveur pour `reponse`)                                                               | aucun                          | accord      | accord              | xAPI `timestamp` ; Caliper `eventTime`                                                                   | l'heure de l'envoi selon son appareil                                                                                                                                 | aucun : exportée, les lecteurs prennent l'heure du serveur                  |
| `learning_traces.recorded_at`              | l'heure du serveur                                                                                              | aucun                          | accord      | accord              | xAPI `stored` ; Caliper `extensions`                                                                     | quand il l'a fait                                                                                                                                                     | `video`, `appel`                                                            |
| `learning_traces.schema_version`           | la forme de la ligne (1 ; 2 sous un accord qui l'annonce)                                                       | aucun                          | accord      | accord              | xAPI `context.extensions` ; Caliper `extensions`                                                         | rien sur lui : un numéro de forme                                                                                                                                     | `mecanique`                                                                 |
| `learning_traces.notions`                  | les notions de la carte servie, ou celle de la question                                                         | comprend                       | accord      | accord              | xAPI `context.contextActivities.parent` ; Caliper `object.isPartOf`                                      | sur quelles notions il était                                                                                                                                          | `appel`, `cours`                                                            |
| `learning_traces.appareil`                 | la classe de l'appareil (`telephone` ou `ordinateur`), lue par le serveur dans la requête                       | processus                      | accord      | accord              | xAPI `context.extensions` ; Caliper `extensions`                                                         | téléphone ou ordinateur, jamais la marque                                                                                                                             | `bilan`, `cours`                                                            |
| `learning_quiz_attempts.id`                | l'identifiant interne de la ligne                                                                               | aucun                          | compte      | contrat             | aucun nom : identifiant interne de la ligne                                                              | rien sur lui : un numéro de ligne                                                                                                                                     | `mecanique`                                                                 |
| `learning_quiz_attempts.user_id`           | le membre (celui de la session, jamais reçu du navigateur)                                                      | aucun                          | compte      | contrat             | xAPI `actor` ; Caliper `actor` (remplacé à l'export)                                                     | à quel compte la ligne appartient                                                                                                                                     | `mecanique`                                                                 |
| `learning_quiz_attempts.attempt_key`       | l'identifiant unique de la réponse                                                                              | aucun                          | compte      | contrat             | xAPI `id` ; Caliper `id`                                                                                 | rien sur lui : un numéro d'envoi                                                                                                                                      | `mecanique`                                                                 |
| `learning_quiz_attempts.notion_id`         | la notion de la question                                                                                        | comprend                       | compte      | contrat             | xAPI `context.contextActivities.parent` ; Caliper `object.isPartOf`                                      | sur quelle notion il a répondu                                                                                                                                        | `revisions`, `correction`, `maitrises`, `appel`                             |
| `learning_quiz_attempts.item_id`           | la question                                                                                                     | comprend                       | compte      | contrat             | xAPI `object.id` ; Caliper `object.id`                                                                   | à quelle question il a répondu                                                                                                                                        | `revisions`, `correction`, `appel`                                          |
| `learning_quiz_attempts.reussie`           | réponse juste ou non                                                                                            | comprend                       | compte      | contrat             | xAPI `result.success` ; Caliper `generated.extensions`                                                   | s'il a répondu juste ce jour-là                                                                                                                                       | `revisions`, `correction`, `maitrises`, `appel`                             |
| `learning_quiz_attempts.binaire`           | une question à deux options (une chance sur deux)                                                               | comprend                       | compte      | contrat             | xAPI `result.extensions` ; Caliper `generated.extensions`                                                | si le hasard donnait une chance sur deux                                                                                                                              | `revisions`, `maitrises`, `appel`                                           |
| `learning_quiz_attempts.contexte_neuf`     | la question pose une situation qu'il n'a pas vue                                                                | comprend                       | compte      | contrat             | xAPI `result.extensions` ; Caliper `generated.extensions`                                                | s'il a répondu juste sur une situation jamais vue                                                                                                                     | `maitrises`, `revisions`, `appel`                                           |
| `learning_quiz_attempts.series_id`         | un envoi : un test, une question de vidéo, une révision                                                         | processus                      | compte      | contrat             | xAPI `context.contextActivities.grouping` ; Caliper `object.isPartOf`                                    | si c'était un test, une vidéo ou une révision                                                                                                                         | `revisions`, `correction`, `maitrises`, `appel`                             |
| `learning_quiz_attempts.ordre`             | le rang de la question dans l'envoi                                                                             | aucun                          | compte      | contrat             | xAPI `context.extensions` ; Caliper `extensions`                                                         | à quel rang la question est venue                                                                                                                                     | `revisions`, `correction`, `appel`                                          |
| `learning_quiz_attempts.presented_at`      | l'heure où le serveur a servi la question                                                                       | comprend                       | compte      | contrat             | xAPI `context.extensions` ; Caliper `startedAtTime`                                                      | avec l'heure de réponse, le temps qu'il a mis                                                                                                                         | `bilan`                                                                     |
| `learning_quiz_attempts.answered_at`       | l'heure du serveur de la réponse                                                                                | comprend                       | compte      | contrat             | xAPI `timestamp` ; Caliper `eventTime`                                                                   | quand il a répondu                                                                                                                                                    | `revisions`, `correction`, `maitrises`, `appel`                             |
| `learning_quiz_attempts.content_hash`      | l'empreinte de la question jugée                                                                                | aucun                          | compte      | contrat             | xAPI `context.revision` ; Caliper `object.version`                                                       | quelle version de la question il a lue                                                                                                                                | `appel`                                                                     |
| `learning_quiz_attempts.choix`             | le texte des options qu'il a choisies                                                                           | comprend                       | compte      | contrat             | xAPI `result.response` ; Caliper `generated`                                                             | l'option qu'il a prise                                                                                                                                                | `revisions`, `appel`                                                        |
| `learning_quiz_attempts.deroule`           | plus écrite, vide sur les lignes neuves (la façon de répondre est dans `learning_traces`)                       | comprend                       | compte      | accord              | xAPI `result.extensions` ; Caliper `generated.extensions`                                                | rien : colonne jamais remplie                                                                                                                                         | aucun : colonne vide, aucun écrivain                                        |
| `learning_quiz_attempts.certitude`         | sa certitude, dite avant la correction                                                                          | comprend, autonomie            | compte      | contrat             | xAPI `result.extensions` ; Caliper `generated.extensions`                                                | s'il devinait, était plutôt sûr ou certain                                                                                                                            | `revisions`, `correction`, `maitrises`, `appel`                             |
| `learning_quiz_attempts.piege`             | le code de l'idée fausse de l'option choisie, sur une question de cas (vide si juste)                           | comprend                       | compte      | contrat             | xAPI `result.extensions` ; Caliper `generated.extensions`                                                | quelle idée fausse vise l'option prise                                                                                                                                | `revisions`, `appel`                                                        |
| `formation_free_answers.id`                | l'identifiant interne de la ligne                                                                               | aucun                          | compte      | contrat             | aucun nom : identifiant interne de la ligne                                                              | rien sur lui : un numéro de ligne                                                                                                                                     | `mecanique`                                                                 |
| `formation_free_answers.user_id`           | le membre (celui de la session, jamais reçu du navigateur)                                                      | aucun                          | compte      | contrat             | xAPI `actor` ; Caliper `actor` (remplacé à l'export)                                                     | à quel compte la ligne appartient                                                                                                                                     | `mecanique`                                                                 |
| `formation_free_answers.question_key`      | la question                                                                                                     | résultats                      | compte      | contrat             | xAPI `object.id` ; Caliper `object.id`                                                                   | à quelle question il a écrit                                                                                                                                          | `avant-apres`, `lecture`, `maitrises`                                       |
| `formation_free_answers.moment`            | le moment : avant, pre, carte, lien, apres, si-alors, lettre, seance, resultatR (compte rendu)                  | processus                      | compte      | contrat             | xAPI `context.extensions` ; Caliper `extensions`                                                         | s'il écrivait avant, pendant ou après                                                                                                                                 | `avant-apres`, `lecture`, `maitrises`                                       |
| `formation_free_answers.question_text`     | l'énoncé tel qu'il l'a vu                                                                                       | aucun                          | compte      | contrat             | xAPI `object.definition.description` ; Caliper `object.description`                                      | les mots exacts qu'il avait lus                                                                                                                                       | `avant-apres`, `lecture`                                                    |
| `formation_free_answers.answer_text`       | ce qu'il a écrit                                                                                                | résultats, processus           | compte      | contrat             | xAPI `result.response` ; Caliper `generated`                                                             | ce qu'il pense, avec ses mots ; parfois un fait intime                                                                                                                | `avant-apres`, `lecture`, `aide`                                            |
| `formation_free_answers.ai_response`       | la réponse écrite de l'accompagnement (aucun écrivain au module 1)                                              | autonomie                      | compte      | contrat             | xAPI une déclaration à part, de l'accompagnement ; Caliper `Feedback`                                    | rien : colonne jamais remplie                                                                                                                                         | aucun : colonne vide, aucun écrivain                                        |
| `formation_free_answers.ai_responded_at`   | l'heure de cette réponse                                                                                        | aucun                          | compte      | contrat             | xAPI `timestamp` de cette déclaration ; Caliper `eventTime`                                              | rien : colonne jamais remplie                                                                                                                                         | aucun : colonne vide, aucun écrivain                                        |
| `formation_free_answers.deroule`           | plus écrite, vide sur les lignes neuves                                                                         | comprend                       | compte      | accord              | xAPI `result.extensions` ; Caliper `generated.extensions`                                                | rien : colonne jamais remplie                                                                                                                                         | aucun : colonne vide, aucun écrivain                                        |
| `formation_free_answers.presented_at`      | l'heure où le serveur a servi la page de la question                                                            | comprend                       | compte      | contrat             | xAPI `context.extensions` ; Caliper `startedAtTime`                                                      | avec l'heure de réponse, le temps qu'il a mis                                                                                                                         | `bilan`                                                                     |
| `formation_free_answers.created_at`        | l'heure de sa réponse                                                                                           | processus                      | compte      | contrat             | xAPI `timestamp` ; Caliper `dateCreated`                                                                 | quand il a écrit                                                                                                                                                      | `avant-apres`, `lecture`, `parcours`, `maitrises`                           |
| `formation_free_answers.updated_at`        | l'heure de la dernière écriture de la ligne                                                                     | aucun                          | compte      | contrat             | xAPI `stored` ; Caliper `dateModified`                                                                   | rien de plus que la date de sa réponse                                                                                                                                | `mecanique`                                                                 |
| `formation_echanges.id`                    | l'identifiant interne de la ligne                                                                               | aucun                          | compte      | contrat             | aucun nom : identifiant interne de la ligne                                                              | rien sur lui : un numéro de ligne                                                                                                                                     | `mecanique`                                                                 |
| `formation_echanges.user_id`               | le membre (celui de la réponse, jamais reçu du navigateur)                                                      | aucun                          | compte      | contrat             | xAPI `actor` ; Caliper `actor` (remplacé à l'export)                                                     | à quel compte la ligne appartient                                                                                                                                     | `mecanique`                                                                 |
| `formation_echanges.free_answer_id`        | la réponse écrite dont on parle                                                                                 | aucun                          | compte      | contrat             | xAPI `context.statement` ; Caliper `object.isPartOf`                                                     | de laquelle de ses réponses on parle                                                                                                                                  | `reponse`                                                                   |
| `formation_echanges.genre`                 | le geste : demande, reponse ou lue                                                                              | autonomie                      | compte      | contrat             | xAPI `verb` ; Caliper `action`                                                                           | s'il a demandé une réponse, et s'il l'a vue                                                                                                                           | `reponse`                                                                   |
| `formation_echanges.cle`                   | la clé de l'envoi, unique par réponse (un renvoi n'écrit rien)                                                  | aucun                          | compte      | contrat             | xAPI `id` ; Caliper `id`                                                                                 | rien sur lui : un numéro d'envoi                                                                                                                                      | `mecanique`                                                                 |
| `formation_echanges.auteur_id`             | le compte qui a écrit la ligne (la signature), jamais montré                                                    | aucun                          | compte      | contrat             | xAPI `context.instructor` ; Caliper `generated.creators`                                                 | qui a écrit la ligne, lui ou l'administrateur                                                                                                                         | aucun : signature de la ligne, montrée à personne                           |
| `formation_echanges.texte`                 | les mots d'Eliott, sur une ligne `reponse` seulement                                                            | autonomie                      | compte      | contrat             | xAPI `result.response` ; Caliper `Feedback`                                                              | ce que l'administrateur lui a répondu                                                                                                                                 | `reponse`                                                                   |
| `formation_echanges.created_at`            | l'heure du serveur du geste                                                                                     | aucun                          | compte      | contrat             | xAPI `timestamp` ; Caliper `eventTime`                                                                   | quand la demande ou la réponse est partie                                                                                                                             | `reponse`                                                                   |
| `formation_refus.user_id`                  | le membre (celui de la session, jamais reçu du navigateur)                                                      | aucun                          | compte      | contrat             | xAPI `actor` ; Caliper `actor` (remplacé à l'export)                                                     | à quel compte la ligne appartient                                                                                                                                     | `mecanique`                                                                 |
| `formation_refus.jour`                     | le jour du refus, à Paris ; jamais l'heure                                                                      | processus                      | compte      | contrat             | xAPI `timestamp` ; Caliper `eventTime`                                                                   | le jour où il a laissé passer un trade                                                                                                                                | `refus`                                                                     |
| `formation_refus.paire`                    | la paire du trade qu'il a laissé passer                                                                         | aucun                          | compte      | contrat             | xAPI `object.id` ; Caliper `object.id`                                                                   | le marché qu'il regardait                                                                                                                                             | `refus`                                                                     |
| `formation_refus.porte`                    | la porte de « Dire non » qui était fermée, parmi les neuf                                                       | processus                      | compte      | contrat             | xAPI `result.response` ; Caliper `generated`                                                             | la raison de son refus                                                                                                                                                | aucun : exportée, elle ne sert qu'à ne pas compter deux fois le même refus  |
| `formation_deliveries.id`                  | l'identifiant interne de la ligne                                                                               | aucun                          | compte      | contrat             | aucun nom : identifiant interne de la ligne                                                              | rien : table jamais remplie                                                                                                                                           | aucun : table vide, aucun écrivain                                          |
| `formation_deliveries.user_id`             | le membre (celui de la session, jamais reçu du navigateur)                                                      | aucun                          | compte      | contrat             | xAPI `actor` ; Caliper `actor` (remplacé à l'export)                                                     | rien : table jamais remplie                                                                                                                                           | aucun : table vide, aucun écrivain                                          |
| `formation_deliveries.packet_id`           | l'identifiant du paquet de l'accompagnement                                                                     | aucun                          | compte      | contrat             | xAPI `id` ; Caliper `id`                                                                                 | rien : table jamais remplie                                                                                                                                           | aucun : table vide, aucun écrivain                                          |
| `formation_deliveries.event`               | ce qui l'a déclenché                                                                                            | aucun                          | compte      | contrat             | xAPI `context.extensions` ; Caliper `extensions`                                                         | rien : table jamais remplie                                                                                                                                           | aucun : table vide, aucun écrivain                                          |
| `formation_deliveries.source`              | d'où il vient                                                                                                   | aucun                          | compte      | contrat             | xAPI `context.platform` ; Caliper `edApp`                                                                | rien : table jamais remplie                                                                                                                                           | aucun : table vide, aucun écrivain                                          |
| `formation_deliveries.packet`              | le paquet validé, notes pour l'administrateur comprises                                                         | autonomie                      | compte      | contrat             | xAPI `object.definition.extensions` ; Caliper `object.extensions`                                        | rien : table jamais remplie                                                                                                                                           | aucun : table vide, aucun écrivain                                          |
| `formation_deliveries.rendered_text`       | le texte montré                                                                                                 | autonomie                      | compte      | contrat             | xAPI `object.definition.description` ; Caliper `object.description`                                      | rien : table jamais remplie                                                                                                                                           | aucun : table vide, aucun écrivain                                          |
| `formation_deliveries.delivered_at`        | l'heure de l'envoi                                                                                              | aucun                          | compte      | contrat             | xAPI `timestamp` ; Caliper `eventTime`                                                                   | rien : table jamais remplie                                                                                                                                           | aucun : table vide, aucun écrivain                                          |
| `formation_deliveries.seen_at`             | quand il l'a vu                                                                                                 | processus                      | compte      | contrat             | xAPI une déclaration `experienced` ; Caliper `ViewEvent`                                                 | rien : table jamais remplie                                                                                                                                           | aucun : table vide, aucun écrivain                                          |
| `formation_deliveries.helpful`             | s'il l'a dit utile                                                                                              | autonomie                      | compte      | contrat             | xAPI `result.response` ; Caliper `generated`                                                             | rien : table jamais remplie                                                                                                                                           | aucun : table vide, aucun écrivain                                          |
| `formation_preferences.id`                 | l'identifiant interne de la ligne                                                                               | aucun                          | compte      | contrat             | aucun nom : identifiant interne de la ligne                                                              | rien sur lui : un numéro de ligne                                                                                                                                     | `mecanique`                                                                 |
| `formation_preferences.user_id`            | le membre (celui de la session, jamais reçu du navigateur)                                                      | aucun                          | compte      | contrat             | xAPI `actor` ; Caliper `actor` (remplacé à l'export)                                                     | à quel compte la ligne appartient                                                                                                                                     | `mecanique`                                                                 |
| `formation_preferences.register`           | son registre préféré                                                                                            | preuve                         | compte      | contrat             | aucun nom : un état de ses choix (l'historique daté est dans `preference_modifiee`)                      | rien : colonne jamais remplie                                                                                                                                         | aucun : colonne vide, aucun écrivain                                        |
| `formation_preferences.adaptation_refused` | son refus des révisions adaptées                                                                                | preuve                         | compte      | contrat             | aucun nom : un état de ses choix (l'historique daté est dans `preference_modifiee`)                      | s'il a arrêté ses révisions                                                                                                                                           | `choix`, `revisions`                                                        |
| `formation_preferences.suivi_refuse`       | son refus du suivi, vrai tant qu'il n'a pas accepté                                                             | preuve                         | compte      | obligation          | aucun nom : un état de ses choix (l'historique daté est dans `preference_modifiee`)                      | s'il accepte que sa lecture soit notée                                                                                                                                | `choix`                                                                     |
| `formation_preferences.show_all`           | « Tout afficher »                                                                                               | preuve                         | compte      | contrat             | aucun nom : un état de ses choix (l'historique daté est dans `preference_modifiee`)                      | rien : toujours à sa valeur de départ                                                                                                                                 | aucun : jamais écrite, aucun écrivain                                       |
| `formation_preferences.not_me_anymore_at`  | « ce n'est plus moi »                                                                                           | preuve                         | compte      | contrat             | aucun nom : un état de ses choix (l'historique daté est dans `preference_modifiee`)                      | rien : colonne jamais remplie                                                                                                                                         | aucun : colonne vide, aucun écrivain                                        |
| `formation_preferences.created_at`         | l'heure de son premier choix                                                                                    | aucun                          | compte      | contrat             | Caliper `dateCreated`                                                                                    | quand il a fait son premier choix                                                                                                                                     | `mecanique`                                                                 |
| `formation_preferences.updated_at`         | l'heure de son dernier choix                                                                                    | aucun                          | compte      | contrat             | Caliper `dateModified`                                                                                   | quand il a changé d'avis pour la dernière fois                                                                                                                        | `mecanique`                                                                 |
| `training_ex_antes.id`                     | l'identifiant interne de la ligne                                                                               | aucun                          | compte      | contrat             | aucun nom : identifiant interne de la ligne                                                              | rien sur lui : un numéro de ligne                                                                                                                                     | `mecanique`                                                                 |
| `training_ex_antes.user_id`                | le membre (celui de la session, jamais reçu du navigateur)                                                      | aucun                          | compte      | contrat             | xAPI `actor` ; Caliper `actor` (remplacé à l'export)                                                     | à quel compte la ligne appartient                                                                                                                                     | `mecanique`                                                                 |
| `training_ex_antes.ex_ante_key`            | l'identifiant unique du scellé                                                                                  | aucun                          | compte      | contrat             | xAPI `id` ; Caliper `id`                                                                                 | pour quel module il l'a écrit                                                                                                                                         | `avant-apres`                                                               |
| `training_ex_antes.exercise_ref`           | l'exercice                                                                                                      | processus                      | compte      | contrat             | xAPI `object.id` ; Caliper `object.id`                                                                   | rien : colonne jamais remplie                                                                                                                                         | aucun : colonne vide, aucun écrivain                                        |
| `training_ex_antes.instrument_version`     | la version de la grille                                                                                         | aucun                          | compte      | contrat             | xAPI `context.revision` ; Caliper `object.version`                                                       | rien sur lui : un numéro de grille                                                                                                                                    | `mecanique`                                                                 |
| `training_ex_antes.rubrics`                | les six rubriques, scellées avant tout résultat                                                                 | processus, résultats           | compte      | contrat             | xAPI `result.extensions` ; Caliper `generated`                                                           | son raisonnement avant de connaître la suite                                                                                                                          | `avant-apres`                                                               |
| `training_ex_antes.sealed_at`              | l'heure du scellé                                                                                               | processus                      | compte      | contrat             | xAPI `timestamp` ; Caliper `eventTime`                                                                   | quand il l'a scellé                                                                                                                                                   | `avant-apres`                                                               |
| `formation_contenus.id`                    | l'identifiant du contenu                                                                                        | aucun                          | sans membre | aucune              | xAPI `object.definition` ; Caliper `object` (ce que désignent les empreintes)                            | rien sur un membre : c'est le cours                                                                                                                                   | `contenu`                                                                   |
| `formation_contenus.family`                | carte ou question                                                                                               | aucun                          | sans membre | aucune              | xAPI `object.definition` ; Caliper `object` (ce que désignent les empreintes)                            | rien sur un membre : c'est le cours                                                                                                                                   | `contenu`                                                                   |
| `formation_contenus.content_key`           | sa clé                                                                                                          | aucun                          | sans membre | aucune              | xAPI `object.definition` ; Caliper `object` (ce que désignent les empreintes)                            | rien sur un membre : c'est le cours                                                                                                                                   | `contenu`                                                                   |
| `formation_contenus.module_id`             | son module                                                                                                      | aucun                          | sans membre | aucune              | xAPI `object.definition` ; Caliper `object` (ce que désignent les empreintes)                            | rien sur un membre : c'est le cours                                                                                                                                   | `contenu`                                                                   |
| `formation_contenus.body`                  | le contenu servi                                                                                                | aucun                          | sans membre | aucune              | xAPI `object.definition` ; Caliper `object` (ce que désignent les empreintes)                            | rien sur un membre : c'est le cours                                                                                                                                   | `contenu`                                                                   |
| `formation_contenus.hash`                  | son empreinte, celle des `content_hash`                                                                         | aucun                          | sans membre | aucune              | xAPI `object.definition` ; Caliper `object` (ce que désignent les empreintes)                            | rien sur un membre : c'est le cours                                                                                                                                   | `contenu`                                                                   |
| `formation_contenus.kb_version`            | le commit de la copie du cours que le robot a jouée (point 8)                                                   | aucun                          | sans membre | aucune              | xAPI `object.definition` ; Caliper `object` (ce que désignent les empreintes)                            | rien sur un membre : c'est le cours                                                                                                                                   | `contenu`                                                                   |
| `formation_contenus.loaded_at`             | l'heure du chargement                                                                                           | aucun                          | sans membre | aucune              | xAPI `object.definition` ; Caliper `object` (ce que désignent les empreintes)                            | rien sur un membre : c'est le cours                                                                                                                                   | `contenu`                                                                   |
| `formation_contenus.retired_at`            | l'heure de son retrait                                                                                          | aucun                          | sans membre | aucune              | xAPI `object.definition` ; Caliper `object` (ce que désignent les empreintes)                            | rien sur un membre : c'est le cours                                                                                                                                   | `contenu`                                                                   |
| `formation_reglage.id`                     | la seule ligne, `ouverture`                                                                                     | aucun                          | sans membre | aucune              | aucun nom : un réglage de l'app                                                                          | rien sur un membre : un réglage                                                                                                                                       | `ouverture`                                                                 |
| `formation_reglage.etat`                   | fermée, test ou tous                                                                                            | aucun                          | sans membre | aucune              | aucun nom : un réglage de l'app                                                                          | rien sur un membre : un réglage                                                                                                                                       | `ouverture`                                                                 |
| `formation_reglage.comptes_test`           | les comptes de test (retirés à la purge du compte)                                                              | aucun                          | compte      | contrat             | aucun nom : un réglage de l'app                                                                          | qui essaie la formation avant l'ouverture                                                                                                                             | `ouverture`                                                                 |
| `formation_reglage.comptes_test_vus`       | ceux qui ont vu l'accord des testeurs                                                                           | preuve                         | compte      | contrat             | aucun nom : un réglage de l'app                                                                          | quels testeurs ont vu l'écran d'accord                                                                                                                                | `ouverture`                                                                 |
| `formation_reglage.ouverte_le`             | la date d'ouverture                                                                                             | aucun                          | sans membre | aucune              | aucun nom : un réglage de l'app                                                                          | rien sur un membre : une date                                                                                                                                         | `ouverture`                                                                 |
| `formation_reglage.maj_le`                 | sa dernière modification                                                                                        | aucun                          | sans membre | aucune              | aucun nom : un réglage de l'app                                                                          | rien sur un membre : une date                                                                                                                                         | `ouverture`                                                                 |
| `formation_erreurs_appareil.jour`          | le jour, heure de Paris                                                                                         | aucun                          | sans membre | aucune              | aucun nom : un compteur sans membre                                                                      | rien sur un membre : un jour                                                                                                                                          | `pannes`                                                                    |
| `formation_erreurs_appareil.classe`        | iphone, android ou ordinateur                                                                                   | aucun                          | sans membre | aucune              | aucun nom : un compteur sans membre                                                                      | rien sur un membre : une famille d'appareils                                                                                                                          | `pannes`                                                                    |
| `formation_erreurs_appareil.compte`        | le nombre d'erreurs                                                                                             | aucun                          | sans membre | aucune              | aucun nom : un compteur sans membre                                                                      | rien sur un membre : un nombre                                                                                                                                        | `pannes`                                                                    |

Ce qui remplit une déclaration xAPI, genre par genre : les genres du journal et des traces, puis les tables qui n'ont qu'un
genre (leur nom tient lieu de genre). Les cases nomment une colonne de la ligne (`payload.x` : un champ de sa charge) ou
un nom du point 11. `formation_preferences` n'y est pas : c'est un état, chacun de ses changements est une ligne
`preference_modifiee`. Le test du contrat lit cette table : un genre du code sans ligne, ou sans acteur, verbe, objet ou
heure toujours remplis, le rend rouge. La colonne Caliper est indicative et n'est plus tenue à jour.

| Genre                       | Table                    | Signe                | Acteur    | Verbe xAPI                      | Objet                                               | Heure                                    | Résultat            | Action Caliper                |
| --------------------------- | ------------------------ | -------------------- | --------- | ------------------------------- | --------------------------------------------------- | ---------------------------------------- | ------------------- | ----------------------------- |
| `unite_deverrouillee`       | `learning_events`        | processus            | `user_id` | `initialized`                   | `unit_key`                                          | `occurred_at`                            | sans objet          | `Started`                     |
| `unite_completee`           | `learning_events`        | processus            | `user_id` | `completed`                     | `unit_key`                                          | `occurred_at`                            | sans objet          | `Completed`                   |
| `video_declaree_vue`        | `learning_events`        | processus            | `user_id` | `experienced` (déclaré par lui) | `unit_key`                                          | `occurred_at`                            | sans objet          | `Completed` (profil média)    |
| `auto_evaluation`           | `learning_events`        | autonomie            | `user_id` | `responded`                     | `objectif_id`                                       | `occurred_at`                            | `payload.reponse`   | `Submitted`                   |
| `rappel`                    | `learning_events`        | autonomie            | `user_id` | `responded`                     | `objectif_id`                                       | `occurred_at`                            | `payload.reponse`   | `Submitted`                   |
| `preference_modifiee`       | `learning_events`        | preuve               | `user_id` | `verbe/preference-modifiee`     | `payload.champ`                                     | `occurred_at`                            | `payload.valeur`    | `Modified`                    |
| `exercice_joue`             | `learning_events`        | comprend             | `user_id` | `interacted`                    | `unit_key`                                          | `occurred_at`                            | `payload`           | `Used`                        |
| `accord_testeur`            | `learning_events`        | preuve               | `user_id` | `verbe/accord-testeur`          | `accord/testeur`                                    | `occurred_at`                            | sans objet          | un geste à nous, en extension |
| `erreur_expliquee`          | `learning_events`        | autonomie            | `user_id` | `commented`                     | `payload.attemptKey` (la déclaration de sa réponse) | `occurred_at`                            | `payload.raison`    | `Commented`                   |
| `carte`                     | `learning_traces`        | processus, comprend  | `user_id` | `experienced`                   | `unit_key`                                          | `occurred_at`                            | `payload`           | non tenue                     |
| `video`                     | `learning_traces`        | processus, comprend  | `user_id` | `experienced`                   | `unit_key`                                          | `occurred_at`                            | `payload`           | non tenue                     |
| `ecran`                     | `learning_traces`        | processus            | `user_id` | `experienced`                   | `unit_key`                                          | `occurred_at`                            | `payload`           | non tenue                     |
| `reponse`                   | `learning_traces`        | comprend             | `user_id` | `interacted`                    | `unit_key` : `question/` ou `question-libre/`       | `occurred_at`                            | `payload`           | non tenue                     |
| `compte-rendu-vu` (réservé) | `learning_traces`        | processus            | `user_id` | `experienced`                   | `unit_key`                                          | `occurred_at`                            | `payload.visibleMs` | non tenue                     |
| `learning_quiz_attempts`    | `learning_quiz_attempts` | comprend             | `user_id` | `answered`                      | `item_id`                                           | `answered_at`                            | `reussie`           | non tenue                     |
| `formation_free_answers`    | `formation_free_answers` | résultats, processus | `user_id` | `answered`                      | `question_key`                                      | `created_at`                             | `answer_text`       | non tenue                     |
| `formation_deliveries`      | `formation_deliveries`   | autonomie            | `user_id` | `experienced`                   | `packet_id`                                         | `seen_at` (le fait existe quand il a vu) | `helpful`           | non tenue                     |
| `formation_gains`           | `formation_gains`        | comprend, autonomie  | `user_id` | `completed`                     | `cle`                                               | `gagne_le`                               | `genre`             | non tenue                     |
| `formation_echanges`        | `formation_echanges`     | autonomie            | `user_id` | `commented`                     | `free_answer_id`                                    | `created_at`                             | `texte`             | non tenue                     |
| `formation_refus`           | `formation_refus`        | processus            | `user_id` | `responded`                     | `paire`                                             | `jour`                                   | `porte`             | non tenue                     |
| `training_ex_antes`         | `training_ex_antes`      | processus, résultats | `user_id` | `responded`                     | `instrument_version`                                | `sealed_at`                              | `rubrics`           | non tenue                     |

## 11. Les noms d'échange, fixés avant l'ouverture

Les lignes gardent des noms locaux (`unit_key`, `item_id`...). Un autre logiciel ne peut les reprendre que sous une adresse
complète, une IRI : un nom unique au monde, qui n'a pas besoin d'ouvrir une page. Ces noms sont choisis ici une fois pour
toutes. Aucun code ne s'en sert encore : la base garde les lignes brutes, et le convertisseur, écrit avec l'app refaite,
posera ces noms à l'export. Ils vivent donc dans cette page, et `src/lib/pedagogie/contrat-donnees.test.ts` porte leur
valeur à la lettre : une déclaration déjà partie ne se retrouve que par son nom exact, donc un nom ne change plus jamais, il
s'en ajoute.

### L'adresse de base

`tag:fxmilyapp.com,2026-11:formation`

Toute adresse de cette page se lit derrière elle, après une barre : `unite/<unit_key>` est
`tag:fxmilyapp.com,2026-11:formation/unite/<unit_key>`. Chaque valeur locale y entre encodée comme un morceau d'adresse
(`encodeURIComponent`) ; la comparaison se fait lettre à lettre. Trois formes ont été pesées :

- Une adresse web de l'app (`https://...`) : la plus courante, et elle pourrait un jour ouvrir une page. Mais elle confond le
  nom d'une chose avec le lieu où l'app est servie, et l'adresse prévue de l'app a déjà changé une fois
  (`docs/archive/jalon-10-prep.md`) ; le jour où le domaine n'est plus renouvelé, le nom appartient à un autre.
- `urn:` : sans lieu, mais un espace de noms se dépose (RFC 8141). `urn:fxmily:` n'est déposé par personne, donc n'est
  contrôlé par personne, et `urn:uuid:` ne porte rien derrière son identifiant.
- `tag:` (RFC 4151), retenue : une IRI complète, faite d'un domaine tenu à une date et d'un nom libre. Le couple domaine et
  date reste à nous pour toujours, même si le domaine ou l'hébergeur change ; rien à déposer, rien à servir. Une page à
  ouvrir, si elle existe un jour, se donne à côté du nom (`moreInfo` d'une activité xAPI).

### Les adresses des contenus

| Adresse                         | Ce qu'elle nomme                                                               | Colonne              |
| ------------------------------- | ------------------------------------------------------------------------------ | -------------------- |
| `unite/<unit_key>`              | une étape, une vidéo, une carte, un retour de séance, un compte rendu vu       | `unit_key`           |
| `question/<module>/<item_id>`   | une question à choix ; `<module>` est le début de `notion_id`, avant son point | `item_id`            |
| `question-libre/<question_key>` | une question à réponse écrite                                                  | `question_key`       |
| `notion/<notion_id>`            | une notion                                                                     | `notion_id`          |
| `objectif/<objectif_id>`        | un objectif                                                                    | `objectif_id`        |
| `serie/<series_id>`             | un envoi : un test, une question de vidéo, une révision                        | `series_id`          |
| `choix/<champ>`                 | un de ses choix                                                                | `payload.champ`      |
| `accord/testeur`                | l'accord d'un testeur : une seule adresse                                      | aucune               |
| `grille/<instrument_version>`   | la grille d'un scellé                                                          | `instrument_version` |
| `exercice/<exercise_ref>`       | l'exercice d'un scellé, quand la ligne le nomme                                | `exercise_ref`       |
| `paquet/<packet_id>`            | un paquet de l'accompagnement                                                  | `packet_id`          |
| `gain/<cle>`                    | un palier, un niveau ou un badge de « Tes maîtrises »                          | `cle`                |
| `texte-ecrit/<free_answer_id>`  | un texte écrit du membre, quand Eliott et lui en parlent                       | `free_answer_id`     |
| `marche/<paire>`                | le marché où il a laissé passer un trade                                       | `paire`              |

- Un `item_id` est unique dans son module, ses trois banques comprises (le test, les questions de vidéo, la réserve de
  cas) : le chargeur refuse un double dans une banque (`id-en-double`) et un même identifiant dans deux banques d'un
  module (`id-dans-deux-banques`). Le module entre
  donc dans l'adresse, la banque non.
- Le genre `ecran` des traces porte dans `unit_key` l'étape du test, ou `<module>.revision`, qui n'est pas une étape : une
  révision ouverte, au module de sa question.
- Le genre `reponse` des traces porte dans `unit_key` la question : son objet est `question/...` quand `notions` est
  rempli, sinon `question-libre/...`, jamais `unite/...` (sa case Objet le dit).
- `erreur_expliquee` désigne la déclaration de la réponse expliquée (son identifiant est `attempt_key`), sans adresse.
- Un `item_id` n'est jamais repris pour une autre question, même une fois la sienne retirée : une question refaite prend
  un identifiant neuf, l'ancien reste à la question retirée. Le chargeur le tient quand on lui donne le journal des
  chargements (`chargeur.mjs --chargements <copie du journal>`) : il relit dans git les questions de chaque commit chargé en
  production (une ligne d'une autre base n'a servi personne, elle ne compte pas) et
  refuse un nom retiré qui revient avec un autre énoncé ou d'autres options (`nom-de-question-repris`). Une question en service
  se corrige sous son nom. Sans ce journal, `--sql` écrit que les noms ne sont pas jugés.
- La même règle vaut pour `question_key`, `notion_id`, `objectif_id` et la carte d'un `unit_key` : un nom retiré ne désigne
  plus jamais autre chose.

### Les extensions

Le nom d'une extension se calcule : `ext/<table>/<colonne>`, et pour un champ d'une charge JSON,
`ext/<table>/<colonne>/<champ>`. La table y est parce que deux tables portent un même nom de colonne pour deux choses
(`payload`, `deroule`). Une heure du serveur que la norme range dans `stored` part aussi sous son extension : `stored` est
posé par le logiciel qui reçoit. Les noms d'aujourd'hui :

- `ext/learning_events/payload`, `ext/learning_events/recorded_at`, `ext/learning_events/schema_version`
- `ext/learning_traces/visite`, `ext/learning_traces/payload`, `ext/learning_traces/recorded_at`, `ext/learning_traces/schema_version`, `ext/learning_traces/appareil`
- `ext/learning_quiz_attempts/binaire`, `ext/learning_quiz_attempts/contexte_neuf`, `ext/learning_quiz_attempts/ordre`, `ext/learning_quiz_attempts/presented_at`, `ext/learning_quiz_attempts/deroule`, `ext/learning_quiz_attempts/certitude`, `ext/learning_quiz_attempts/piege`
- `ext/formation_free_answers/moment`, `ext/formation_free_answers/deroule`, `ext/formation_free_answers/presented_at`, `ext/formation_free_answers/updated_at`
- `ext/formation_deliveries/event`, `ext/formation_deliveries/packet`
- `ext/training_ex_antes/rubrics`

Pour une vidéo, les extensions du profil vidéo de xAPI (v1.0.3) passent avant les nôtres :

| Extension du profil vidéo | Ce qui la remplit (genre `video`)                                              |
| ------------------------- | ------------------------------------------------------------------------------ |
| `session-id`              | `visite`                                                                       |
| `played-segments`         | `payload.plages`                                                               |
| `length`                  | `payload.dureeSec` (le lecteur), ou la durée du tableau plus bas (le parcours) |
| `progress`                | `payload.plages` rapportées à la durée                                         |

### Nos deux verbes

Les autres verbes du point 10 sont ceux de la norme. Ces deux gestes n'en ont pas d'assez juste :

| Verbe                       | Définition                                                                                          |
| --------------------------- | --------------------------------------------------------------------------------------------------- |
| `verbe/preference-modifiee` | Le membre a changé un de ses choix dans la formation : l'objet est le choix, le résultat sa valeur. |
| `verbe/accord-testeur`      | Le titulaire d'un compte de test a accepté d'essayer la formation avant son ouverture.              |

### Les heures

Toutes les heures de ces tables sont en UTC. Les colonnes sont des `TIMESTAMP(3)` sans fuseau : rien dans la ligne ne le
redit, c'est cette règle qui le dit. Une heure convertie s'écrit donc avec `Z`. Deux colonnes ne gardent qu'un jour, celui de
Paris : `formation_refus.jour` et `formation_erreurs_appareil.jour`.

- L'heure reçue du navigateur porte son décalage ou `Z` ; une heure sans fuseau est refusée (`EvenementSchema`,
  `TraceSchema`). Elle devient un instant, rangé en UTC par le client de la base.
- L'heure que la base pose elle-même (`loaded_at` et `retired_at` des contenus, `maj_le` à la purge d'un compte de test, un
  défaut de colonne) suit le fuseau de la base : en production elle n'en a pas d'autre qu'UTC, et le réglage de production
  ne doit jamais en poser un. La base locale de développement, elle, est à l'heure de Paris : les heures qu'elle pose
  elle-même (`loaded_at`, `maj_le`, un défaut de colonne que le client ne remplit pas) n'y font pas foi.
- Une exception, qui n'est pas une heure : `formation_erreurs_appareil.jour` est un jour, celui de Paris.

### La durée de chaque vidéo

L'empreinte d'une vidéo (point 2) ne se relit pas. Sa durée se lit ici, et dans chaque trace de vidéo
(`payload.dureeSec`, celle que le lecteur annonce). Une durée corrigée ajoute une ligne, l'ancienne reste : une empreinte
gardée dans une trace doit toujours retrouver la sienne (sha256 de `<vidéo>:<durée>`).

| Clé                                    | Vidéo (Vimeo) | Durée en secondes |
| -------------------------------------- | ------------- | ----------------- |
| `independance-education.video.1`       | 1224381885    | 1132              |
| `parametres-tradingview.video.1`       | 1224254123    | 2258              |
| `prop-firms.video.1`                   | 1136399814    | 1434              |
| `comprehension-de-marche.video.1`      | 1224034094    | 4023              |
| `comprehension-de-marche.video.2`      | 1217738742    | 1497              |
| `comprehension-de-marche.video.3`      | 1224410356    | 2732              |
| `analyse-technique-et-gestion.video.1` | 1215237065    | 2664              |
| `analyse-technique-et-gestion.video.2` | 1215237066    | 904               |
| `analyse-technique-et-gestion.video.3` | 1224412609    | 2894              |
| `analyse-technique-et-gestion.video.4` | 1215581743    | 3406              |

### Un genre réservé : « compte rendu vu »

Un compte rendu montré à un membre ne prouve son effet que si l'on sait quand il a été ouvert et combien de temps. Aucun
écran de compte rendu n'existe à l'ouverture : rien n'est écrit, la base refuse ce genre, seul son nom est pris.

- Le nom : `compte-rendu-vu`, un genre de `learning_traces`, jamais du journal. Il y suit la règle des autres traces : rien
  sans son accord du suivi, lu sous le verrou du membre, et tout s'efface quand il le retire.
- Sa ligne : `occurred_at` dit quand ; `payload.visibleMs` dit combien de temps, comme pour une carte. Seuls son nom et sa
  place sont pris : ce que nomme son `unit_key` est laissé au lot de l'écran (un module, une semaine, tout le parcours),
  sans le verbe dans la clé, et jamais `<module>.compte-rendu`, qui est déjà l'étape où il DÉPOSE le sien.
- Le changement qui dessinera le premier écran l'ajoute à `TRACE_KINDS`, à `TraceSchema` et à la contrainte de la colonne `kind`.
