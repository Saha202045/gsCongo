# Installer le serveur de l'école sur le PC administrateur

Ce guide installe, une seule fois, le serveur qui centralise les données de l'école (élèves, classes, notes, paiements, utilisateurs). Il tourne sur le PC de l'administrateur, et tous les autres PC de l'école (sur le même réseau local ou Wi-Fi) s'y connectent avec l'application gsCongo.

Internet n'est nécessaire qu'une seule fois, pendant cette installation (pour télécharger Docker et les images du serveur). Une fois l'installation terminée, l'école fonctionne entièrement sans connexion internet, tant que les PC sont sur le même réseau local.

## Ce qu'il faut avant de commencer

- Le PC qui servira de serveur (celui de l'administrateur) doit rester allumé pendant les heures où l'école utilise l'application.
- Ce PC doit avoir Windows 10 ou Windows 11, et au moins 8 Go de RAM.
- Une connexion internet, uniquement le temps de cette installation.
- Les identifiants administrateur Windows de ce PC (pour installer un logiciel).

## Étape 1 : Installer Docker Desktop

Docker est le logiciel qui fait tourner le serveur.

1. Aller sur https://www.docker.com/products/docker-desktop et télécharger Docker Desktop pour Windows.
2. Lancer l'installeur. Quand il demande d'activer WSL2 (Windows Subsystem for Linux), accepter : Docker en a besoin pour fonctionner sur Windows.
3. Si l'installeur demande de redémarrer le PC, redémarrer.
4. Après le redémarrage, lancer Docker Desktop. Attendre que l'icône Docker (dans la barre des tâches, en bas à droite) indique qu'il est prêt (elle arrête de bouger).
5. Dans Docker Desktop, ouvrir les réglages (icône en haut à droite) puis "General", et cocher "Start Docker Desktop when you sign in" pour qu'il démarre automatiquement avec Windows.

## Étape 2 : Récupérer la configuration du serveur

Le dépôt complet de Supabase sur GitHub est volumineux (plusieurs centaines de Mo) car il contient bien plus que ce dont on a besoin. On ne veut que son sous-dossier `docker`. Pour éviter de tout télécharger :

1. Aller sur https://download-directory.github.io (un outil gratuit qui télécharge un seul dossier d'un dépôt GitHub, sans compte requis).
2. Coller cette adresse dans le champ prévu : `https://github.com/supabase/supabase/tree/master/docker`
3. Valider : un fichier ZIP ne contenant que le dossier `docker` (quelques Mo seulement) se télécharge.
4. Extraire ce ZIP, puis déplacer le dossier `docker` obtenu dans un dossier facile à retrouver, par exemple `C:\ServeurEcole`, ce qui donne au final `C:\ServeurEcole\docker` contenant directement `docker-compose.yml`, `.env.example`, etc.

Si cet outil est indisponible, la solution de repli est de télécharger le dépôt complet : aller sur https://github.com/supabase/supabase, cliquer sur "Code" puis "Download ZIP" (le téléchargement fera plusieurs centaines de Mo), extraire le fichier, puis ne récupérer que le sous-dossier `docker` à l'intérieur et le copier vers `C:\ServeurEcole` (on obtient alors aussi `C:\ServeurEcole\docker`). Le reste du dossier extrait peut être supprimé.

Dans la suite de ce guide, `C:\ServeurEcole\docker` est le dossier qui contient directement `docker-compose.yml` et `.env.example` : adaptez le chemin si vous avez organisé les dossiers différemment.

## Étape 3 : Configurer le serveur

Supabase fournit deux scripts qui génèrent eux-mêmes le fichier `.env` avec des mots de passe et des clés sécurisés : il ne faut pas les écrire à la main (ne jamais garder les valeurs d'exemple du fichier `.env.example`, elles sont connues de tout le monde et ne protègent rien). Ces scripts sont écrits pour Linux : sur Windows, on les exécute via WSL (déjà installé à l'étape 1 pour Docker).

1. Ouvrir PowerShell (pas besoin d'administrateur cette fois) et installer une distribution Linux utilisable :
   ```
   wsl --install -d Ubuntu
   ```
   Si c'est la première fois, ça demande de patienter, puis de créer un nom d'utilisateur et un mot de passe Linux (différents de ceux de Windows) : en choisir des simples et s'en souvenir.
2. Ouvrir une fenêtre **"Ubuntu"** (chercher "Ubuntu" dans le menu Démarrer).
3. Se placer dans le dossier du serveur (les dossiers Windows sont visibles depuis Ubuntu sous `/mnt/c/...`) :
   ```
   cd /mnt/c/ServeurEcole/docker
   ```
4. Générer les mots de passe et secrets :
   ```
   sh utils/generate-keys.sh --update-env
   ```
5. Générer les clés API :
   ```
   sh utils/add-new-auth-keys.sh --update-env
   ```
6. Ces deux commandes remplissent automatiquement le fichier `.env` (une copie de l'ancien fichier est gardée sous `.env.old`, à supprimer une fois sûr que tout fonctionne).
7. Ouvrir le fichier `.env` avec le Bloc-notes (depuis l'explorateur Windows, dans `C:\ServeurEcole\docker`) pour vérifier deux valeurs :
   - `DASHBOARD_PASSWORD` : doit contenir au moins une lettre (pas seulement des chiffres). Le remplacer par un mot de passe facile à retenir si besoin, pour se connecter plus tard à l'interface d'administration Studio.
   - `SUPABASE_PUBLISHABLE_KEY` : c'est la "clé du serveur" à entrer plus tard dans gsCongo. La copier de côté dans un fichier texte, car elle sera redemandée à l'étape 10.

## Étape 4 : Démarrer le serveur

On continue dans la même fenêtre Ubuntu qu'à l'étape 3 (toujours dans `/mnt/c/ServeurEcole/docker`).

1. Télécharger les images du serveur :
   ```
   docker compose pull
   ```
   C'est l'étape qui a vraiment besoin d'internet, et qui peut prendre plusieurs minutes.
2. Démarrer le serveur :
   ```
   sh run.sh start
   ```
   Cette commande démarre tous les services et attend qu'ils soient prêts avant de rendre la main.
3. Vérifier que tout tourne :
   ```
   sh run.sh status
   ```
   Tous les services doivent afficher un statut "Up ... (healthy)" au bout d'une minute environ. Si un service reste bloqué sur "created", consulter ses journaux avec `sh run.sh logs <nom_du_service>`.

Le serveur est maintenant accessible depuis ce PC à l'adresse `http://localhost:8000`.

Pour les prochains démarrages (par exemple après un redémarrage du PC), il suffira de relancer `sh run.sh start` depuis une fenêtre Ubuntu dans ce même dossier. Ne jamais utiliser `reset.sh`, qui supprime toutes les données de l'école.

## Étape 5 : Créer les tables de l'école (migrations)

1. Ouvrir un navigateur et aller sur `http://localhost:8000` (ou le port indiqué pour Studio, souvent `http://localhost:3000` selon la configuration). Se connecter avec `DASHBOARD_USERNAME` / `DASHBOARD_PASSWORD` définis à l'étape 3.
2. Aller dans "SQL Editor".
3. Ouvrir, dans l'ordre, chacun des fichiers suivants du dossier `supabase/migrations` de gsCongo, coller son contenu dans l'éditeur SQL, et l'exécuter avant de passer au suivant :
   1. `0001_init.sql`
   2. `0002_fix_handle_new_user.sql`
   3. `0003_profile_email_and_invited_users.sql`
   4. `0004_enforce_view_permission_on_select.sql`
   5. `0005_shared_selected_year.sql`
   6. `0006_prefill_school_name_on_signup.sql`
   7. `0007_user_blocking.sql`

L'ordre est important : chaque fichier s'appuie sur ce que le précédent a créé.

## Étape 6 : Activer le temps réel sur les tables de l'école

Pour que les changements faits par un utilisateur apparaissent instantanément chez les autres, chaque table doit être ajoutée à la publication temps réel. Dans le "SQL Editor" de Studio, exécuter :

```sql
alter publication supabase_realtime add table
  schools, profiles, roles, role_permissions,
  students, classes, teachers, subjects, class_subjects,
  grades, payments, payrolls, notifications,
  class_payment_deadlines, time_periods, timetable_slots,
  holidays, timetable_overrides, app_settings;
```

## Étape 7 : Déployer la fonction de gestion des utilisateurs

La fonction `create-user` (création de compte, blocage, suppression, réinitialisation de mot de passe par l'admin) doit être déployée dans le serveur auto-hébergé :

1. Dans `C:\ServeurEcole\docker\volumes\functions`, créer un dossier `create-user`.
2. Copier dedans le fichier `supabase/functions/create-user/index.ts` de gsCongo, en le renommant `index.ts`.
3. Redémarrer le service des fonctions pour qu'il prenne en compte le nouveau fichier :
   ```
   docker compose restart functions
   ```

## Étape 8 : Trouver l'adresse du serveur sur le réseau

Les autres PC de l'école doivent se connecter à l'adresse réseau du PC administrateur (pas à "localhost", qui ne fonctionne que sur le PC lui-même).

1. Sur le PC administrateur, ouvrir une invite de commande et taper :
   ```
   ipconfig
   ```
2. Repérer la ligne "Adresse IPv4" de la connexion utilisée (Wi-Fi ou Ethernet), par exemple `192.168.1.50`.
3. L'adresse du serveur à utiliser dans gsCongo sur tous les PC (y compris celui de l'administrateur, pour rester cohérent) est alors :
   ```
   http://192.168.1.50:8000
   ```
   (remplacer `192.168.1.50` par l'adresse trouvée).

Cette adresse peut changer si le PC redémarre ou si le routeur Wi-Fi réattribue les adresses. Si gsCongo ne se connecte plus après un redémarrage, refaire cette étape pour vérifier que l'adresse n'a pas changé. Pour éviter ce problème, il est possible de configurer une adresse IP fixe pour le PC administrateur dans les paramètres réseau de Windows ou du routeur (optionnel).

## Étape 9 : Autoriser les autres PC à se connecter (pare-feu)

Par défaut, le pare-feu Windows du PC administrateur bloque les connexions entrantes depuis les autres PC.

1. Ouvrir "Pare-feu Windows Defender" dans le menu Démarrer.
2. Cliquer sur "Paramètres avancés", puis "Règles de trafic entrant", puis "Nouvelle règle".
3. Choisir "Port", puis "TCP", et entrer le port `8000`.
4. Autoriser la connexion, pour les profils "Privé" (et "Domaine" si l'école utilise un domaine Windows). Ne pas cocher "Public" sauf nécessité.
5. Donner un nom à la règle, par exemple "Serveur gsCongo".

## Étape 10 : Configurer gsCongo sur chaque PC

Au premier lancement de gsCongo sur un PC, l'écran "Connexion au serveur" s'affiche. Entrer :
- Adresse du serveur : `http://192.168.1.50:8000` (l'adresse trouvée à l'étape 8)
- Clé du serveur : la valeur de `SUPABASE_PUBLISHABLE_KEY` récupérée à l'étape 3

Faire cette opération sur chaque PC de l'école, y compris celui de l'administrateur.

Pour changer cette adresse plus tard (si elle change), aller dans Paramètres > Connexion au serveur dans gsCongo.

## Démarrage quotidien

Docker Desktop, une fois configuré à l'étape 1, démarre automatiquement avec Windows et relance le serveur de l'école (les conteneurs sont configurés pour redémarrer automatiquement). L'administrateur n'a rien à faire chaque matin, à part allumer son PC avant que les autres utilisateurs ouvrent gsCongo.

Si le serveur ne répond pas, vérifier que Docker Desktop est bien lancé sur le PC administrateur (icône dans la barre des tâches), et que ce PC est allumé et connecté au réseau.

## En cas de problème

- "Impossible de se connecter au serveur" sur un autre PC : vérifier que le PC administrateur est allumé, que Docker Desktop tourne, que l'adresse IP n'a pas changé (étape 8), et que le pare-feu autorise le port 8000 (étape 9).
- Les changements d'un utilisateur n'apparaissent pas instantanément chez les autres : vérifier que l'étape 6 (activation du temps réel) a bien été faite.
- Créer un compte utilisateur échoue : vérifier que la fonction `create-user` a bien été déployée et que le service a redémarré (étape 7).
