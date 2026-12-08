# Agent réseau BlackTracer

Cet agent est optionnel et doit être exécuté uniquement contre des hôtes dont le périmètre est autorisé par écrit. Le Site public ne peut pas ouvrir de sockets TCP/UDP ; l’agent local prend les jobs authentifiés, teste les ports TCP `1-65535`, observe les bannières spontanées et renvoie les services détectés.

Il n’envoie aucune commande applicative, aucun identifiant et aucun exploit. UDP est désactivé par défaut et reste probabiliste (`open|filtered`). `--udp-all` est volontairement explicite car il peut être long et bruyant.

## Configuration

1. Définir côté Site le secret `BLACKTRACER_AGENT_TOKEN` avec le gestionnaire d’environnement Sites.
2. Ne jamais mettre ce secret dans le dépôt, le navigateur ou une capture d’écran.
3. Créer un job depuis le panneau BlackTracer connecté, ou via `POST /api/agent/jobs` avec `authorized: true`.
4. Lancer l’agent sur une machine autorisée :

```powershell
python .\agent\blacktracer_agent.py `
  --site https://blacktracer.salamaayman204.chatgpt.site `
  --token "<BLACKTRACER_AGENT_TOKEN>" `
  --authorized
```

Pour un réseau privé appartenant à votre périmètre, ajouter explicitement `--allow-private`. Pour l’observation UDP bornée, le job doit contenir `udp_best_effort: true`; `--udp-all` étend alors la sonde à tous les ports UDP.

Les résultats sont conservés dans l’historique D1 du propriétaire du job et peuvent être exportés avec le rapport correspondant. L’agent ne remplace pas un scanner de vulnérabilités : BlackTracer garde les tests d’exploitation hors du Site public.
