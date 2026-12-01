// Mimes : mots à mimer. Ligne : niveau (1 facile, 2 difficile) | mot | catégorie | indice 1 | indice 2
// Les indices servent au robot qui fait deviner par écrit : ils ne contiennent jamais le mot.
const RAW = `
1|chat|Animaux|Il ronronne sur le canapé|Il chasse les souris
1|chien|Animaux|Il remue la queue|Il aboie quand on sonne
1|lapin|Animaux|Il sautille avec de longues oreilles|Il adore les carottes
1|serpent|Animaux|Il rampe sans pattes|Il siffle et peut mordre
1|singe|Animaux|Il se gratte et grimpe aux arbres|Il adore les bananes
1|éléphant|Animaux|Il a une trompe|Il est gris et énorme
1|kangourou|Animaux|Il saute avec un bébé dans sa poche|Il vit en Australie
1|poule|Animaux|Elle picore et caquette|Elle pond le matin
1|pingouin|Animaux|Il se dandine sur la banquise|Il porte un habit noir et blanc
1|grenouille|Animaux|Elle saute près de la mare|Elle coasse
1|gorille|Animaux|Il se tape sur la poitrine|Le plus grand des grands singes
1|canard|Animaux|Il fait coin-coin|Il nage sur l'étang
1|crabe|Animaux|Il marche de côté|Il a des pinces
1|requin|Animaux|Son aileron dépasse de l'eau|Il fait peur aux nageurs
1|papillon|Animaux|Il bat des ailes de fleur en fleur|Avant, c'était une chenille
1|cheval|Animaux|Il galope et hennit|On le monte avec une selle
1|vache|Animaux|Elle rumine dans le pré|Elle fait meuh
1|araignée|Animaux|Elle tisse une toile|Elle a huit pattes
1|escargot|Animaux|Il avance très lentement|Il porte sa coquille
1|dinosaure|Animaux|Il a disparu il y a des millions d'années|Le T-rex en est un
1|pompier|Métiers|Il éteint le feu|Il monte à la grande échelle
1|dentiste|Métiers|Il regarde dans ta bouche|Il soigne les caries
1|coiffeur|Métiers|Il manie les ciseaux et le peigne|On va le voir pour une coupe
1|cuisinier|Métiers|Il porte une toque|Il prépare les plats au restaurant
1|policier|Métiers|Il siffle et fait la circulation|Il arrête les voleurs
1|photographe|Métiers|Il dit « souriez ! »|Il appuie sur le déclencheur
1|chef d'orchestre|Métiers|Il agite une baguette devant les musiciens|Il dirige le concert
1|serveur|Métiers|Il porte un plateau|Il prend ta commande au restaurant
1|pilote|Métiers|Il est aux commandes d'un avion|Il parle aux passagers
1|jardinier|Métiers|Il arrose et plante|Il tond la pelouse
1|médecin|Métiers|Il écoute ton cœur avec un stéthoscope|Il fait des ordonnances
1|magicien|Métiers|Il sort un lapin de son chapeau|Il fait des tours
1|clown|Métiers|Il a un nez rouge|Il fait rire au cirque
1|facteur|Métiers|Il distribue le courrier|Il met les lettres dans les boîtes
1|chanteur|Métiers|Il tient un micro|Il fait des concerts
1|football|Sports|On tape dans un ballon avec le pied|Onze joueurs par équipe
1|tennis|Sports|On frappe une balle avec une raquette|Roland-Garros
1|natation|Sports|On fait des longueurs dans le bassin|Crawl ou brasse
1|ski|Sports|On glisse sur la neige|On prend le télésiège
1|boxe|Sports|On met des gants et on monte sur le ring|Uppercut et crochet
1|basket|Sports|On dribble et on vise un panier|Sport de la NBA
1|vélo|Sports|On pédale|Deux roues et un guidon
1|golf|Sports|On tape une petite balle dans un trou|Il y a dix-huit trous
1|surf|Sports|On glisse sur les vagues|Avec une planche
1|danse|Sports|On bouge en rythme|Valse ou tango
1|bowling|Sports|On fait rouler une boule vers des quilles|Strike !
1|judo|Sports|Art martial en kimono|On fait tomber l'adversaire
1|tir à l'arc|Sports|On vise une cible avec des flèches|Comme Robin des Bois
1|haltérophilie|Sports|On soulève une barre très lourde|Des disques de chaque côté
1|dormir|Actions|On ferme les yeux dans son lit|Et on ronfle parfois
1|manger|Actions|On met la nourriture dans sa bouche|À table !
1|nager|Actions|On avance dans l'eau|On bouge les bras et les jambes
1|pleurer|Actions|Des larmes coulent|Quand on est triste
1|rire|Actions|On éclate de joie|Après une bonne blague
1|courir|Actions|On va très vite à pied|Comme au sprint
1|téléphoner|Actions|On compose un numéro|Allô ?
1|se brosser les dents|Actions|Le matin et le soir, dans la salle de bain|Avec du dentifrice
1|conduire|Actions|On tient un volant|On passe les vitesses
1|se laver les mains|Actions|Avec du savon sous le robinet|Avant de passer à table
1|éternuer|Actions|Atchoum !|Quand on a le rhume
1|bâiller|Actions|On ouvre grand la bouche|Quand on a sommeil
1|applaudir|Actions|On tape dans ses mains|À la fin du spectacle
1|se maquiller|Actions|Rouge à lèvres et mascara|Devant le miroir
1|lire|Actions|On tourne les pages|Un roman ou une bande dessinée
1|écrire|Actions|On tient un stylo|On fait des phrases sur une feuille
1|peindre|Actions|On tient un pinceau|On fait un tableau
1|tricoter|Actions|Avec deux aiguilles et de la laine|Mamie fait une écharpe
1|faire la vaisselle|Actions|On frotte les assiettes dans l'évier|Avec une éponge
1|repasser|Actions|On passe un fer chaud sur le linge|Sur une planche
1|guitare|Musique|On gratte des cordes|Instrument du rock
1|piano|Musique|On appuie sur des touches noires et blanches|Instrument de Chopin
1|batterie|Musique|On tape avec des baguettes|Caisse claire et cymbales
1|violon|Musique|On frotte un archet|Il se tient sous le menton
1|trompette|Musique|On souffle dedans avec trois pistons|Instrument cuivré du jazz
1|flûte|Musique|On souffle et on bouche des trous|Instrument en bois ou en métal
1|parapluie|Objets|On l'ouvre quand il pleut|Il se replie
1|brosse à dents|Objets|Avec du dentifrice|Dans la salle de bain
1|appareil photo|Objets|Clic, souriez !|On le colle à son œil
1|téléphone|Objets|Il sonne|On le porte à son oreille
1|ciseaux|Objets|Deux lames qui coupent|Pour découper du papier
1|marteau|Objets|On tape sur un clou|Outil du bricoleur
1|aspirateur|Objets|Il avale la poussière|Bruyant le samedi matin
1|balai|Objets|On le passe pour ramasser la poussière|Les sorcières volent dessus
1|ballon|Objets|On le gonfle|Il est rond et rebondit
1|cerf-volant|Objets|Il vole au bout d'une ficelle|On le lance à la plage quand il y a du vent
1|lunettes|Objets|On les pose sur le nez|Pour mieux voir
1|chapeau|Objets|Il se porte sur la tête|Le magicien en a un
1|avion|Transports|Il décolle de l'aéroport|Il a des ailes
1|voiture|Transports|On tient un volant|Quatre roues
1|train|Transports|Tchou tchou|Il roule sur des rails
1|moto|Transports|On tourne la poignée pour accélérer|Avec un casque
1|bateau|Transports|Il flotte sur l'eau|On rame ou on hisse la voile
1|fusée|Transports|Compte à rebours puis décollage|Elle va dans l'espace
1|hélicoptère|Transports|Ses pales tournent sur le toit|Il fait du surplace dans le ciel
1|cheval à bascule|Jouets|Il se balance d'avant en arrière|Jouet en bois pour les petits
1|yoyo|Jouets|Il monte et descend au bout d'un fil|Petit jouet rond
1|corde à sauter|Jouets|On bondit par-dessus en la faisant tourner|Dans la cour de récré
1|toboggan|Jouets|On glisse dessus|Au parc
1|balançoire|Jouets|On va d'avant en arrière, assis|Au parc, on pousse
1|bonhomme de neige|Hiver|On roule deux grosses boules blanches|Avec une carotte en guise de nez
1|Père Noël|Hiver|Il descend par la cheminée|Ho ho ho !
1|vampire|Monstres|Il a des canines pointues|Il dort dans un cercueil
1|zombie|Monstres|Il marche lentement, les bras tendus|Mort-vivant
1|fantôme|Monstres|Il fait « hou hou »|Il se cache sous un drap
1|sorcière|Monstres|Elle vole sur un balai|Elle prépare des potions
1|robot|Monstres|Il bouge de façon saccadée|Bip bip, je suis une machine
1|pirate|Personnages|Il a une jambe de bois et un bandeau sur l'œil|À l'abordage !
1|chevalier|Personnages|Il porte une armure|Il a une épée et un bouclier
1|super-héros|Personnages|Il a une cape et vole|Il sauve le monde
1|princesse|Personnages|Elle porte une couronne|Elle vit dans un château
1|astronaute|Personnages|Il flotte dans l'espace|Il porte une combinaison et un casque
2|tondeuse|Objets|Elle coupe l'herbe|On la pousse dans le jardin
2|parachute|Objets|Il s'ouvre dans le dos après le saut|Pour descendre en douceur
2|ventilateur|Objets|Ses pales tournent pour faire de l'air|Utile en été
2|machine à laver|Objets|Elle tourne et essore|Pour le linge sale
2|réveil|Objets|Il sonne le matin|On tape dessus pour l'arrêter
2|grille-pain|Objets|Les tartines sautent quand elles sont prêtes|Au petit-déjeuner
2|escalator|Objets|Un escalier qui bouge tout seul|Dans les grands magasins
2|ascenseur|Objets|On appuie sur un bouton pour monter les étages|Une cabine qui monte et descend
2|chewing-gum|Objets|On le mâche longtemps|On fait des bulles
2|ski nautique|Sports|On glisse sur l'eau tiré par un bateau|Il faut tenir la corde
2|escalade|Sports|On grimpe sur une paroi|Avec une corde et un baudrier
2|escrime|Sports|Touché ! avec un fleuret|On porte un masque grillagé
2|patinage artistique|Sports|On glisse et on tourne sur la glace|Avec des pirouettes
2|plongeon|Sports|On saute du grand tremplin|Dans la piscine, la tête la première
2|aviron|Sports|On rame à plusieurs en cadence|Sur une rivière
2|lancer de poids|Sports|On pousse une lourde boule depuis l'épaule|Épreuve d'athlétisme
2|saut à la perche|Sports|On court avec une longue barre puis on s'envole|Épreuve d'athlétisme
2|yoga|Sports|Postures et respiration calme|La posture du chien tête en bas
2|karaté|Sports|Coups de pied et ceinture noire|Art martial japonais
2|équitation|Sports|On monte à cheval|On saute des obstacles
2|mettre la table|Actions|On pose les assiettes et les couverts|Avant le repas
2|faire un gâteau|Actions|On mélange la farine, les œufs et le sucre|Puis on met au four
2|planter un clou|Actions|Avec un marteau|Pour accrocher un cadre
2|changer une couche|Actions|On s'occupe du bébé|Sur la table à langer
2|gonfler un ballon|Actions|On souffle fort dedans|Pour une fête d'anniversaire
2|se raser|Actions|Avec de la mousse et un rasoir|Devant le miroir, le matin
2|faire du lèche-vitrine|Actions|On se promène devant les magasins|On regarde sans acheter
2|attraper un poisson|Actions|Avec une canne et un hameçon|À la pêche
2|monter une tente|Actions|On plante les piquets|Au camping
2|faire du shopping|Actions|On essaie des habits en cabine|On achète avec sa carte
2|prendre un selfie|Actions|On tend le téléphone devant soi|Et on sourit
2|déballer un cadeau|Actions|On arrache le papier|Le jour de son anniversaire
2|jongler|Actions|On lance plusieurs balles en l'air|Sans les faire tomber
2|chef cuisinier|Métiers|Il goûte les sauces avec une cuillère|Il dirige une brigade
2|archéologue|Métiers|Il creuse le sol avec un pinceau|Il cherche des os et des poteries
2|plombier|Métiers|Il répare les fuites|Avec une clé à molette
2|mime|Métiers|Il fait semblant d'être enfermé dans une boîte invisible|Il ne parle jamais
2|chirurgien|Métiers|Il opère avec un bistouri|Au bloc opératoire
2|maître-nageur|Métiers|Il surveille la piscine|Il a un sifflet
2|DJ|Métiers|Il passe des disques en soirée|Un casque sur une oreille
2|statue|Personnages|On ne bouge plus du tout|Comme une sculpture sur une place
2|ninja|Personnages|Guerrier japonais tout en noir|Silencieux et rapide
2|momie|Monstres|Enveloppée de bandelettes|Elle sort d'un sarcophage
2|loup-garou|Monstres|Il se transforme les soirs de pleine lune|Il hurle
2|Tarzan|Personnages|Il crie en se balançant aux lianes|Il vit dans la jungle
2|Dark Vador|Personnages|Il respire très fort sous son casque noir|Je suis ton père
2|Spider-Man|Personnages|Il lance des toiles et grimpe aux murs|Super-héros de New York
2|King Kong|Personnages|Gorille géant qui escalade un gratte-ciel|À New York
2|Robin des Bois|Personnages|Il vole aux riches pour donner aux pauvres|Il tire à l'arc
2|Cendrillon|Personnages|Elle perd sa pantoufle à minuit|Son carrosse redevient une citrouille
2|Pinocchio|Personnages|Son nez s'allonge quand il ment|Pantin de bois
2|Titanic|Films|Un paquebot heurte un iceberg|Le roi du monde à la proue
2|Le Roi lion|Films|Un lionceau est présenté du haut d'un rocher|Hakuna matata
2|Les Dents de la mer|Films|Un énorme requin attaque une plage|Musique : tou-dum, tou-dum
2|La Reine des neiges|Films|Libérée, délivrée|Une souveraine aux pouvoirs glacés
2|Harry Potter|Films|Un jeune sorcier à lunettes|Poudlard
2|E.T.|Films|Un extraterrestre veut téléphoner maison|Il vole à vélo devant la lune
2|Star Wars|Films|Des sabres laser|Une galaxie lointaine, très lointaine
2|Rocky|Films|Un boxeur monte des marches en courant|Il s'entraîne en frappant de la viande
`.trim();

export const MOTS = RAW.split("\n").map((l) => {
  const [lv, word, cat, h1, h2] = l.split("|");
  return { lv: +lv, word, cat, hints: [h1, h2] };
});
