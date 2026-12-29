import type {Wheel} from './model.ts'
type View=Wheel['view']|'host'|'notebook'
type Card=[section:number,view:View,title:string,titre:string,reveal:string,réponse:string,turns?:number,radius?:number]

export const sections=[
  ['MATHEMATICS','MATHÉMATIQUES'],
  ['MEASUREMENT','MESURE'],
  ['RATIOS','RAPPORTS'],
  ['SYMMETRY & SHAPE','FORME ET SYMÉTRIE'],
  ['AREA','AIRE'],
  ['CHANGE','VARIATIONS'],
  ['CHANCE & DATA','HASARD ET DONNÉES'],
  ['YOUR EXPERIMENT','TON EXPÉRIENCE'],
  ['MATHEMATICS','MATHÉMATIQUES'],
] as const

// The same live labels work when a learner changes a measurement.
export const story:Card[]=[
  [0,'orbit','One wheel.\nSix questions.','Une roue.\nSix questions.','Follow the green dot.','Suis le point vert.'],
  [1,'host','How far?','Quelle distance ?','',''],
  [1,'ride','Where does\nit land?','Où le point\nse pose-t-il ?','One turn ≈ {{C}} cm','Un tour ≈ {{C}} cm'],
  [1,'unroll','A circle in\na straight line','Le cercle\ndéroulé','Radius  {{r}} cm','Rayon  {{r}} cm'],
  [1,'ratio','How much\nis left?','Que reste-t-il ?','C ÷ d = π','C ÷ d = π'],
  [1,'ratio','Half the size.\nSame ratio.','Plus petite.\nMême rapport.','d = {{d}} cm     C ≈ {{C}} cm','d = {{d}} cm     C ≈ {{C}} cm',1,15],
  [2,'ride','Can it\nkeep up?','Peut-elle\nsuivre ?','{{n}} × π × {{d}} ≈ {{s}} cm','{{n}} × π × {{d}} ≈ {{s}} cm',2,15],
  [2,'gears','Which spins\nfaster?','Laquelle tourne\nplus vite ?','1 turn  →  2 turns','1 tour  →  2 tours'],
  [2,'gears','Count the\nsmall turns.','Compte les\npetits tours.','2 turns  →  4 turns','2 tours  →  4 tours',2],
  [3,'turn','Can you see\nthe change?','Vois-tu le\nchangement ?','360° ÷ 8 = 45°','360° ÷ 8 = 45°',.125],
  [3,'loop','What stays\nthe same?','Qu’est-ce qui\nreste ?','One hole.','Un seul trou.'],
  [3,'host','Two ways to look','Deux regards','',''],
  [4,'proof','How much\npaper?','Combien de\npapier ?','Rearrange the wedges.','Réorganise les secteurs.'],
  [4,'proof','From rim\nto area','Du contour\nà l’aire','A = πr × r = πr²','A = πr × r = πr²',2],
  [4,'area','One extra\ncentimetre','Un centimètre\nde plus','Extra area ≈ {{delta}} cm²','Gain ≈ {{delta}} cm²'],
  [5,'area','A thinner\nring','Une couronne\nplus fine','ΔA ÷ Δr  →  2πr','ΔA ÷ Δr  →  2πr',0],
  [5,'slope','How fast,\nright now?','Quelle vitesse\nà cet instant ?','Speed = slope','Vitesse = pente'],
  [5,'slope','At four\nseconds','À quatre\nsecondes','8 m      •      4 m/s','8 m      •      4 m/s',2],
  [6,'spin','Will it land\non green?','Le vert va-t-il\nsortir ?','Two green sectors','Deux secteurs verts',3.375],
  [6,'spin','What are\nthe chances?','Quelles sont\nles chances ?','2 ÷ 8 = 1/4 = 25%','2 ÷ 8 = 1/4 = 25 %',3],
  [6,'scatter','How close\nare we?','Quelle\nprécision ?','Five simulated rolls','Cinq essais simulés'],
  [6,'scatter','Can we trust\nthe average?','La moyenne\nest-elle fiable ?','Check the ruler too.','Vérifie aussi la règle.',2],
  [7,'notebook','The hallway test','Le défi du couloir','',''],
  [7,'ride','Two turns\nand a half','Deux tours\net demi','{{n}} × circumference','{{n}} × circonférence',2.5],
  [7,'unroll','Measure\njust once.','Une seule\nmesure.','{{n}} × π × {{d}} ≈ {{s}} cm','{{n}} × π × {{d}} ≈ {{s}} cm',2.5],
  [7,'ride','Try a smaller\nwheel.','Essaie une\npetite roue.','{{n}} × π × {{d}} ≈ {{s}} cm','{{n}} × π × {{d}} ≈ {{s}} cm',5,15],
  [8,'orbit','What will you\nmeasure next?','Et toi, que\nmesureras-tu ?','Choose one object.','Choisis un objet.'],
]
