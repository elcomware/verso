import type { Article } from './articlePlan.ts'
import { makeBlock, type Block } from './articleText.ts'
import { makeBookCover, type BookCover } from './bookCover.ts'
import type { BookLayout, PrintBlock } from './bookDesign.ts'

type Starter = {
  category: 'guides' | 'policies' | 'editions'
  name: [string, string]
  color: string
  accent: string
  make: (draft: Article, fr: boolean) => Article
}

type Edition = {
  title: string
  subtitle: string
  author: string
  excerpt: string
  publisher: string
  blocks: Block[]
}

// Allocate blocks and cover data on selection. Each new draft is independently editable.
function starter(
  category: Starter['category'],
  name: Starter['name'],
  template: BookCover['template'],
  layout: Pick<BookLayout, 'style' | 'paper' | 'columns' | 'accent'>,
  compose: (t: (en: string, fr: string) => string) => Edition,
): Starter {
  const preview = makeBookCover(template)
  return {
    category, name,
    color: preview.front,
    accent: preview.accent,
    make(draft, fr) {
      const { title, subtitle, author, excerpt, publisher, blocks } = compose((en, french) => fr ? french : en)
      const cover = { ...makeBookCover(template), subtitle, publisher, blurb: excerpt }
      const size = layout.paper === 'A5' ? 15 : layout.style === 'journal' ? 19 : 17
      const typeset = blocks.map(b => {
        if (b.size) return b
        if (b.kind === 'paragraph') return { ...b, size, leading: 155 }
        if (b.kind === 'quote') return { ...b, size: size + 5, leading: 140 }
        return b
      })
      return {
        ...draft, kind: 'book', locale: fr ? 'fr' : 'en', title, excerpt, blocks: typeset,
        layout: { ...layout, author, toc: true, cover },
      }
    },
  }
}

const chapter = (text: string, part: PrintBlock['part'], accent: string): Block =>
  ({ ...makeBlock('h2'), text, print: { part, accent } })
const heading = (text: string, print: PrintBlock = {}): Block =>
  ({ ...makeBlock('h3'), text, print })
const body = (text: string, print?: PrintBlock): Block =>
  ({ ...makeBlock('paragraph'), text, ...(print && { print }) })
const note = (text: string, mark: PrintBlock['mark'], tone: Block['tone']): Block =>
  ({ ...makeBlock('callout'), text, tone, print: { role: 'inset', columns: 1, mark } })
const rule = (rule: PrintBlock['rule']): Block =>
  ({ ...makeBlock('divider'), print: { rule, columns: 1 } })
const grid = (cells: string[][], bookmark: string): Block =>
  ({ ...makeBlock('table'), cells, print: { columns: 1, bookmark } })
const quote = (text: string): Block =>
  ({ ...makeBlock('quote'), text, font: 'serif', print: { columns: 1 } })

function sample(text: string, ink: string): Block {
  return {
    ...makeBlock('paragraph'), text, rich: true, size: 26, leading: 125, align: 'center',
    runs: [{ from: 0, to: text.length, bold: true, ink }], print: { columns: 1 },
  }
}

export const bookStarters: Starter[] = [
  starter(
    'guides', ['Brand guide', 'Charte graphique'], 'folio',
    { style: 'modern', paper: 'A4', columns: 1, accent: '#203659' },
    t => ({
      title: t('Indigo Gate', 'Porte Indigo'),
      subtitle: t('An identity for a print workshop', 'Identité visuelle d’un atelier d’impression'),
      author: t('The workshop collective', 'Collectif de l’atelier'),
      publisher: t('Indigo Gate Press', 'Éditions Porte Indigo'),
      excerpt: t(
        'A curved doorway, two inks and a line of type connect our street sign to the smallest ticket we print.',
        'Une porte voûtée, deux encres et une ligne de texte relient notre enseigne au plus petit billet imprimé à l’atelier.',
      ),
      blocks: [
        chapter(t('At the door', 'Sur le seuil'), 'front', '#203659'),
        body(t(
          'You can spot the workshop from the bus. The brass arch above the door catches the afternoon sun. On paper, the same curve frames our name and leaves a little room for daylight.',
          'Depuis le bus, on repère l’atelier à son arche de laiton qui capte le soleil de l’après-midi. Sur le papier, la même courbe encadre notre nom et laisse passer un peu de lumière.',
        )),
        sample(t('Indigo Gate', 'Porte Indigo'), '#203659'),
        { ...body(t('POSTCARDS   ·   TICKETS   ·   SMALL EDITIONS', 'CARTES   ·   BILLETS   ·   PETITES SÉRIES')), align: 'center', font: 'mono', size: 14 },
        chapter(t('The signature', 'La signature'), 'body', '#203659'),
        heading(t('Clear space', 'Zone de protection'), { role: 'section', bookmark: t('Spacing', 'Espacement') }),
        body(t(
          'Use the height of the capital I as a unit. Leave one unit on each side and two above the arch. Align the left edge of the name with the first letter of the address.',
          'Prenez pour unité la hauteur du I majuscule. Laissez une unité de chaque côté et deux au-dessus de l’arche. Alignez le début du nom sur la première lettre de l’adresse.',
        )),
        rule('double'),
        heading(t('Two scales', 'Deux formats'), { role: 'section' }),
        body(t(
          'The shop sign carries the name and the arch. On a ticket narrower than 45 mm, keep the name on one line and move the curve to the reverse.',
          'L’enseigne porte le nom et l’arche. Sur un billet de moins de 45 mm de large, gardez le nom sur une ligne et placez la courbe au verso.',
        )),
        grid([
          [t('Format', 'Support'), t('Name width', 'Largeur du nom'), t('Ink', 'Encre')],
          [t('Shop sign', 'Enseigne'), '850 mm', t('Indigo and brass', 'Indigo et laiton')],
          [t('Postcard', 'Carte postale'), '54 mm', 'Indigo'],
          [t('Ticket', 'Billet'), '28 mm', 'Indigo'],
        ], t('Formats', 'Formats')),
        note(t(
          'Fold a proof to its finished size. The name should still clear the fold by one unit.',
          'Pliez une épreuve au format fini. Laissez toujours une unité entre le nom et le pli.',
        ), 'check', 'success'),
        makeBlock('pagebreak'),
        chapter(t('Ink and paper', 'Encre et papier'), 'body', '#955415'),
        sample(t('Brass on ivory', 'Laiton sur ivoire'), '#955415'),
        grid([
          [t('Colour', 'Couleur'), t('Screen', 'Écran'), t('Use', 'Usage')],
          [t('Indigo', 'Indigo'), '#203659', t('Name and body text', 'Nom et texte courant')],
          [t('Brass', 'Laiton'), '#955415', t('Arch and rules', 'Arche et filets')],
          [t('Ivory', 'Ivoire'), '#FFF9EA', t('Paper', 'Papier')],
        ], t('Palette', 'Palette')),
        heading(t('A proof in daylight', 'Épreuve en lumière naturelle'), { role: 'section' }),
        body(t(
          'Print both inks on the stock for the next run. Set the proof beside the last approved ticket at the courtyard window. Compare the darkest letter and the thinnest curve.',
          'Imprimez les deux encres sur le papier du prochain tirage. Posez l’épreuve à côté du dernier billet validé, près de la fenêtre sur cour. Comparez la lettre la plus sombre et la courbe la plus fine.',
        )),
        rule('dashed'),
        heading(t('On a dark background', 'Sur fond sombre')),
        body(t(
          'Reverse the lettering to ivory on a solid indigo panel. Leave the arch in brass. Check a single-colour copy to see whether the arch still reads as a doorway.',
          'Sur un aplat indigo, passez les lettres en ivoire et gardez l’arche en laiton. Vérifiez sur une copie monochrome que la silhouette de la porte reste lisible.',
        )),
        chapter(t('Press checklist', 'Bon à tirer'), 'back', '#203659'),
        { ...makeBlock('ordered'), text: t(
          'Check the spelling of the workshop name.\nMeasure the margin after trimming.\nCompare both inks in daylight.\nDate and sign one proof for the archive.',
          'Vérifier l’orthographe du nom de l’atelier.\nMesurer la marge après la coupe.\nComparer les deux encres à la lumière du jour.\nDater et signer une épreuve pour les archives.',
        ) },
        rule('dotted'),
        heading(t('Workshop record', 'Fiche d’atelier')),
        grid([
          [t('Check', 'Contrôle'), t('Observation', 'Observation'), t('Initials', 'Initiales')],
          [t('Lettering', 'Lettrage'), '', ''],
          [t('Trim', 'Coupe'), '', ''],
          [t('Ink', 'Encre'), '', ''],
          [t('Paper', 'Papier'), '', ''],
        ], t('Sign-off', 'Validation')),
        note(t('Keep this sheet with the finished sample and the working file.', 'Conservez cette fiche avec le tirage final et le fichier de travail.'), 'bar', 'info'),
        body(t('Print run __________________    Date __________________', 'Tirage __________________    Date __________________')),
      ],
    }),
  ),
  starter(
    'guides', ['Icon guide', 'Guide des pictogrammes'], 'orbit',
    { style: 'modern', paper: 'A5', columns: 1, accent: '#2842AF' },
    t => ({
      title: t('Three Signs', 'Trois signes'),
      subtitle: t('A key to the riverside trail', 'Repères pour le sentier des rives'),
      author: t('The map room', 'Atelier de cartographie'),
      publisher: t('Riverbend Walks', 'Balades du Méandre'),
      excerpt: t(
        'Walk from the landing to the old orchard with three simple shapes. Each sign has a name you can read aloud.',
        'Du débarcadère au vieux verger, trois formes simples jalonnent le chemin. Chaque signe porte un nom que l’on peut lire à voix haute.',
      ),
      blocks: [
        chapter(t('The key', 'La légende'), 'front', '#2842AF'),
        sample('●     ■     ◆', '#2842AF'),
        body(t(
          'On the pocket map, each shape sits beside its label. On the path, a matching sign faces walkers from either direction.',
          'Sur le plan de poche, chaque forme accompagne sa légende. Sur le chemin, le même signe accueille les promeneurs dans les deux sens.',
        )),
        chapter(t('Along the path', 'Au fil du chemin'), 'body', '#2842AF'),
        heading(t('Circle · Meet', 'Cercle · Rendez-vous'), { mark: 'circle', bookmark: t('Landing', 'Débarcadère') }),
        body(t(
          'A circle marks the landing. Gather beside the low stone wall where the boat comes in.',
          'Un cercle signale le débarcadère. Retrouvez le groupe près du muret où accoste le bateau.',
        )),
        rule('dotted'),
        heading(t('Square · Rest', 'Carré · Pause'), { mark: 'square', accent: '#1B7061' }),
        body(t(
          'A square marks a seat. Two benches sit in the shade of the tamarind tree halfway up the slope.',
          'Un carré signale un siège. À mi-pente, deux bancs profitent de l’ombre du tamarinier.',
        )),
        rule('dotted'),
        heading(t('Diamond · Look', 'Losange · Panorama'), { mark: 'diamond', accent: '#974326' }),
        body(t(
          'At the orchard, a diamond marks the view across the bend. Find the blue roof of the landing from here.',
          'Au verger, un losange indique le point de vue sur le méandre. Cherchez le toit bleu du débarcadère.',
        )),
        note(t('Read the trail in reverse on the way back. Which signs are hidden by branches?', 'Au retour, parcourez le sentier en sens inverse. Quels signes sont cachés par des branches ?'), 'check', 'success'),
        makeBlock('pagebreak'),
        chapter(t('Making a sign', 'Fabriquer un panneau'), 'body', '#1B7061'),
        body(t('Draw a square grid of 24 units. Keep the outer two units clear.', 'Tracez une grille carrée de 24 unités. Laissez deux unités libres sur le pourtour.'), { mark: 'number' }),
        body(t('Centre the shape. Give the diamond a slightly wider span than the square.', 'Centrez la forme. Donnez au losange une largeur légèrement supérieure à celle du carré.'), { mark: 'number' }),
        body(t('Print at pocket size. Cover the colour key and match each shape to its label.', 'Imprimez au format de poche. Masquez le code couleur et associez chaque forme à sa légende.'), { mark: 'number' }),
        rule('double'),
        heading(t('A trial at full size', 'Un essai grandeur nature')),
        body(t(
          'Pin a paper proof beside the path. Walk a few steps away and ask a friend to name the stop. Write down the first word they use.',
          'Fixez une épreuve papier au bord du chemin. Reculez de quelques pas et demandez à un ami de nommer l’étape. Notez le premier mot qu’il emploie.',
        )),
        note(t('Keep the written name beside every shape, even on a colour map.', 'Gardez le nom à côté de chaque signe, même sur un plan en couleurs.'), 'check', 'info'),
        chapter(t('Trail survey', 'Relevé du parcours'), 'back', '#2842AF'),
        grid([
          [t('Stop', 'Étape'), t('Sign', 'Signe'), t('Label', 'Légende')],
          [t('Landing', 'Débarcadère'), '●', t('Meet', 'Rendez-vous')],
          [t('Tree', 'Arbre'), '■', t('Rest', 'Pause')],
          [t('Orchard', 'Verger'), '◆', t('Look', 'Panorama')],
        ], t('Pocket key', 'Légende de poche')),
        rule('dashed'),
        body(t('Which sign was hardest to spot? Sketch a clearer version below.', 'Quel signe était le moins visible ? Dessinez une version plus lisible ci-dessous.')),
      ],
    }),
  ),
  starter(
    'policies', ['School code', 'Règlement scolaire'], 'atlas',
    { style: 'classic', paper: 'A4', columns: 1, accent: '#175C50' },
    t => ({
      title: t('Our Reading Room', 'Notre salle de lecture'),
      subtitle: t('The school reading club code', 'Règlement du club de lecture'),
      author: t('The student council', 'Conseil des élèves'),
      publisher: t('Willow Bridge School', 'École du Pont des Saules'),
      excerpt: t(
        'Our club shares a room, a shelf and a weekly hour for stories. We wrote these rules together so everyone gets a turn.',
        'Notre club partage une salle, une étagère et une heure de lecture chaque semaine. Nous avons écrit ces règles ensemble pour que chacun ait son tour.',
      ),
      blocks: [
        chapter(t('A word from the club', 'Le mot du club'), 'front', '#175C50'),
        body(t(
          'Our first meeting ended before the last reader had a chance to speak. We tried a new plan the following week. A card went round the circle and each reader could speak or pass it on.',
          'À la fin de notre première rencontre, une élève attendait encore son tour de parole. La semaine suivante, nous avons fait circuler une carte. Chaque lecteur pouvait parler ou passer la carte à son voisin.',
        )),
        note(t(
          'At the start of each term, read one rule aloud and invite a new member to explain it in their own words.',
          'Au début de chaque trimestre, lisez une règle à voix haute et invitez un nouveau membre à la reformuler.',
        ), 'bar', 'success'),
        quote(t('“When I passed the card, I knew it would come back.”', '« Quand j’ai passé la carte, je savais qu’elle reviendrait. »')),
        chapter(t('Sharing the hour', 'Partager le temps'), 'body', '#175C50'),
        heading(t('Everyone has a turn', 'Chacun a son tour'), { role: 'law' }),
        heading(t('Opening the circle', 'Ouverture du cercle'), { role: 'article', bookmark: t('Speaking turns', 'Tours de parole') }),
        body(t(
          'The host places the reading card in the centre. A volunteer picks the first passage and hands the card to the next reader.',
          'La personne qui anime pose la carte au centre. Un volontaire choisit le premier passage et transmet la carte au lecteur suivant.',
        )),
        body(t('The person holding the card may read, comment or listen.', 'La personne qui tient la carte peut lire, commenter ou écouter.'), { role: 'point' }),
        body(t('A reader may ask for the card again after a full round.', 'Après un tour complet, chaque lecteur peut redemander la carte.'), { role: 'point' }),
        rule('double'),
        heading(t('Choosing the next story', 'Choix de la prochaine histoire'), { role: 'article' }),
        body(t(
          'Save the last ten minutes for suggestions. Write each title on the board. If two titles tie, read one this week and keep the other at the top of next week’s list.',
          'Réservez les dix dernières minutes aux propositions. Inscrivez les titres au tableau. En cas d’égalité, lisez un récit cette semaine et placez l’autre en tête de la prochaine liste.',
        )),
        grid([
          [t('Minutes', 'Minutes'), t('Activity', 'Activité'), t('Materials', 'Matériel')],
          ['0–10', t('Welcome', 'Accueil'), t('Reading card', 'Carte de lecture')],
          ['10–50', t('Read and discuss', 'Lecture et discussion'), t('Story', 'Récit')],
          ['50–60', t('Choose the next title', 'Choix du prochain titre'), t('Board and chalk', 'Tableau et craie')],
        ], t('Session plan', 'Séance type')),
        makeBlock('pagebreak'),
        chapter(t('Sharing the shelf', 'Partager les livres'), 'body', '#87412B'),
        heading(t('Every book has a place', 'Chaque livre a sa place'), { role: 'law' }),
        heading(t('Borrowing a book', 'Emprunt d’un livre'), { role: 'article', bookmark: t('Loans', 'Emprunts') }),
        body(t(
          'Leave a coloured card in the empty space. Write the book title and return day on the card. The class librarian can help you find the right shelf.',
          'À la place du livre, glissez une fiche de couleur portant le titre et la date de retour. Le responsable de la bibliothèque de classe peut vous aider à retrouver la bonne étagère.',
        )),
        body(t('Take one book home at a time.', 'Emportez un livre à la fois.'), { role: 'point' }),
        body(t('Ask to renew it at the next meeting if you need more time.', 'Si vous avez besoin de plus de temps, demandez une prolongation à la prochaine séance.'), { role: 'point' }),
        rule('dashed'),
        heading(t('Returning a book', 'Retour d’un livre'), { role: 'article' }),
        body(t('Slip the book into its slot and put the card back in the box.', 'Replacez le livre dans son espace et déposez la fiche dans la boîte.')),
        note(t(
          'A loose page belongs in the repair envelope with a note giving the title and page number.',
          'Glissez toute page détachée dans l’enveloppe de réparation avec le titre du livre et le numéro de page.',
        ), 'diamond', 'warning'),
        rule('dotted'),
        heading(t('The last five minutes', 'Les cinq dernières minutes'), { role: 'article' }),
        body(t(
          'Before leaving, the two shelf keepers compare the coloured cards with the club record. They mark books that came back today and put a bookmark on the page for the next meeting.',
          'Avant de partir, les deux responsables du rayon comparent les fiches de couleur au registre du club. Ils cochent les livres rendus et glissent un signet à la page de la prochaine séance.',
        )),
        chapter(t('Club record', 'Fiche du club'), 'back', '#424780'),
        heading(t('Friday shelf check', 'Vérification du vendredi'), { bookmark: t('Record sheet', 'Fiche de suivi') }),
        grid([
          [t('Book', 'Livre'), t('Return day', 'Retour prévu'), t('On the shelf', 'En rayon')],
          [t('The Violet Kite', 'Le Cerf-volant violet'), t('Friday', 'Vendredi'), t('Yes', 'Oui')],
          ['', '', ''], ['', '', ''], ['', '', ''],
        ], t('Loan register', 'Registre des prêts')),
        rule('dotted'),
        heading(t('At the next meeting', 'À la prochaine séance')),
        body(t(
          'Which rule helped someone take part today? What would you change for our next circle?',
          'Quelle règle a aidé un camarade à participer aujourd’hui ? Que changeriez-vous pour le prochain cercle ?',
        )),
        rule('dashed'),
        body(t('Suggestion __________________________________________________________', 'Proposition __________________________________________________________')),
        body(t('Next meeting ________________________________________________________', 'Prochaine séance _____________________________________________________')),
        body(t('Facilitator __________________________________________________________', 'Animation ___________________________________________________________'),
          { columns: 1 },
        ),
      ],
    }),
  ),
  starter(
    'editions', ['Magazine', 'Magazine'], 'bloom',
    { style: 'journal', paper: 'A4', columns: 2, accent: '#A53D35' },
    t => ({
      title: t('Small Hours', 'Les heures douces'),
      subtitle: t('Issue 01 · Gardens before breakfast', 'Numéro 01 · Jardins au petit matin'),
      author: t('The courtyard editors', 'La rédaction de la cour'),
      publisher: t('Courtyard Editions', 'Éditions de la cour'),
      excerpt: t(
        'A morning in a shared garden, from the first key in the gate to the last bunch of basil on the market table.',
        'Une matinée au jardin partagé, du premier tour de clé au portail jusqu’au dernier bouquet de basilic sur l’étal.',
      ),
      blocks: [
        chapter(t('Letter from the courtyard', 'Lettre de la cour'), 'front', '#A53D35'),
        body(t(
          'This issue began with a sound. At dawn a loose latch tapped against a metal gate three floors below our window. For a week we set an alarm to find out who opened it.',
          'Ce numéro a commencé par un bruit. À l’aube, trois étages sous notre fenêtre, un loquet cognait contre un portail en métal. Pendant une semaine, nous avons mis le réveil pour voir qui l’ouvrait.',
        )),
        body(t(
          'On Saturday we went downstairs with two cups of coffee. We found a garden, a basket of mint and a neighbour who had already been awake for an hour.',
          'Samedi, nous sommes descendus avec deux cafés. Au bout de l’escalier, un jardin, un panier de menthe et une voisine debout depuis une heure nous attendaient.',
        )),
        rule('ornament'),
        sample(t('A day begins in the garden', 'Le jour se lève au jardin'), '#A53D35'),
        chapter(t('A key on a green thread', 'Une clé au fil vert'), 'body', '#1F6553'),
        heading(t('A portrait by the gate', 'Portrait au portail'), { columns: 1, bookmark: t('The interview', 'Entretien') }),
        body(t(
          'Mina keeps the garden key on a loop of green thread. She can pick it out of her apron pocket by touch. Today she opens the gate with one hand. In the other she carries a bowl of seeds saved from last summer.',
          'Mina reconnaît la clé du jardin au toucher, grâce à une boucle de fil vert au fond de sa poche. Ce matin, elle ouvre le portail d’une main. Dans l’autre, elle tient un bol de graines de l’été dernier.',
        )),
        body(t(
          'Two neighbours have left messages on the blackboard. One offers clay pots. The other has a spare hour on Sunday. Mina draws an arrow between the two notes and sets the chalk on the sill.',
          'Deux voisins ont écrit sur le tableau noir. L’un offre des pots en terre. L’autre a une heure de libre dimanche. Mina trace une flèche entre les deux messages et pose la craie sur le rebord de la fenêtre.',
        )),
        quote(t(
          '“People bring what they have. Sometimes that’s half an hour and a good pair of hands.”',
          '« On apporte ce qu’on a. Parfois, c’est une demi-heure et deux bonnes mains. »',
        )),
        body(t(
          'Along the wall, each bed carries the name of a street. Mina reads them in order as we pass. The names trace the route her father used to take to the market.',
          'Le long du mur, chaque parcelle porte un nom de rue. Mina les lit dans l’ordre de notre promenade. Les noms retracent le chemin que son père empruntait pour aller au marché.',
        )),
        body(t(
          'At the last bed, she tips the seeds into a folded page from an old notebook. She writes the street name on the front and slips the packet into the box by the gate.',
          'Devant la dernière parcelle, elle verse les graines dans une feuille pliée de vieux cahier. Elle écrit le nom de la rue sur le devant et glisse le sachet dans la boîte près du portail.',
        )),
        rule('dotted'),
        body(t(
          'By the time the sun reaches the top of the wall, we have filled our cups again. Each new arrival puts a hand on the gate and lifts it slightly. The latch makes no sound at all.',
          'Quand le soleil atteint le sommet du mur, nous avons rempli nos tasses une deuxième fois. À chaque arrivée, une main se pose sur le portail et le soulève un peu. Le loquet ne fait plus un bruit.',
        ), { columns: 1 }),
        makeBlock('pagebreak'),
        chapter(t('Three stops before nine', 'Trois haltes avant neuf heures'), 'body', '#9B4A27'),
        body(t(
          'Our walk follows the basil from a shaded corner of the garden to the first stall in the square.',
          'Suivons le basilic depuis un coin ombragé du jardin jusqu’au premier étal de la place.',
        ), { columns: 1 }),
        body(t(
          '**Six · The garden**\nMina cuts the stems above the lowest pair of leaves. Her basket smells of pepper and rain.',
          '**Six heures · Au jardin**\nMina coupe les tiges au-dessus des premières feuilles. Son panier sent le poivre et la pluie.',
        ), { columns: 3 }),
        body(t(
          '**Seven · The kitchen**\nA cook ties six bunches with blue string. A small jar holds the loose sprigs for lunch.',
          '**Sept heures · En cuisine**\nUn cuisinier lie six bouquets de fil bleu. Les brins restants attendent le déjeuner dans un pot.',
        ), { columns: 3 }),
        body(t(
          '**Eight · The square**\nThe last bunch goes to a cyclist. A trail of fragrant leaves leads back to the empty basket.',
          '**Huit heures · Sur la place**\nLe dernier bouquet part à vélo. Quelques feuilles parfumées tracent le chemin du panier vide.',
        ), { columns: 3 }),
        rule('ornament'),
        heading(t('A recipe on the back of a receipt', 'Une recette au dos d’un ticket'), { columns: 1, bookmark: t('Basil toast', 'Tartine au basilic') }),
        body(t(
          'The cook hands us a piece of paper with a shopping list on one side. On the other he has drawn a slice of bread, a tomato and three leaves.',
          'Le cuisinier nous tend un bout de papier. Au recto, une liste de courses. Au verso, il a dessiné une tranche de pain, une tomate et trois feuilles.',
        )),
        body(t(
          'Toast the bread. Rub a cut tomato over the warm crust, add a little olive oil and tear the basil over it just before you sit down.',
          'Grillez le pain. Frottez la croûte encore chaude avec une demi-tomate, ajoutez un filet d’huile d’olive et déchirez le basilic au moment de passer à table.',
        )),
        note(t(
          'For the next issue, send us a sketch of a plant you pass on the way to work. Write the nearest street name on the back.',
          'Pour le prochain numéro, dessinez une plante croisée sur le chemin du travail. Inscrivez le nom de la rue au dos.',
        ), 'circle', 'note'),
        chapter(t('The notebook', 'Le carnet'), 'back', '#A53D35'),
        heading(t('Seen, heard, collected', 'Choses vues, entendues, recueillies'), { columns: 1 }),
        grid([
          [t('Place', 'Lieu'), t('Detail', 'Détail'), t('Colour', 'Couleur')],
          [t('Gate', 'Portail'), t('Key thread', 'Fil de la clé'), t('Leaf green', 'Vert feuille')],
          [t('Kitchen', 'Cuisine'), t('Twine', 'Ficelle'), t('Deep blue', 'Bleu profond')],
          [t('Square', 'Place'), t('Woven basket', 'Panier tressé'), t('Ochre', 'Ocre')],
        ], t('Field notes', 'Notes de terrain')),
        quote(t(
          '“We can tell the time by the length of the shadow under the gate.”',
          '« Ici, on devine l’heure à la longueur de l’ombre sous le portail. »',
        )),
        heading(t('From the sketchbook', 'Dans le carnet de croquis'), { columns: 1 }),
        body(t(
          'A folded corner marks the page with the gate. In the margin, a child has drawn its shadow in three colours, one for each hour.',
          'Un coin plié marque la page du portail. Dans la marge, un enfant a dessiné son ombre en trois couleurs, une pour chaque heure.',
        ), { columns: 1 }),
        rule('solid'),
        body(t(
          'In our next issue we follow the bakers who arrive in the square as the gardeners leave.',
          'Dans le prochain numéro, nous suivrons les boulangers qui arrivent sur la place au départ des jardiniers.',
        ), { columns: 1 }),
      ],
    }),
  ),
]
