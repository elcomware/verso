// Only translate known controls. Project names, brands and user-entered terms are left alone.
const french:Record<string,string> = {
  Home:'Accueil', 'My projects':'Mes projets', Planner:'Planning', 'New content':'Nouveau contenu',
  'Media library':'Médiathèque', Media:'Médias', 'Brand kits':'Kits de marque', 'Pack store':'Boutique',
  Trash:'Corbeille', Settings:'Paramètres', 'Help & support':'Aide et assistance', Account:'Compte',
  'Search Verso':'Rechercher dans Verso', 'Find free images':'Trouver des images libres',
  'Upload a file':'Importer un fichier', 'Content wizard':'Assistant de contenu', 'Blank post':'Publication vierge',
  'Build from text':'Créer à partir du texte', 'Carousel templates':'Modèles de carrousels',
  'Poster templates':'Modèles d’affiches', 'Infographic templates':'Modèles d’infographies', Diagrams:'Diagrammes', Books:'Livres',
  'Video templates':'Modèles vidéo', 'Image sources':'Sources d’images', Online:'En ligne',
  'On device':'Sur cet appareil', 'Open image search':'Rechercher des images', Favourites:'Favoris',
  Resources:'Ressources', Tools:'Outils', Templates:'Modèles',
}
export const workspaceLabel=(text:string,fr:boolean)=>fr&&Object.hasOwn(french,text)?french[text]:text
