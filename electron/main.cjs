const { autoUpdater } = require('electron-updater');
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const isDev = process.env.NODE_ENV === 'development';

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    icon: path.join(__dirname, '../build/icon.ico'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.cjs'),
      // Sans ça, Chromium ralentit les timers (setInterval) quand la fenêtre
      // n'est pas au premier plan — les rappels programmés (cloche de
      // notifications) arrivaient alors en retard tant qu'on ne cliquait pas
      // dans la fenêtre pour lui redonner le focus.
      backgroundThrottling: false
    }
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

// Relaie l'état de la mise à jour à l'interface (bouton "Vérifier les mises à
// jour" dans Paramètres) : la vérification automatique au démarrage est
// silencieuse en cas d'échec (ex: PC sans accès Internet), donc ce canal est
// le seul moyen pour l'utilisateur de voir ce qui se passe réellement.
function sendUpdateStatus(status, extra = {}) {
  if (mainWindow) mainWindow.webContents.send('update:status', { status, ...extra });
}

autoUpdater.on('checking-for-update', () => sendUpdateStatus('checking'));
autoUpdater.on('update-available', (info) => sendUpdateStatus('available', { version: info.version }));
autoUpdater.on('update-not-available', () => sendUpdateStatus('not-available'));
autoUpdater.on('error', (error) => sendUpdateStatus('error', { message: error.message }));
autoUpdater.on('download-progress', (progress) => sendUpdateStatus('downloading', { percent: progress.percent }));
autoUpdater.on('update-downloaded', (info) => sendUpdateStatus('downloaded', { version: info.version }));

ipcMain.handle('update:check', () => {
  if (isDev) return { started: false, reason: 'dev' };
  autoUpdater.checkForUpdates();
  return { started: true };
});

ipcMain.handle('update:install', () => {
  autoUpdater.quitAndInstall();
});

app.whenReady().then(() => {
  createWindow();

  if (!isDev) {
    autoUpdater.checkForUpdatesAndNotify();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.on('get-app-version', (event) => {
  event.returnValue = app.getVersion();
});

// Config de connexion au serveur Supabase (auto-hébergé sur le PC admin en
// réseau local). Stockée en JSON dans le dossier utilisateur de l'app, pour
// que chaque poste installé puisse pointer vers l'adresse locale de son école
// au lieu d'une URL cloud unique figée dans le code.
const serverConfigPath = path.join(app.getPath('userData'), 'server-config.json');

function readServerConfig() {
  try {
    if (!fs.existsSync(serverConfigPath)) {
      return null;
    }
    return JSON.parse(fs.readFileSync(serverConfigPath, 'utf-8'));
  } catch (error) {
    console.error('Erreur lecture config serveur:', error);
    return null;
  }
}

ipcMain.handle('config:get', () => readServerConfig());

// Version synchrone nécessaire au chargement du module src/lib/supabase.js,
// qui doit connaître l'URL du serveur avant de créer le client Supabase,
// avant même le premier rendu de l'app (même logique que get-app-version).
ipcMain.on('config:get-sync', (event) => {
  event.returnValue = readServerConfig();
});

ipcMain.handle('config:set', (event, config) => {
  try {
    fs.writeFileSync(serverConfigPath, JSON.stringify(config, null, 2), 'utf-8');
    return { success: true };
  } catch (error) {
    console.error('Erreur écriture config serveur:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('app:restart', () => {
  app.relaunch();
  app.exit(0);
});

// Pont générique fichier <-> boîte de dialogue native, utilisé par la
// sauvegarde/restauration cloud (le contenu JSON est préparé côté renderer,
// qui parle à Supabase ; ici on ne fait que lire/écrire le fichier choisi).
ipcMain.handle('file:save', async (event, { content, defaultName, filterName, filterExtensions }) => {
  try {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Enregistrer',
      defaultPath: defaultName,
      filters: [{ name: filterName || 'Fichier', extensions: filterExtensions || ['*'] }]
    });

    if (result.canceled || !result.filePath) {
      return { success: false, canceled: true };
    }

    fs.writeFileSync(result.filePath, content, 'utf-8');
    return { success: true, path: result.filePath };
  } catch (error) {
    console.error('Erreur sauvegarde fichier:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('file:open', async (event, { filterName, filterExtensions }) => {
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Ouvrir un fichier',
      properties: ['openFile'],
      filters: [{ name: filterName || 'Fichier', extensions: filterExtensions || ['*'] }]
    });

    if (result.canceled || result.filePaths.length === 0) {
      return { success: false, canceled: true };
    }

    const content = fs.readFileSync(result.filePaths[0], 'utf-8');
    return { success: true, content, path: result.filePaths[0] };
  } catch (error) {
    console.error('Erreur ouverture fichier:', error);
    return { success: false, error: error.message };
  }
});
