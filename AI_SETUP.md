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
