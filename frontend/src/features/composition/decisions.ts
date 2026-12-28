type Decision = [title:string, action:string, question:string, repair:string, result:string, next:string]

// The negative fork resolves the blocker before both paths rejoin.
// Each sector has its own question and outcomes in both editions.
export const decisions: Record<string,[Decision,Decision]> = {
  'Business briefing': [
    ['Can we test it?','Choose one change to try','Is there\nan owner?','Choose one\ntogether','Set a review date','Agree on what to measure.'],
    ['Prêts pour un essai ?','Choisir un changement à tester','Un responsable\nest-il désigné ?','En désigner\nun ensemble','Fixer la date du bilan','Décider de ce qu’il faut mesurer.']],
  'Field report': [
    ['Who waters today?','Check the garden rota','Is the first\nhelper free?','Call the\nbackup','Confirm the watering time','Leave a note for the next helper.'],
    ['Qui arrose ce jour ?','Consulter le planning du jardin','La personne\nest-elle libre ?','Appeler son\nremplaçant','Confirmer l’heure d’arrosage','Laisser un mot pour la prochaine équipe.']],
  'Campus life': [
    ['Plan a campus visit','Choose a course to explore','Is the studio\nopen?','Arrange\na tour','Meet a student','Ask to see a project in progress.'],
    ['Visiter le campus','Choisir une formation','L’atelier\nest-il ouvert ?','Réserver\nune visite','Rencontrer un étudiant','Demander à voir un projet en cours.']],
  'Product pulse': [
    ['Can we compare?','Select two groups','Same time\nperiod?','Align the\ndates','Compare the results','Include the dates in the chart.'],
    ['Peut-on comparer ?','Choisir deux groupes','Même\npériode ?','Aligner\nles dates','Comparer les résultats','Préciser les dates sur le graphique.']],
  'Studio collection': [
    ['Ready to ship?','Gently tilt the closed box','Does it stay\nquiet?','Fill the gaps\nand retest','Seal the parcel','Share the tracking number.'],
    ['Prêt à expédier ?','Incliner la boîte fermée','Le colis reste\nsilencieux ?','Caler et\nrevérifier','Fermer le colis','Envoyer le numéro de suivi.']],
  'Hotel essentials': [
    ['An early arrival','Ask at the front desk','Is the room\nready?','Leave bags\nat reception','Collect the key when ready','Check the breakfast hours.'],
    ['Une arrivée matinale','Passer à la réception','Chambre\nprête ?','Déposer les\nbagages','Prendre la clé dès que possible','Vérifier les horaires du petit déjeuner.']],
  'The ritual': [
    ['Find a refill','Read the dispenser label','Is the exact\nrefill in stock?','Order it\nin advance','Bring your dispenser','Confirm the size before you buy.'],
    ['Trouver sa recharge','Lire le nom sur le flacon','La recharge\nest en stock ?','Passer\ncommande','Apporter le flacon','Vérifier la taille avant l’achat.']],
  'Learning together': [
    ['Who spoke in class?','Compare observation notes','Do your\nnotes agree?','Check the\nquotes','Choose a question to try','Listen again in the next lesson.'],
    ['Qui a parlé en classe ?','Comparer les notes du cours','Vos notes\nconcordent ?','Relire les\ncitations','Choisir une question à tester','Écouter à nouveau au prochain cours.']],
  'Field to table': [
    ['One table for all','Count the confirmed guests','Enough\nchairs?','Borrow a\nfew more','Set a place for each guest','Include a seat for every child.'],
    ['Tous à table','Compter les invités','Assez de\nchaises ?','En emprunter\naux voisins','Mettre un couvert par invité','Prévoir une place pour chaque enfant.']],
  'Open house': [
    ['Will the sofa fit?','Measure the front door','Is it wider\nthan the sofa?','Find a wider\nentrance','Check the next turn','Sketch the route to the lounge.'],
    ['Le canapé passe-t-il ?','Mesurer la porte d’entrée','Plus large\nque le canapé ?','Trouver un\nautre accès','Vérifier le prochain virage','Tracer le trajet jusqu’au salon.']],
  'Inside the studio': [
    ['Choose a glaze','Look at the sample tiles','Have you seen\na fired sample?','Ask for a\nfired tile','Compare in daylight','Mark your choice on the order.'],
    ['Choisir un émail','Regarder les échantillons','Avez-vous vu\nun essai cuit ?','Demander un\ntesson cuit','Comparer à la lumière du jour','Noter le choix sur la commande.']],
  'Design practice': [
    ['Brief the architect','Sketch a typical morning','Is the main\nissue clear?','Mark where\npaths cross','Choose one priority','Bring the sketch to the meeting.'],
    ['Préparer son projet','Dessiner une matinée type','Le problème\nest clair ?','Repérer les\ncroisements','Choisir une priorité','Apporter le croquis au rendez-vous.']],
  'Sunday fellowship': [
    ['A warm welcome','Greet the visitor','Do they know\nthe room?','Offer to\nshow them','Let them choose a seat','Ask before introducing anyone.'],
    ['Le sens de l’accueil','Saluer le visiteur','Connaît-il\nla salle ?','Proposer\nune visite','Le laisser choisir sa place','Demander son accord avant les présentations.']],
  'Summit series': [
    ['Make a decision','Offer two options','Has everyone\nspoken?','Invite other\nviews','Record the decision','Name the person who will follow up.'],
    ['Prendre une décision','Proposer deux options','Chacun a pu\ns’exprimer ?','Solliciter\nd’autres avis','Consigner la décision','Désigner la personne chargée du suivi.']],
  'Trail journal': [
    ['Plan a group walk','Share a route with the group','Does the pace\nsuit everyone?','Agree on a\nslower pace','Confirm the meeting point','Send the revised return time.'],
    ['Préparer la randonnée','Partager le trajet','Le rythme\nconvient à tous ?','Ralentir\nla marche','Fixer le lieu du rendez-vous','Envoyer la nouvelle heure de retour.']],
}
