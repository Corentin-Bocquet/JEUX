// Mots interdits : 300 cartes. Ligne : mot à faire deviner | 5 mots interdits | indice du robot (sans aucun mot interdit)
const RAW = `
chat|miauler,souris,félin,moustaches,ronronner|Petit animal de compagnie qui adore chasser les rongeurs et dormir au soleil
chien|aboyer,niche,os,toutou,laisse|Compagnon fidèle qui remue la queue quand tu rentres
cheval|galop,selle,équitation,sabot,poney|Grand animal qu'on monte au manège ou au ranch
vache|lait,meuh,ferme,taureau,pis|Ruminant noir et blanc qui broute dans les prés normands
cochon|porc,rose,jambon,groin,truie|Animal de ferme qui se roule dans la boue
lapin|carotte,oreilles,terrier,garenne,clapier|Petit animal aux longues pattes arrière qui saute et grignote
éléphant|trompe,défenses,ivoire,Afrique,gros|Énorme mammifère gris aux grandes oreilles
girafe|cou,tacheté,savane,long,haute|Animal le plus grand du monde, il mange les feuilles des arbres
lion|roi,crinière,savane,rugir,fauve|Grand félin d'Afrique dont le mâle a une grosse touffe de poils autour de la tête
singe|banane,primate,grimper,gorille,macaque|Animal qui se balance de branche en branche et ressemble un peu à nous
serpent|venin,ramper,vipère,reptile,siffler|Animal sans pattes, très long, qui avance en ondulant
requin|dents,mer,aileron,poisson,dangereux|Prédateur des océans qu'on reconnaît à la forme qui dépasse de l'eau
dauphin|mer,intelligent,sauter,mammifère,Flipper|Animal marin joueur et très malin qui fait des acrobaties
pingouin|banquise,noir,blanc,oiseau,glace|Animal en habit de soirée qui se dandine dans les régions polaires
abeille|miel,ruche,piquer,insecte,pollen|Petite ouvrière rayée qui butine les fleurs
papillon|ailes,chenille,voler,fleur,couleurs|Insecte multicolore qui se pose sur les plantes au printemps
araignée|toile,pattes,insecte,huit,tisser|Petite bête qui attrape les mouches dans un piège de fils
escargot|coquille,lent,bave,limace,cornes|Petit animal qui porte sa maison sur le dos
grenouille|sauter,mare,crapaud,verte,coasser|Petit animal qui vit près de l'étang et attrape les mouches avec sa langue
hibou|nuit,chouette,oiseau,yeux,hululer|Rapace nocturne aux aigrettes sur la tête, qui fait « hou hou »
poule|œuf,coq,poussin,ferme,picorer|Volatile de basse-cour qui pond chaque matin
canard|coin,mare,plumes,bec,palmes|Oiseau d'eau qu'on nourrit avec du pain au bord de l'étang
loup|meute,hurler,lune,chien,garou|Animal sauvage du Petit Chaperon rouge, qui chasse en groupe
ours|miel,brun,polaire,hiberner,peluche|Gros animal poilu qui dort tout l'hiver dans sa tanière
tortue|carapace,lente,lièvre,reptile,ninja|Animal à la maison sur le dos qui gagne une course célèbre dans la fable
crocodile|alligator,dents,reptile,marais,larmes|Gros animal aux mâchoires puissantes qui guette dans le Nil
souris|chat,fromage,rongeur,petite,ordinateur|Bestiole grise qui adore le gruyère et fuit le matou
pomme|fruit,arbre,rouge,croquer,tarte|Blanche-Neige en a mangé une empoisonnée
banane|jaune,singe,fruit,éplucher,peau|Longue et courbée, les gorilles l'adorent
fraise|rouge,fruit,chantilly,tarte,été|Petite baie parsemée de graines qu'on cueille au printemps
citron|jaune,acide,agrume,jus,pressé|Il fait grimacer quand on le goûte
orange|fruit,agrume,jus,couleur,vitamine|On la presse le matin pour remplir son verre
tomate|rouge,ketchup,salade,légume,fruit|Elle sert à faire la sauce des pâtes et de la pizza
carotte|orange,lapin,légume,râper,vue|Racine que croque Bugs Bunny
pizza|Italie,fromage,four,tomate,part|Galette ronde garnie de mozzarella, née à Naples
frites|pomme,terre,huile,friteuse,belge|Bâtonnets dorés et croustillants qu'on mange avec du ketchup
chocolat|cacao,noir,lait,tablette,sucre|Douceur brune qu'on offre à Pâques
gâteau|anniversaire,bougies,dessert,pâtisserie,cuire|On souffle dessus quand on a un an de plus
pain|boulangerie,baguette,farine,mie,croûte|Aliment de base qu'on achète tous les matins chez l'artisan du coin
fromage|lait,camembert,trou,vache,gruyère|Spécialité française dont il existe des centaines de sortes
crêpe|Chandeleur,poêle,pâte,sucre,galette|On la fait sauter en février avec une pièce dans la main
glace|froid,cornet,boule,vanille,sorbet|Dessert qu'on lèche en été, au chocolat ou à la fraise
bonbon|sucre,friandise,caramel,dents,sucette|Petite sucrerie qu'on achète au détail
soupe|potage,légumes,cuillère,bol,chaude|Plat liquide qu'on mange l'hiver
café|tasse,noir,expresso,boire,matin|Boisson chaude qui réveille
thé|tasse,boisson,infusion,anglais,feuilles|Les Britanniques en boivent à cinq heures avec un nuage de lait
lait|vache,blanc,boire,biberon,crème|Boisson blanche du petit-déjeuner
œuf|poule,coquille,jaune,blanc,omelette|Le volatile de la basse-cour le pond, et on le cherche à Pâques
pâtes|spaghetti,Italie,sauce,cuire,nouilles|Aliment italien qu'on cuit dans l'eau bouillante
hamburger|pain,steak,fast-food,frites,américain|Sandwich rond avec de la viande hachée, typique des restos rapides
miel|abeille,ruche,sucré,pot,jaune|Douceur dorée fabriquée par des insectes à partir des fleurs
sel|poivre,salé,mer,assaisonner,blanc|Petits cristaux qu'on met sur les frites ou sur les routes en hiver
soleil|chaud,lumière,étoile,jour,été|Astre qui nous éclaire et nous chauffe dans la journée
lune|nuit,croissant,pleine,astronaute,satellite|Astre qui change de forme au fil du mois, où Neil Armstrong a marché
étoile|ciel,nuit,briller,filante,constellation|Point lumineux qui scintille là-haut, comme le Soleil
pluie|eau,nuage,parapluie,mouillé,goutte|Ce qui tombe du ciel quand il fait gris et qu'on sort le ciré
neige|blanc,froid,flocon,hiver,ski|Elle tient au sol en janvier et permet de faire des bonshommes
orage|éclair,tonnerre,pluie,foudre,nuage|Mauvais temps avec du bruit et des flashs dans le ciel
arc-en-ciel|couleurs,pluie,soleil,sept,ciel|Phénomène coloré qui apparaît après une averse ensoleillée
vent|souffler,tempête,air,éolienne,rafale|Il fait voler les feuilles et tourner les moulins
nuage|ciel,blanc,pluie,gris,cumulus|Amas de vapeur qui flotte là-haut
mer|océan,plage,vague,sel,eau|Grande étendue salée où l'on se baigne en vacances
montagne|sommet,ski,neige,alpinisme,haut|Relief très élevé qu'on escalade
forêt|arbres,bois,feuilles,champignons,sapin|Endroit plein de chênes et de pins où l'on se promène
plage|sable,mer,soleil,serviette,vacances|Endroit où l'on bronze au bord de l'eau
île|mer,océan,déserte,entourée,pirate|Terre au milieu de l'eau, comme la Corse
volcan|lave,éruption,cratère,feu,montagne|Il crache du magma brûlant, comme le Vésuve ou l'Etna
désert|sable,chaud,dune,chameau,Sahara|Région très sèche où il ne pleut presque jamais
rivière|eau,fleuve,courant,berge,pont|La Marne ou l'Oise, par exemple
cascade|eau,chute,tomber,rocher,rivière|Endroit où un torrent dégringole de haut
arbre|feuilles,tronc,branches,racines,bois|Grand végétal comme le chêne ou le pommier
fleur|pétales,rose,jardin,bouquet,tige|Les abeilles la butinent, et on en offre à la fête des mères
rose|fleur,épines,rouge,amour,parfum|On l'offre à la Saint-Valentin, elle pique
herbe|vert,pelouse,tondre,gazon,pré|Ce qui pousse au jardin et qu'on tond le dimanche
école|élève,maître,classe,cartable,apprendre|Lieu où vont les enfants pour étudier
professeur|élève,classe,enseigner,maître,cours|Personne qui fait la leçon à l'école
cahier|écrire,pages,école,stylo,carreaux|On y écrit ses leçons en classe
crayon|dessiner,mine,papier,gomme,tailler|Petit bâton de bois pour écrire ou colorier
livre|lire,pages,auteur,histoire,bibliothèque|Objet qu'on ouvre pour découvrir un roman
bibliothèque|livres,lire,emprunter,étagère,silence|Lieu calme où l'on va chercher des romans
ordinateur|écran,clavier,souris,internet,portable|Machine pour travailler, jouer ou surfer
téléphone|appeler,portable,sonner,numéro,smartphone|Appareil pour parler à quelqu'un qui est loin
télévision|écran,chaîne,programme,télécommande,regarder|Appareil du salon pour suivre les émissions
internet|web,site,ordinateur,réseau,connexion|Toile mondiale où l'on surfe
voiture|rouler,conduire,auto,roues,moteur|Véhicule qu'on conduit avec un permis
vélo|pédaler,roues,bicyclette,guidon,cycliste|Engin qu'on fait avancer avec les jambes, comme au Tour de France
avion|voler,aéroport,pilote,ailes,ciel|Engin qui transporte des passagers dans les airs
train|gare,rails,wagon,locomotive,TGV|Il circule sur des voies ferrées
bateau|mer,naviguer,voile,port,navire|Il flotte sur l'eau et transporte des passagers
bus|arrêt,transport,chauffeur,ticket,autobus|Gros véhicule en commun qui fait des haltes
moto|roues,casque,deux,motard,rouler|Engin avec un moteur, plus puissant qu'un scooter
fusée|espace,décoller,lune,astronaute,NASA|Engin qui part vers les étoiles en crachant du feu
hélicoptère|hélice,voler,pales,pilote,hélico|Engin qui vole avec un rotor sur le toit et peut faire du surplace
camion|routier,poids,lourd,livrer,remorque|Gros véhicule qui transporte des marchandises
maison|habiter,toit,murs,porte,logement|Bâtiment où l'on vit avec sa famille
château|roi,fort,tour,princesse,donjon|Grande demeure fortifiée du Moyen Âge
église|messe,clocher,prier,curé,cloches|Bâtiment religieux au centre du village
hôpital|médecin,malade,urgences,infirmière,soigner|Établissement où l'on va quand on est blessé
musée|tableaux,visiter,art,exposition,Louvre|Lieu où l'on admire des œuvres et des objets anciens
cinéma|film,écran,salle,popcorn,séance|Lieu obscur où l'on regarde les dernières sorties
restaurant|manger,serveur,menu,table,cuisinier|Endroit où l'on dîne sans faire la vaisselle
piscine|nager,eau,maillot,bassin,plonger|On y fait des longueurs
boulangerie|pain,baguette,croissant,boulanger,farine|Commerce où l'on achète ses chocolatines le matin
pharmacie|médicaments,ordonnance,croix,verte,pharmacien|Commerce où l'on achète des remèdes
supermarché|courses,caddie,magasin,caisse,acheter|Grande surface où l'on remplit son chariot
zoo|animaux,cage,visiter,lion,parc|Endroit où l'on observe des bêtes sauvages en captivité
cuisine|cuisiner,four,repas,recette,frigo|Pièce de la maison où l'on prépare à manger
chambre|lit,dormir,pièce,coucher,maison|Là où l'on fait de beaux rêves
lit|dormir,matelas,oreiller,couette,chambre|Meuble sur lequel on passe la nuit
chaise|asseoir,table,pieds,meuble,dossier|Siège à quatre pattes avec un appui pour le dos
table|manger,meuble,pieds,chaise,mettre|On y pose les assiettes au moment du repas
fenêtre|vitre,ouvrir,verre,rideau,regarder|Ouverture dans un mur pour laisser entrer la lumière
porte|ouvrir,fermer,clé,entrer,poignée|On l'ouvre pour passer d'une pièce à l'autre
clé|serrure,porte,ouvrir,trousseau,fermer|Petit objet en métal qu'on tourne pour déverrouiller
miroir|reflet,glace,regarder,salle,bain|Surface dans laquelle on voit son propre visage
parapluie|pluie,mouillé,ouvrir,ombrelle,averse|Objet qu'on ouvre au-dessus de sa tête quand il pleut
lunettes|yeux,voir,verres,soleil,opticien|On les pose sur le nez quand on est myope
montre|heure,poignet,temps,aiguilles,bracelet|Petit cadran qu'on porte sur soi
chapeau|tête,casquette,porter,bord,melon|Il protège du soleil, et le magicien en sort un lapin
chaussure|pied,lacet,basket,pointure,marcher|On l'enfile avant de sortir dehors, mocassin ou escarpin
chaussette|pied,laine,paire,trou,chaussure|On la perd souvent dans la machine à laver
pantalon|jambes,jean,vêtement,porter,ceinture|Habit qui couvre les deux cuisses et les mollets
robe|fille,vêtement,mariée,porter,jupe|Tenue d'une seule pièce des dames
manteau|froid,hiver,veste,porter,chaud|Vêtement épais qu'on met par-dessus pour sortir quand il gèle
écharpe|cou,froid,laine,hiver,foulard|Long tissu qu'on enroule autour de la gorge
gant|main,doigts,froid,boxe,paire|On l'enfile sur chaque paume en hiver
sac|porter,main,dos,cartable,affaires|Objet dans lequel on range ce qu'on emporte
argent|euro,payer,billet,pièce,riche|Ce qu'on donne au commerçant pour acheter
cadeau|offrir,anniversaire,paquet,Noël,surprise|On le reçoit emballé et on le déballe avec joie
anniversaire|gâteau,bougies,âge,fête,naissance|On le célèbre chaque année le jour où l'on est né
Noël|sapin,cadeaux,décembre,père,réveillon|Fête où l'on ouvre ses paquets au pied du conifère décoré
mariage|mariés,robe,alliance,église,mairie|Cérémonie où deux amoureux se disent oui
vacances|été,partir,repos,école,voyage|Période où l'on ne travaille pas et où l'on part souvent
voyage|partir,valise,pays,vacances,avion|Déplacement lointain pour découvrir le monde
valise|bagage,voyage,vêtements,roulettes,partir|On la remplit d'habits avant le départ
musique|chanson,écouter,instrument,note,mélodie|Art des sons qu'on joue au conservatoire
guitare|cordes,instrument,jouer,électrique,musique|On la gratte autour d'un feu de camp
piano|touches,noir,blanc,instrument,clavier|Grand meuble musical de Chopin, à queue ou droit
batterie|tambour,baguettes,musique,charge,rythme|Instrument à percussions avec des cymbales
chanteur|chanter,voix,micro,concert,chanson|Artiste qui interprète des tubes sur scène
danse|danser,musique,pas,ballet,valse|Mouvement du corps en rythme
football|ballon,but,match,joueur,équipe|Sport le plus populaire du monde, à onze contre onze
tennis|raquette,balle,filet,court,Roland-Garros|Sport joué sur terre battue ou gazon
natation|nager,piscine,eau,crawl,brasse|Sport qu'on pratique dans un bassin
ski|neige,montagne,piste,descente,hiver|Sport de glisse sur les pentes enneigées
rugby|ballon,ovale,mêlée,essai,plaquer|Sport où l'on se fait des passes en arrière
basket|panier,ballon,NBA,dribbler,grand|Sport où l'on vise un cercle accroché en hauteur
judo|kimono,ceinture,tatami,combat,prise|Art martial japonais pratiqué sur un tapis
boxe|gants,ring,frapper,combat,poing|Sport olympique où deux athlètes s'affrontent avec des mitaines rembourrées
course|courir,vitesse,arrivée,sprint,marathon|Épreuve où l'on doit aller le plus vite possible
cirque|clown,chapiteau,acrobate,piste,jongleur|Spectacle sous une grande tente avec des artistes et des animaux
clown|nez,rouge,rire,cirque,maquillage|Artiste farceur au chapiteau, avec ses grosses chaussures
magicien|tour,chapeau,lapin,baguette,magie|Artiste qui fait apparaître et disparaître des objets
pirate|bateau,trésor,crochet,perroquet,bandeau|Bandit des mers avec une jambe de bois
princesse|roi,château,couronne,prince,reine|Fille d'un monarque dans les contes
fantôme|drap,peur,hanter,esprit,château|Il fait « hou hou » la nuit dans les vieux manoirs
sorcière|balai,chapeau,magie,potion,nez|Femme des contes au chaudron qui vole la nuit d'Halloween
dragon|feu,cracher,ailes,chevalier,monstre|Créature légendaire qui souffle des flammes
robot|machine,métal,automatique,android,intelligence|Personnage mécanique de science-fiction comme R2-D2
docteur|médecin,malade,soigner,ordonnance,hôpital|Personne qu'on va voir quand on tousse et qu'on a de la fièvre
pompier|feu,caserne,camion,incendie,sirène|Héros en uniforme qui éteint les flammes
policier|police,voleur,arrêter,uniforme,commissariat|Agent qui fait respecter la loi
facteur|lettre,courrier,poste,boîte,colis|Il distribue les enveloppes chaque matin
boulanger|pain,baguette,farine,four,boulangerie|Artisan qui pétrit la pâte la nuit
cuisinier|cuisine,chef,recette,restaurant,plat|Professionnel qui prépare les repas
coiffeur|cheveux,couper,ciseaux,salon,brushing|Artisan qui s'occupe de ta tignasse
dentiste|dents,carie,bouche,soigner,fraise|Spécialiste qu'on va voir quand on a mal à une molaire
pilote|avion,voler,cockpit,commandant,course|Personne aux manettes d'un appareil volant
astronaute|espace,fusée,lune,combinaison,cosmonaute|Personne qui part en mission dans la station spatiale
agriculteur|ferme,champ,tracteur,paysan,récolte|Personne qui cultive la terre
peintre|tableau,pinceau,peindre,toile,artiste|Monet ou Van Gogh, avec leur palette
roi|reine,couronne,château,trône,royaume|Monarque qui règne sur son pays
bébé|enfant,pleurer,couche,biberon,naître|Tout-petit qui ne parle pas encore et dort beaucoup
famille|parents,enfants,frère,sœur,maison|Papa, maman et leurs petits
ami|copain,amitié,camarade,pote,proche|Personne que l'on aime bien et avec qui l'on s'amuse
amour|aimer,cœur,amoureux,sentiment,couple|Ce qu'on ressent quand on a un coup de foudre
rire|drôle,blague,sourire,humour,amuser|Ce qu'on fait quand quelque chose est très comique
peur|effrayer,frisson,horreur,crier,cauchemar|Sentiment qu'on ressent devant un film d'épouvante
sommeil|dormir,nuit,lit,fatigue,rêve|Besoin de fermer les yeux pour se reposer
rêve|dormir,nuit,cauchemar,songe,imaginer|Images qu'on voit en dormant
fatigue|dormir,épuisé,repos,bâiller,sommeil|État où l'on a envie de se coucher
faim|manger,ventre,affamé,repas,nourriture|Sensation qu'on a quand l'estomac crie famine
soif|boire,eau,gorge,sec,désert|Envie d'un grand verre après le sport
froid|hiver,glacé,chaud,température,frissonner|Ce qu'on ressent quand le thermomètre descend
chaud|chaleur,soleil,été,froid,brûlant|Ce qu'on ressent quand il fait trente degrés
été|saison,chaud,vacances,soleil,juillet|Période de l'année entre le printemps et l'automne
hiver|saison,froid,neige,décembre,Noël|Période la plus fraîche de l'année
printemps|saison,fleurs,avril,mars,beau|Période où la nature se réveille
automne|saison,feuilles,tomber,septembre,octobre|Période où la nature roussit, à la rentrée
matin|réveil,lever,jour,petit-déjeuner,soleil|Début de la journée
nuit|dormir,noir,lune,étoiles,soir|Moment où il fait sombre et où l'on dort
semaine|jours,lundi,dimanche,sept,week-end|Durée entre deux samedis
heure|minute,horloge,temps,montre,soixante|Durée qu'on compte de une à vingt-quatre sur le cadran
horloge|heure,aiguilles,pendule,temps,tic-tac|Grand objet accroché au mur avec un cadran et un balancier
calendrier|date,jours,mois,année,agenda|Grand tableau mural avec les fêtes et les saints
photo|appareil,image,selfie,photographier,album|Souvenir pris avec un smartphone
dessin|dessiner,crayon,papier,feutre,artiste|Image faite à la main sur une feuille
tableau|peinture,cadre,mur,musée,toile|Œuvre peinte exposée au Louvre
film|cinéma,acteur,écran,réalisateur,regarder|Œuvre qu'on va voir dans une salle obscure
chanson|chanter,musique,paroles,refrain,chanteur|Air qu'on fredonne sous la douche
histoire|raconter,conte,passé,livre,récit|Ce qu'on lit aux enfants avant de dormir
jeu|jouer,partie,règles,gagner,société|Activité amusante qu'on fait en famille le dimanche
ballon|balle,rond,gonfler,football,jouer|Objet qu'on tape avec le pied au foot
poupée|jouet,fille,jouer,barbie,peluche|Petite figurine qui ressemble à un humain, pour les enfants
puzzle|pièces,assembler,image,emboîter,jeu|Dessin découpé en morceaux à reconstituer
cartes|jeu,as,roi,belote,mélanger|Paquet de 52 qu'on distribue pour jouer
échecs|roi,reine,pion,plateau,cavalier|Jeu de stratégie en noir et blanc avec des fous et des tours
dés|lancer,six,faces,hasard,jeu|Petits cubes à points qu'on jette sur la table
téléphérique|cabine,câble,montagne,monter,ski|Engin suspendu qui hisse les skieurs vers les cimes
tente|camping,dormir,piquets,toile,sac|Abri qu'on monte pour camper
camping|tente,caravane,vacances,dormir,nature|Séjour au grand air sous la toile
feu|flammes,brûler,chaud,pompier,bois|Il crépite dans la cheminée
eau|boire,liquide,robinet,mer,pluie|Ce qui coule de la cascade
terre|planète,sol,monde,globe,ronde|Troisième astre du système solaire, notre maison
ciel|bleu,nuages,haut,étoiles,soleil|Ce qu'on voit quand on lève la tête dehors
planète|Terre,Mars,soleil,espace,système|Astre qui tourne autour d'une étoile
dinosaure|préhistoire,disparu,fossile,T-rex,géant|Reptile énorme comme le tricératops
licorne|corne,cheval,arc-en-ciel,magique,blanche|Animal fabuleux avec une pointe sur le front
sirène|mer,queue,poisson,chanter,Ariel|Créature des légendes moitié femme
vampire|sang,dents,Dracula,chauve-souris,cercueil|Créature de la nuit qui craint l'ail
zombie|mort,vivant,marcher,cerveau,film|Il avance lentement, les bras tendus
super-héros|pouvoir,cape,sauver,Superman,héros|Personnage aux superpouvoirs qui protège la ville
trésor|pirate,coffre,or,carte,chercher|Pièces d'or cachées sur une île
couronne|roi,reine,tête,or,bijoux|Objet en or que portent les monarques
épée|chevalier,lame,arme,combat,sabre|Ce que les mousquetaires portent à la ceinture
chevalier|armure,épée,cheval,château,Moyen Âge|Guerrier qui sert son roi
bougie|flamme,cire,allumer,gâteau,mèche|On la souffle pour son anniversaire
lampe|lumière,ampoule,allumer,éclairer,chevet|Objet posé sur la table de nuit pour lire
ampoule|lumière,lampe,électricité,allumer,idée|Petite boule de verre qui éclaire
réfrigérateur|frigo,froid,cuisine,aliments,congélateur|Appareil qui garde le beurre et les yaourts au frais
four|cuire,cuisine,gâteau,chaud,micro-ondes|Appareil où l'on cuit les gratins
machine à laver|linge,laver,vêtements,lessive,essorage|Appareil qui nettoie les habits
aspirateur|ménage,poussière,aspirer,sol,tapis|Appareil bruyant qui avale les miettes
savon|laver,mains,mousse,douche,propre|Petit pain parfumé qui fait des bulles sous l'eau
dentifrice|dents,brosse,tube,brosser,bouche|Pâte à la menthe qu'on met le soir avant de se coucher
douche|eau,laver,salle,bain,savon|On s'y lave debout sous un jet
serviette|essuyer,bain,sécher,plage,tissu|Linge éponge qu'on emporte au bord de la mer
brosse à dents|dents,dentifrice,brosser,bouche,poils|Petit outil pour se nettoyer le sourire
ciseaux|couper,papier,lames,coiffeur,découper|Outil à deux branches qu'on utilise en bricolage scolaire
marteau|clou,taper,outil,bricoler,frapper|On s'en sert pour enfoncer les pointes
échelle|monter,barreaux,grimper,escabeau,haut|Objet pour atteindre le toit
jardin|fleurs,potager,herbe,arroser,plantes|Espace vert derrière la maison
plombier|tuyau,fuite,eau,robinet,réparer|Artisan qu'on appelle quand l'évier déborde
électricien|électricité,courant,fil,prise,lumière|Artisan qui installe les interrupteurs et les câbles
mécanicien|voiture,garage,réparer,moteur,panne|Personne qui remet les autos en état
vétérinaire|animaux,soigner,chien,chat,docteur|Médecin des bêtes
journaliste|journal,article,information,reporter,télé|Personne qui écrit ou présente les nouvelles
avocat|tribunal,défendre,juge,procès,fruit|Il plaide pour les accusés
juge|tribunal,justice,procès,condamner,marteau|Personne qui rend son verdict
président|élection,pays,république,chef,Élysée|Il dirige la France pendant cinq ans
village|maisons,petit,campagne,église,habitants|Commune rurale avec son clocher
ville|grande,habitants,immeubles,rues,capitale|Agglomération comme Lyon ou Marseille
Paris|capitale,France,tour,Eiffel,Seine|La ville de Notre-Dame
pont|traverser,rivière,fleuve,passer,arche|Ouvrage pour franchir un cours d'eau
route|voiture,rouler,chemin,autoroute,goudron|Voie où roulent les autos
feu rouge|feu,rouge,vert,orange,carrefour|Signal lumineux qui dit stop aux voitures
parking|garer,voiture,place,stationner,payant|Endroit où l'on gare son auto
aéroport|avion,vol,décoller,piste,terminal|Lieu d'où l'on s'envole en vacances
gare|train,quai,voyageurs,billet,SNCF|Lieu d'où partent les TGV
hôtel|chambre,dormir,nuit,réception,vacances|Établissement où l'on dort en voyage
tour Eiffel|Paris,fer,monument,Gustave,tour|Grand édifice parisien en métal
pyramide|Égypte,pharaon,triangle,tombeau,désert|Monument égyptien de Gizeh
statue|sculpture,pierre,bronze,monument,figure|Œuvre en marbre sur une place
drapeau|pays,couleurs,bleu,hymne,flotter|Emblème en tissu d'une nation
carte|plan,géographie,pays,routière,jeu|On la déplie en voyage pour trouver son chemin
boussole|nord,aiguille,orientation,sud,direction|Objet aimanté qui guide les randonneurs
globe|Terre,monde,rond,planète,carte|Boule posée sur un bureau qui représente notre astre
dictionnaire|mots,définition,Larousse,livre,orthographe|Gros ouvrage où l'on vérifie le sens d'un terme
lettre|courrier,enveloppe,timbre,écrire,alphabet|On la poste pour donner des nouvelles
journal|presse,article,lire,quotidien,nouvelles|Papier imprimé chaque jour avec les informations
radio|écouter,musique,poste,ondes,station|Appareil pour suivre des émissions sans images
jeu vidéo|console,manette,écran,jouer,gamer|Divertissement électronique comme Mario
console|jeu,vidéo,manette,jouer,écran|Appareil branché à la télé pour s'amuser
casque|tête,protéger,moto,vélo,musique|On le porte sur le crâne au chantier
parachute|sauter,avion,ciel,toile,tomber|Grande voile qui ralentit la descente depuis les airs
sous-marin|mer,plonger,eau,bateau,profond|Engin qui navigue sous la surface de l'océan
tracteur|ferme,champ,agriculteur,labourer,véhicule|Engin agricole aux grosses roues
ambulance|hôpital,sirène,blessé,urgence,malade|Véhicule à gyrophare des secours
taxi|chauffeur,voiture,course,payer,compteur|Auto qu'on hèle dans la rue pour se faire conduire
métro|rame,sous-terrain,station,ligne,ticket|Train souterrain des grandes villes
trottinette|roues,guidon,pied,électrique,rouler|Engin de ville qu'on pousse d'une jambe
skateboard|planche,roulettes,skate,figure,rampe|Engin de glisse urbaine de Tony Hawk
patins à glace|patinoire,glisser,lames,hiver,patiner|Chaussures spéciales pour la piste gelée
bonhomme de neige|neige,carotte,boules,hiver,nez|Personnage blanc qu'on construit dans le jardin
sapin|Noël,arbre,épines,boules,décorer|Conifère qu'on met dans le salon en décembre
citrouille|Halloween,orange,courge,soupe,carrosse|Gros légume qu'on creuse pour faire une lanterne
Halloween|citrouille,bonbons,déguisement,peur,octobre|Fête du 31 où les enfants frappent aux portes pour des sucreries
Pâques|œufs,chocolat,cloches,lapin,avril|Fête du printemps où l'on cherche des friandises dans le jardin
carnaval|déguisement,masque,défilé,costume,char|Fête de mardi gras à Nice ou à Rio
déguisement|costume,carnaval,masque,déguiser,fête|Tenue qu'on enfile pour se transformer en quelqu'un d'autre
masque|visage,cacher,carnaval,déguisement,porter|Objet qu'on met sur la figure
cœur|amour,battre,sang,organe,rouge|Il bat dans la poitrine
cerveau|tête,penser,intelligence,neurones,organe|Ce qui commande tout le corps et réfléchit
main|doigts,bras,mains,toucher,poignet|Partie du corps qu'on lève en classe
pied|orteils,jambe,marcher,chaussure,talon|Partie du corps sur laquelle on se tient debout
dent|bouche,brosser,dentiste,mâcher,carie|Petit os blanc qui tombe chez les enfants, et la petite souris passe
cheveux|tête,coiffeur,poils,brosse,blonds|Ce qui pousse sur le crâne
yeux|voir,regarder,lunettes,visage,paupières|Organes de la vue
nez|sentir,odeur,visage,narines,moucher|Partie de la figure au milieu, avec deux trous
oreille|entendre,écouter,son,tête,sourd|On en a deux, de chaque côté du crâne, pour les sons
`.trim();

export const CARDS = RAW.split("\n").map((l) => {
  const [word, banned, clue] = l.split("|");
  return { word, banned: banned.split(","), clue };
});
