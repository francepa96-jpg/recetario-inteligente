require('dotenv').config();
const express = require('express');
const { Sequelize, DataTypes } = require('sequelize');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// ==========================================================================
// DATABASE CONFIGURATION (Sequelize)
// ==========================================================================
let sequelize;

if (process.env.DATABASE_URL) {
  // Production Mode: Connect to Supabase/PostgreSQL
  console.log('[DB] Conectando a la base de datos PostgreSQL (Supabase)...');
  sequelize = new Sequelize(process.env.DATABASE_URL, {
    dialect: 'postgres',
    protocol: 'postgres',
    logging: false,
    dialectOptions: {
      ssl: {
        require: true,
        rejectUnauthorized: false // Required for Supabase / Render connections
      }
    }
  });
} else {
  // Development Mode: Connect to local SQLite file
  console.log('[DB] Conectando a la base de datos local SQLite...');
  sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: path.join(__dirname, 'database.sqlite'),
    logging: false
  });
}

// ==========================================================================
// MODEL DEFINITION
// ==========================================================================
const Recipe = sequelize.define('Recipe', {
  id: {
    type: DataTypes.STRING,
    primaryKey: true
  },
  title: {
    type: DataTypes.STRING,
    allowNull: false
  },
  description: {
    type: DataTypes.TEXT
  },
  caloriesPer100g: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  prepTime: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  activeTime: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  passiveTime: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  involvement: {
    type: DataTypes.STRING,
    defaultValue: 'low'
  },
  involvementDetail: {
    type: DataTypes.TEXT
  },
  // Store arrays as JSON (Sequelize handles serialization automatically)
  ingredients: {
    type: DataTypes.JSON,
    allowNull: false
  },
  appliances: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  diet: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  steps: {
    type: DataTypes.JSON,
    defaultValue: []
  }
});

// ==========================================================================
// MIDDLEWARES & ROUTING
// ==========================================================================
app.use(express.json());

// Serve static frontend files
app.use(express.static(path.join(__dirname, 'public')));

// API: Get all recipes from the database
app.get('/api/recipes', async (req, res) => {
  try {
    const recipes = await Recipe.findAll();
    res.json(recipes);
  } catch (error) {
    console.error('Error al obtener recetas:', error);
    res.status(500).json({ error: 'Error interno del servidor al cargar las recetas.' });
  }
});

// Serve frontend index.html for any other request (SPA routing support)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ==========================================================================
// SERVER INITIALIZATION
// ==========================================================================
async function startServer() {
  try {
    await sequelize.authenticate();
    console.log('[DB] Conexión establecida con éxito.');
    
    // Sync models with database
    await sequelize.sync();
    console.log('[DB] Modelos sincronizados con la base de datos.');

    // Auto-seed si la base de datos está vacía
    const recipeCount = await Recipe.count();
    if (recipeCount === 0) {
      console.log('[DB] Detectada base de datos vacía. Cargando recetas iniciales...');
      
      // Simular objeto window de navegador para importar las recetas
      const tempWindow = {};
      const fs = require('fs');
      const recipesFileContent = fs.readFileSync(path.join(__dirname, 'public', 'recipes.js'), 'utf8');
      
      // Evaluar el contenido del archivo en un contexto seguro para extraer las recetas
      const evalFunc = new Function('window', recipesFileContent);
      evalFunc(tempWindow);
      
      const initialRecipes = tempWindow.RECIPES;
      if (initialRecipes && initialRecipes.length > 0) {
        await Recipe.bulkCreate(initialRecipes);
        console.log(`[DB] Auto-siembra completada con éxito. ${initialRecipes.length} recetas cargadas.`);
      }
    }

    app.listen(PORT, () => {
      console.log(`[OK] Servidor escuchando en http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('[-] Imposible inicializar servidor/base de datos:', error);
    process.exit(1);
  }
}

startServer();
