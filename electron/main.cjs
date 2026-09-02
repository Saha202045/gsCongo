const { autoUpdater } = require('electron-updater');
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const initSqlJs = require('sql.js');
const isDev = process.env.NODE_ENV === 'development';

let mainWindow;
let db;
let SQL;
let dbPath;

async function initDatabase() {
  SQL = await initSqlJs();

  dbPath = path.join(app.getPath('userData'), 'gsCongo.sqlite');

  // Migration : l'app s'appelait "GS Congo" (productName) avant de devenir "EduGestion".
  // Le dossier userData change de nom en conséquence — on récupère l'ancienne base si besoin
  // pour qu'une mise à jour ne fasse pas disparaître les données existantes.
  if (!fs.existsSync(dbPath)) {
    const legacyDbPath = path.join(app.getPath('appData'), 'GS Congo', 'gsCongo.sqlite');
    if (fs.existsSync(legacyDbPath)) {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
      fs.copyFileSync(legacyDbPath, dbPath);
      console.log('Migration: base de données reprise depuis l\'ancien dossier "GS Congo"');
    }
  }

  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
    console.log('Base de données chargée depuis:', dbPath);
  } else {
    db = new SQL.Database();
    console.log('Nouvelle base de données créée');
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS classes (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      level TEXT,
      section TEXT,
      capacity INTEGER DEFAULT 30,
      main_teacher_id TEXT,
      school_year TEXT,
      tuition_fee REAL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS teachers (
      id TEXT PRIMARY KEY,
      employee_id TEXT,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      phone TEXT,
      subjects TEXT,
      hire_date TEXT,
      salary REAL,
      status TEXT DEFAULT 'Actif',
      photo_url TEXT,
      address TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      gender TEXT,
      matricule TEXT UNIQUE,
      birth_date TEXT,
      class_id TEXT,
      photo_url TEXT,
      address TEXT,
      parent_name TEXT,
      parent_phone TEXT,
      parent_email TEXT,
      status TEXT DEFAULT 'Actif',
      school_year TEXT,
      enrollment_date TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT,
      hours_per_week INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS class_subjects (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL,
      subject_id TEXT NOT NULL,
      teacher_id TEXT,
      coefficient REAL NOT NULL,
      school_year TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS grades (
      id TEXT PRIMARY KEY,
      student_id TEXT,
      subject_id TEXT,
      class_id TEXT,
      grade REAL NOT NULL,
      grade_type TEXT,
      trimester TEXT,
      school_year TEXT,
      date TEXT,
      comment TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      student_id TEXT,
      amount REAL NOT NULL,
      payment_date TEXT,
      payment_method TEXT,
      payment_type TEXT,
      school_year TEXT,
      trimester TEXT,
      months TEXT,
      receipt_number TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS payrolls (
      id TEXT PRIMARY KEY,
      teacher_id TEXT,
      month TEXT NOT NULL,
      base_salary REAL NOT NULL,
      bonuses REAL DEFAULT 0,
      deductions REAL DEFAULT 0,
      net_salary REAL NOT NULL,
      payment_date TEXT,
      payment_status TEXT DEFAULT 'En attente',
      payment_method TEXT DEFAULT 'Virement',
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      message TEXT,
      type TEXT,
      priority TEXT,
      is_read INTEGER DEFAULT 0,
      student_id TEXT,
      trimester TEXT,
      school_year TEXT,
      remind_at TEXT,
      user_email TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS class_payment_deadlines (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL,
      school_year TEXT NOT NULL,
      trimester1_deadline TEXT,
      trimester2_deadline TEXT,
      trimester3_deadline TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS time_periods (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS timetable_slots (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL,
      class_subject_id TEXT NOT NULL,
      day_of_week INTEGER NOT NULL,
      period_id TEXT NOT NULL,
      school_year TEXT NOT NULL,
      room TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS holidays (
      id TEXT PRIMARY KEY,
      start_date TEXT NOT NULL,
      end_date TEXT,
      label TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS timetable_overrides (
      id TEXT PRIMARY KEY,
      class_id TEXT NOT NULL,
      date TEXT NOT NULL,
      period_id TEXT NOT NULL,
      class_subject_id TEXT,
      room TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      id TEXT PRIMARY KEY,
      school_name TEXT,
      logo_url TEXT,
      theme_key TEXT DEFAULT 'navy',
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_timetable_slot ON timetable_slots(class_id, day_of_week, period_id, school_year)');
  db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_timetable_override ON timetable_overrides(class_id, date, period_id)');

  // Migration one-shot : l'ancien schéma de `subjects` mélangeait catalogue et
  // affectation par classe (colonne class_id). On repart propre sur ces installations.
  const subjectsInfo = db.exec("PRAGMA table_info(subjects)");
  const subjectsColumns = subjectsInfo.length > 0
    ? subjectsInfo[0].values.map(row => row[1])
    : [];
  if (subjectsColumns.includes('class_id')) {
    db.run('DROP TABLE subjects');
    db.run(`
      CREATE TABLE subjects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        code TEXT,
        hours_per_week INTEGER,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Migration: ancienne table subjects remplacée par le catalogue + class_subjects');
  }

  // Migration additive : ajoute la colonne `gender` si elle manque sur une base existante
  // (les données d'élèves existantes sont conservées, contrairement à la migration ci-dessus).
  const studentsInfo = db.exec("PRAGMA table_info(students)");
  const studentsColumns = studentsInfo.length > 0
    ? studentsInfo[0].values.map(row => row[1])
    : [];
  if (!studentsColumns.includes('gender')) {
    db.run('ALTER TABLE students ADD COLUMN gender TEXT');
    console.log('Migration: colonne gender ajoutée à la table students');
  }
  if (!studentsColumns.includes('enrollment_date')) {
    db.run('ALTER TABLE students ADD COLUMN enrollment_date TEXT');
    console.log('Migration: colonne enrollment_date ajoutée à la table students');
  }

  // Migration additive : la colonne s'appelait `grade_value` alors que tout le frontend
  // utilise `grade` — on la renomme pour aligner le schéma, sans perdre les notes existantes.
  const gradesInfo = db.exec("PRAGMA table_info(grades)");
  const gradesColumns = gradesInfo.length > 0
    ? gradesInfo[0].values.map(row => row[1])
    : [];
  if (gradesColumns.includes('grade_value') && !gradesColumns.includes('grade')) {
    db.run('ALTER TABLE grades RENAME COLUMN grade_value TO grade');
    console.log('Migration: colonne grade_value renommée en grade sur la table grades');
  }

  // Migration additive : les notifications de scolarité en retard doivent être rattachées
  // à un élève/trimestre/année pour être générées sans doublon et respecter la règle de l'année scolaire.
  const notificationsInfo = db.exec("PRAGMA table_info(notifications)");
  const notificationsColumns = notificationsInfo.length > 0
    ? notificationsInfo[0].values.map(row => row[1])
    : [];
  if (!notificationsColumns.includes('student_id')) {
    db.run('ALTER TABLE notifications ADD COLUMN student_id TEXT');
    console.log('Migration: colonne student_id ajoutée à la table notifications');
  }
  if (!notificationsColumns.includes('trimester')) {
    db.run('ALTER TABLE notifications ADD COLUMN trimester TEXT');
    console.log('Migration: colonne trimester ajoutée à la table notifications');
  }
  if (!notificationsColumns.includes('school_year')) {
    db.run('ALTER TABLE notifications ADD COLUMN school_year TEXT');
    console.log('Migration: colonne school_year ajoutée à la table notifications');
  }
  // Migration additive : `snoozed_until` (date seule) devient `remind_at` (date + heure),
  // pour supporter à la fois le report des rappels et les rappels personnalisés programmés à une heure précise.
  if (notificationsColumns.includes('snoozed_until') && !notificationsColumns.includes('remind_at')) {
    db.run('ALTER TABLE notifications RENAME COLUMN snoozed_until TO remind_at');
    console.log('Migration: colonne snoozed_until renommée en remind_at sur la table notifications');
  } else if (!notificationsColumns.includes('remind_at')) {
    db.run('ALTER TABLE notifications ADD COLUMN remind_at TEXT');
    console.log('Migration: colonne remind_at ajoutée à la table notifications');
  }

  // Migration défensive : la vérification "matière déjà affectée à cette classe" n'existait
  // jusqu'ici que côté interface (JS). On supprime d'éventuels doublons existants puis on
  // ajoute une contrainte d'unicité en base, pour bloquer aussi les cas contournant l'UI
  // (ex: le Requêteur, ou une modification concurrente).
  db.run(`
    DELETE FROM class_subjects
    WHERE id NOT IN (
      SELECT MIN(id) FROM class_subjects GROUP BY class_id, subject_id, school_year
    )
  `);
  db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_class_subject_year ON class_subjects(class_id, subject_id, school_year)');

  saveDatabase();
  console.log('Tables prêtes');
}

// Sauvegarde le fichier .sqlite sur le disque après chaque modification
function saveDatabase() {
  const data = db.export();
  const buffer = Buffer.from(data);
  fs.writeFileSync(dbPath, buffer);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    icon: path.join(__dirname, '../build/icon.ico'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.cjs')
    }
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(async () => {
  await initDatabase();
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
    if (db) {
      saveDatabase();
      db.close();
    }
    app.quit();
  }
});

function generateId() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

// db:insert/db:update sérialisent les objets/tableaux en JSON avant stockage (colonnes TEXT) ;
// on fait l'inverse à la lecture pour que le renderer retrouve de vrais tableaux/objets (ex: payments.months).
function parseJsonColumns(row) {
  for (const key of Object.keys(row)) {
    const val = row[key];
    if (typeof val === 'string' && (val.startsWith('[') || val.startsWith('{'))) {
      try {
        row[key] = JSON.parse(val);
      } catch {
        // Pas du JSON valide, on garde la valeur telle quelle
      }
    }
  }
  return row;
}

// Convertit les résultats sql.js (format tableau) en tableau d'objets
function execToObjects(result) {
  if (!result || result.length === 0) return [];
  const { columns, values } = result[0];
  return values.map(row => {
    const obj = {};
    columns.forEach((col, i) => {
      obj[col] = row[i];
    });
    return obj;
  });
}

ipcMain.handle('db:select', (event, { table, conditions, orderBy, limit }) => {
  try {
    let query = `SELECT * FROM ${table}`;
    const params = [];

    if (conditions && conditions.length > 0) {
      const clauses = conditions.map(({ column, operator, value }) => {
        if (operator === 'IS NULL') {
          return `${column} IS NULL`;
        }
        if (operator === 'IN') {
          const placeholders = value.map(() => '?').join(', ');
          params.push(...value);
          return `${column} IN (${placeholders})`;
        }
        if (operator === 'LIKE') {
          params.push(`%${value}%`);
          return `${column} LIKE ?`;
        }
        params.push(value);
        return `${column} ${operator} ?`;
      });
      query += ` WHERE ${clauses.join(' AND ')}`;
    }

    if (orderBy) {
      query += ` ORDER BY ${orderBy}`;
    }

    if (limit) {
      query += ` LIMIT ${limit}`;
    }

    const stmt = db.prepare(query);
    stmt.bind(params);
    const results = [];
    while (stmt.step()) {
      results.push(parseJsonColumns(stmt.getAsObject()));
    }
    stmt.free();

    return { data: results, error: null };
  } catch (error) {
    console.error('Erreur SELECT:', error);
    return { data: null, error: error.message };
  }
});

ipcMain.handle('db:insert', (event, { table, data }) => {
  try {
    const rows = Array.isArray(data) ? data : [data];
    const insertedRows = rows.map(row => {
      // ✅ Respecte un id explicitement fourni par l'appelant (ex: app_settings, ligne
      // unique id='default') ; en génère un seul si absent, comme pour toutes les autres tables.
      const rowWithId = { ...row, id: row.id || generateId() };
      const keys = Object.keys(rowWithId);
      const placeholders = keys.map(() => '?').join(', ');
      const values = keys.map(k => {
        const val = rowWithId[k];
        return typeof val === 'object' && val !== null ? JSON.stringify(val) : val;
      });

      const query = `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${placeholders})`;
      db.run(query, values);
      return rowWithId;
    });
    saveDatabase();

    return { data: insertedRows, error: null };
  } catch (error) {
    console.error('Erreur INSERT:', error);
    return { data: null, error: error.message };
  }
});

ipcMain.on('get-app-version', (event) => {
  event.returnValue = app.getVersion();
});

ipcMain.handle('db:update', (event, { table, id, data }) => {
  try {
    const keys = Object.keys(data);
    const setClause = keys.map(k => `${k} = ?`).join(', ');
    const values = keys.map(k => {
      const val = data[k];
      return typeof val === 'object' && val !== null ? JSON.stringify(val) : val;
    });

    const query = `UPDATE ${table} SET ${setClause} WHERE id = ?`;
    db.run(query, [...values, id]);
    saveDatabase();

    return { data: [{ id, ...data }], error: null };
  } catch (error) {
    console.error('Erreur UPDATE:', error);
    return { data: null, error: error.message };
  }
});

ipcMain.handle('db:delete', (event, { table, id }) => {
  try {
    db.run(`DELETE FROM ${table} WHERE id = ?`, [id]);
    saveDatabase();

    return { data: null, error: null };
  } catch (error) {
    console.error('Erreur DELETE:', error);
    return { data: null, error: error.message };
  }
});

// Copie le fichier .sqlite vers un emplacement choisi par l'utilisateur (clé USB, cloud, etc.)
ipcMain.handle('db:export', async () => {
  try {
    saveDatabase();

    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Exporter la base de données',
      defaultPath: `gsCongo-sauvegarde-${new Date().toISOString().slice(0, 10)}.sqlite`,
      filters: [{ name: 'Base de données SQLite', extensions: ['sqlite'] }]
    });

    if (result.canceled || !result.filePath) {
      return { success: false, canceled: true };
    }

    fs.copyFileSync(dbPath, result.filePath);
    return { success: true, path: result.filePath };
  } catch (error) {
    console.error('Erreur export:', error);
    return { success: false, error: error.message };
  }
});

// Remplace la base actuelle par un fichier .sqlite sélectionné par l'utilisateur, puis relance
// l'app pour que la base importée soit rechargée proprement (tables, migrations, etc.)
ipcMain.handle('db:import', async () => {
  try {
    const openResult = await dialog.showOpenDialog(mainWindow, {
      title: 'Importer une sauvegarde',
      properties: ['openFile'],
      filters: [{ name: 'Base de données SQLite', extensions: ['sqlite'] }]
    });

    if (openResult.canceled || openResult.filePaths.length === 0) {
      return { success: false, canceled: true };
    }

    const sourcePath = openResult.filePaths[0];

    // Validation : le fichier doit être une base SQLite lisible ET contenir les tables gsCongo
    // (sinon on accepterait n'importe quel .sqlite d'une autre appli et on écraserait la base
    // actuelle par une base vide de notre point de vue, sans que l'utilisateur s'en rende compte).
    try {
      const fileBuffer = fs.readFileSync(sourcePath);
      const testDb = new SQL.Database(fileBuffer);
      const result = testDb.exec("SELECT name FROM sqlite_master WHERE type='table'");
      const tableNames = result.length > 0 ? result[0].values.map(row => row[0]) : [];
      testDb.close();

      const requiredTables = ['students', 'classes', 'teachers'];
      const missing = requiredTables.filter(t => !tableNames.includes(t));
      if (missing.length > 0) {
        return { success: false, error: "Ce fichier ne semble pas être une sauvegarde de gsCongo (tables attendues introuvables)." };
      }
    } catch {
      return { success: false, error: "Le fichier sélectionné n'est pas une sauvegarde valide." };
    }

    const confirmResult = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      buttons: ['Annuler', 'Remplacer'],
      defaultId: 0,
      cancelId: 0,
      title: 'Remplacer les données actuelles ?',
      message: 'Cette action va remplacer toutes les données actuelles par celles de la sauvegarde.',
      detail: "L'application va redémarrer juste après. Cette action est irréversible."
    });

    if (confirmResult.response !== 1) {
      return { success: false, canceled: true };
    }

    if (db) {
      db.close();
    }
    fs.copyFileSync(sourcePath, dbPath);

    app.relaunch();
    app.exit(0);
    return { success: true };
  } catch (error) {
    console.error('Erreur import:', error);
    return { success: false, error: error.message };
  }
});