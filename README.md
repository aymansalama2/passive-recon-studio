# Vigilis Technology Map Studio

Vigilis Technology Map Studio est une application locale d’intelligence technologique défensive. Elle accepte une URL publique autorisée et construit une carte de la stack visible du site, du frontend au backend, aux données, à l’infrastructure, à la sécurité, à l’analytics et à l’outillage.

## Rôle de l’application

L’application répond à la question : « Quelles technologies ce site expose-t-il publiquement ? » Elle observe la réponse HTTP, les en-têtes, les cookies sous forme de noms uniquement, les balises HTML, les générateurs, les chemins de scripts/styles et, sur option, jusqu’à 18 ressources du même domaine.

La surface passive peut aussi consulter Certificate Transparency via crt.sh avec un fallback Cert Spotter pour trouver des sous-domaines publics, puis DNS-over-HTTPS pour les enregistrements A, AAAA, CNAME, MX, NS, TXT, CAA, SOA, DMARC et PTR des IP observées. Les noms CT retenus peuvent être comparés, dans une limite de 50, avec leurs réponses A/AAAA/CNAME publiques afin de signaler une éventuelle infrastructure partagée; cette relation ne prouve ni une propriété commune ni un serveur exclusif. Les erreurs ou réponses vides des sources sont affichées comme avertissements dans l'interface. Aucun reverse-IP exhaustif de tiers, brute-force DNS, scan de ports, authentification ou test intrusif n’est effectué.

Un mode séparé **Lab actif** est disponible pour les environnements explicitement autorisés. Il réalise une découverte TCP connect bornée, une requête HTTP `HEAD` sur les ports web connus et un handshake TLS avec validation système. Il ne lance ni exploit, ni brute-force, ni UDP, ni SYN raw, ni déni de service. Il reste désactivé par défaut et exige une allowlist d’hôtes/réseaux côté serveur, ainsi que deux confirmations dans l’interface.

La version 2.3 ajoute un capteur de récupération passive lorsque les bannières sont masquées. Il vérifie une allowlist bornée de manifestes, workers et fichiers de build publics same-origin, puis analyse au maximum quelques métadonnées de source maps liées aux scripts déjà observés. Le contenu `sourcesContent` n’est jamais conservé, aucun chemin n’est brute-forcé et aucune authentification, évasion de WAF ou exploitation n’est tentée. Les indices sont affichés comme recoupés, limités ou indisponibles afin de ne pas transformer une inférence en preuve. La version 2.4 ajoute le Lab actif séparé et explicitement allowlisté.

Le capteur de posture défensive par URL vérifie en lecture seule les en-têtes HSTS/CSP/X-Content-Type-Options/Referrer-Policy/Permissions-Policy, la protection contre l’encadrement, les attributs Secure/HttpOnly/SameSite des cookies sans collecter leurs valeurs, les bannières, CORS et références mixed-content, puis réalise un handshake TLS avec validation système. Sur la racine uniquement, il lit aussi les chemins publics standard `/.well-known/security.txt`, `/robots.txt` et `/sitemap.xml`. Les contrôles DNS signalent les lacunes SPF/DMARC/CAA lorsque les données publiques le permettent. Chaque observation contient une sévérité, une preuve, une méthode, une recommandation et un horodatage; il s’agit d’une revue de posture, pas d’un scan de vulnérabilités ni d’une validation d’exploit.

Chaque détection contient :

- le nom de la technologie et sa couche ;
- la version lorsqu’elle est réellement exposée par un signal public ;
- le type observé : framework, bibliothèque, CMS, runtime, template, CDN, hébergement ou service ;
- le statut `exact` ou `not_exposed` de la version et la source qui l’a prouvée ;
- l’année d’apparition publique connue dans le catalogue local ;
- le niveau de confiance ;
- le signal observé et son URL ;
- une référence officielle vers la documentation du fournisseur.

L’année catalogue ne signifie pas que le site utilise cette technologie depuis cette année. Une base de données interne comme PostgreSQL, MySQL ou MongoDB n’est jamais devinée sans indice public explicite.

## Fonctions principales

- saisie et validation d’une URL HTTP(S) publique ;
- blocage des IP, domaines locaux, ports personnalisés, identifiants et redirections hors domaine ;
- vérification de la résolution publique pour réduire le risque de requête vers une adresse privée ;
- analyse des headers HTTP et de la page publique ;
- analyse optionnelle des ressources scripts/styles du même domaine, limitée et sans authentification ;
- récupération passive optionnelle d’indices lorsque la stack est masquée : manifestes, workers et métadonnées de source maps publiques ;
- découverte passive de sous-domaines par Certificate Transparency (crt.sh + Cert Spotter), avec limite configurable ;
- affichage des domaines liés publiquement par certificats, CNAME et reverse DNS ;
- corrélation bornée des A/AAAA/CNAME publics des noms CT avec la cible racine ;
- consultation DNS publique du domaine racine, de DMARC, CAA, SOA et reverse DNS ;
- posture défensive par carte URL: headers, cookies, CORS, mixed-content, TLS/certificat et fichiers well-known ;
- carte identique sélectionnable pour chaque URL découverte ;
- catalogue A→Z de signatures pour WordPress, React, Next.js, Vue, Angular, Astro, Remix, Gatsby, Svelte, Drupal, Joomla, Magento, PrestaShop, Strapi, jQuery, Bootstrap, PHP, Node.js, Express, Django, Laravel, Nginx, Apache, Cloudflare, Vercel, Firebase, Supabase, GraphQL, Vite, Webpack, Analytics, Sentry, Stripe, Auth0 et d’autres couches ;
- carte visuelle par couches ;
- preuves horodatées, déduplication, recherche et filtres ;
- export JSON, CSV et rapport HTML autonome ;
- mode démonstration local sans requête vers une URL réelle.
- mode Lab actif optionnel : ports TCP fréquents ou TCP 1–1024, identification de service, HTTP HEAD et métadonnées TLS, avec scope serveur obligatoire ;

L’ancienne collecte OSINT passive par domaine reste disponible dans l’API historique `/api/jobs`, mais l’interface principale est désormais dédiée à la cartographie technologique par URL.

## Démarrage

Prérequis : Python 3.11 ou plus récent et Node.js `20.19+` ou `22.12+` avec npm. Le backend reste basé sur la bibliothèque standard Python; l’interface est construite avec React, Vite, Tailwind CSS et Three.js.

Depuis ce dossier :

```powershell
Push-Location frontend
npm ci
npm run build
Pop-Location
python app.py
```

Puis ouvrir [http://127.0.0.1:8765](http://127.0.0.1:8765).

Le backend refuse par défaut toute écoute sur une adresse non locale. Pour un
accès distant, définissez explicitement `PASSIVE_RECON_ALLOW_REMOTE=true` et
placez le service derrière un proxy authentifié et contrôlé; l’application ne
fournit pas elle-même une authentification multi-utilisateur.

Pour travailler avec le rechargement Vite :

```powershell
python app.py
Push-Location frontend
npm run dev
Pop-Location
```

Puis ouvrir [http://127.0.0.1:5173](http://127.0.0.1:5173). Le proxy Vite transmet `/api` au backend Python. Le serveur Python sert automatiquement le bundle généré dans `static/dist/`; l’ancienne interface `static/index.html` reste un fallback local.

Le bouton « Voir la démo » permet de vérifier l’interface sans accès réseau. Pour une analyse réelle, entrer une URL autorisée, laisser l’analyse des ressources same-origin activée si nécessaire, cocher la confirmation d’autorisation puis construire la carte.

## Sources API optionnelles

Définir uniquement les clés nécessaires dans l’environnement du processus :

```powershell
$env:VIRUSTOTAL_API_KEY = "..."
$env:SECURITYTRAILS_API_KEY = "..."
python app.py
```

Les clés ne sont jamais renvoyées à l’interface ni enregistrées dans le rapport.

Pour le Lab actif, activer explicitement la fonction et fournir une allowlist avant
de lancer le processus :

```powershell
$env:PASSIVE_RECON_ENABLE_ACTIVE = "true"
$env:PASSIVE_RECON_ACTIVE_SCOPE = "10.10.10.0/24,lab.example.test"
$env:PASSIVE_RECON_ACTIVE_MAX_PORTS = "1024"
python app.py
```

Ne définissez cette activation que derrière un accès local ou un proxy authentifié.
Le scope n’est jamais renvoyé à l’interface; une cible hors allowlist est refusée
avant toute connexion.

## API technologique

```text
POST /api/technology/jobs
{"url":"https://example.com","authorized":true,"include_assets":true,"include_subdomains":true,"include_dns":true,"include_public_artifacts":true,"subdomain_limit":12}

GET /api/technology/jobs/{job_id}
GET /api/technology/jobs/{job_id}/export.json
GET /api/technology/jobs/{job_id}/export.csv
GET /api/technology/jobs/{job_id}/export.html

POST /api/active/jobs
{"target":"10.10.10.15","profile":"aggressive","ports":"","authorized":true,"lab_ack":true}
GET /api/active/jobs/{job_id}
POST /api/active/jobs/{job_id}/cancel
GET /api/active/jobs/{job_id}/export.json
```

## Architecture

```text
app.py                 serveur HTTP local et API JSON
frontend/src/          interface React organisée par composants
frontend/src/components carte, formulaire, surface, preuves et visualisation Three.js
frontend/tailwind.config.cjs
                       tokens de couleur sémantiques et utilitaires Tailwind
frontend/vite.config.js build Vite et proxy local vers l’API Python
static/dist/           bundle frontend généré, servi par le backend local
recon/safety.py        validation du périmètre public
recon/sources.py       collecteurs indépendants et garde-fous HTTPS
recon/engine.py        jobs, parallélisme, déduplication et observations
recon/models.py        modèle Evidence / SourceResult / ReconReport
recon/report.py        exports JSON, CSV et HTML
recon/technology.py    récupération contrôlée, artefacts publics, signatures et métadonnées HTTP
recon/security.py      contrôles publics HTTP/TLS/DNS et recommandations défensives
recon/tech_engine.py   jobs, progression et carte technologique
recon/tech_report.py   exports de la carte technologique, toutes les cibles et leurs preuves
recon/active.py        sonde Lab active bornée, scope, ports TCP, HTTP HEAD et TLS
static/                fallback web et ressources publiques
tests/                 tests unitaires sans réseau
```

## Limites et bonnes pratiques

Les signatures peuvent être incomplètes ou produire des faux positifs lorsque le site masque sa stack. Un résultat n’est pas une preuve de vulnérabilité. Il faut vérifier la propriété de l’URL, respecter les conditions d’utilisation du site, limiter le périmètre aux actifs autorisés et ne jamais utiliser les résultats pour contacter ou tester un tiers sans autorisation explicite. Le mode actif ne remplace pas un engagement de test complet : il ne réalise pas d’exploitation et doit rester dans une fenêtre de lab/Rules of Engagement validée.
