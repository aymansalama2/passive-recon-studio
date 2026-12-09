# BlackTracer — configuration IA

BlackTracer analyse d’abord les preuves déjà collectées. Le panneau « Analyste IA » ne lance aucun scan supplémentaire et n’envoie jamais les clés du site au navigateur.

## Mode sans clé

Sans variable IA, le Worker utilise une analyse heuristique déterministe : résumé, priorités, recommandations et limites restent disponibles, mais ce n’est pas un modèle génératif.

## Fournisseur OpenAI-compatible

Configurer les variables dans l’environnement de production du Site, jamais dans le dépôt :

```text
BLACKTRACER_AI_PROVIDER=custom
BLACKTRACER_AI_BASE_URL=https://provider.example/v1
BLACKTRACER_AI_API_KEY=clé-secrète
BLACKTRACER_AI_MODEL=nom-du-modèle
```

Le Worker appelle uniquement `POST /chat/completions` et demande une réponse JSON structurée. Les fournisseurs compatibles OpenAI, OpenRouter, vLLM et LM Studio peuvent utiliser ce format.

## Ollama

```text
BLACKTRACER_AI_PROVIDER=ollama
BLACKTRACER_AI_BASE_URL=https://endpoint-ollama-accessible.example/v1
BLACKTRACER_AI_MODEL=llama3.2
```

Un Worker publié ne peut pas joindre `http://localhost:11434` sur l’ordinateur de l’utilisateur. Il faut donc un endpoint Ollama accessible depuis Internet et protégé, ou conserver le fallback heuristique.

## Principes de sécurité

- Les secrets restent des variables de production marquées secrètes.
- Le prompt reçoit des signaux compacts : technologies, preuves, sources, posture, DNS, services web observés et minutage.
- Le modèle doit distinguer observation et hypothèse.
- Une version visible, un port répondant ou une technologie détectée ne sont jamais présentés comme une vulnérabilité.
- Le bouton « Réanalyser » permet de reprendre l’analyse après l’ajout d’un fournisseur.

## Sources et persistance

Les connecteurs serveur optionnels suivants restent absents tant que leurs secrets ne sont pas configurés :

```text
SECURITYTRAILS_API_KEY=
VIRUSTOTAL_API_KEY=
SHODAN_API_KEY=
BLACKTRACER_SECURITYTRAILS_HISTORY=1
SECURITYTRAILS_HISTORY_TYPES=a,aaaa
BLACKTRACER_SUBEVIL_PASSIVE=1
```

BlackTracer fusionne ces résultats avec Certificate Transparency, DNS-over-HTTPS, Wayback, URLScan, RDAP, OTX, Common Crawl et des sources Passive DNS publiques bornées. Une source indisponible est signalée séparément et ne devient jamais une preuve négative.

Variables opérationnelles disponibles côté Site :

```text
BLACKTRACER_HISTORY_TTL_DAYS=30
BLACKTRACER_RATE_LIMIT_PER_MINUTE=8
BLACKTRACER_REQUIRE_AUTH=1
BLACKTRACER_ADMIN_EMAILS=admin@example.com
BLACKTRACER_DEVELOPER_EMAILS=dev@example.com
BLACKTRACER_WRITE_KEY=<secret optionnel pour les écritures API>
BLACKTRACER_WEBHOOK_URL=https://webhook.example/blacktracer
BLACKTRACER_WEBHOOK_SECRET=<secret HMAC>
BLACKTRACER_SCHEDULER_KEY=<secret pour le job de re-scan dû>
BLACKTRACER_AGENT_TOKEN=<secret partagé avec l’agent local>
```

Les valeurs de production doivent être saisies avec le gestionnaire d’environnement Sites et marquées secrètes. Ne pas les mettre dans le dépôt, le bundle JavaScript ou un ticket.

## Espaces et rôles

La page d’accueil propose la connexion et l’inscription. Chaque nouveau compte devient `client` par défaut. Les adresses listées dans `BLACKTRACER_ADMIN_EMAILS` ou `BLACKTRACER_DEVELOPER_EMAILS` reçoivent respectivement l’espace `admin` ou `dev` à l’inscription et à la prochaine connexion. Les comptes admin peuvent consulter les utilisateurs et les compteurs de la plateforme; l’espace dev expose uniquement les méthodes, sources et contrôles, jamais les secrets.

Les rapports, exports, analyses IA, historiques, surveillances et jobs agent sont liés à la session du compte. Un identifiant navigateur ne constitue plus une preuve d’identité lorsque l’authentification est exigée.

`BLACKTRACER_SECURITYTRAILS_HISTORY=1` active les routes historiques A/AAAA inspirées des fonctions `st_dns_history`. Cette option ajoute jusqu’à trois requêtes historiques par passe selon `SECURITYTRAILS_HISTORY_TYPES`; elle reste désactivée par défaut pour éviter de consommer le quota API sans décision explicite.

`BLACKTRACER_SUBEVIL_PASSIVE=1` active quatre sources passives inspirées de SubEvil (Anubis, BufferOver DNS, TLS BufferOver et ThreatMiner). Elles interrogent uniquement des bases publiques, restent limitées au domaine saisi et ne remplacent pas une vérification active autorisée.

## Surveillance et agent réseau

Le panneau « Espace de suivi » permet de créer une règle de surveillance, de relancer une comparaison et de consulter l’historique D1. Les changements produisent une alerte et, si les deux variables webhook sont présentes, un POST signé par `x-blacktracer-signature: sha256=...`.

Le Site ne fait pas de sockets brutes. Le script `agent/blacktracer_agent.py` traite les jobs explicitement autorisés, observe TCP 1-65535 et les bannières spontanées, avec UDP optionnel. Il n’exécute aucun test de vulnérabilité, exploit, brute-force ou authentification. Voir `agent/README.md`.
