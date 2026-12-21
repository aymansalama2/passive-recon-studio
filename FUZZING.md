# Fuzzing borné de BlackTracer

BlackTracer propose un fuzzing de découverte de contenu destiné aux cibles dont l’utilisateur possède l’autorisation. Il utilise uniquement des requêtes `GET` séquentielles, sans cookie, sans identifiant et sans payload d’injection.

## API

`POST /api/fuzzing`

```json
{
  "url": "https://cible-autorisee.example",
  "authorized": true,
  "paths": ["/robots.txt", "/api/health", "/openapi.json"]
}
```

Le dictionnaire est limité à 40 chemins, chaque requête expire après 2,5 secondes et les réponses ne sont pas téléchargées au-delà de 64 Ko. Les chemins contenant `..`, une query string, un fragment ou des caractères de contrôle sont refusés. Les cibles locales, privées et réservées sont bloquées par la validation DNS publique.

Le résultat inclut une requête de référence sur la racine, la comparaison du statut, du type de contenu et de la taille des réponses, ainsi qu’un indicateur `anomaly` pour les chemins atypiques. L’interface de suivi contient maintenant un onglet « Fuzzing » pour lancer le test et afficher les anomalies.

Ce module ne réalise pas de fuzzing de paramètres, d’authentification, de méthodes d’écriture, de brute-force de sous-domaines, de scan de ports ou de test de déni de service.
