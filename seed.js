require('dotenv').config();
const { Sequelize, DataTypes } = require('sequelize');
const path = require('path');

// Mock window object for Node.js to import recipes.js
global.window = {};
require('./public/recipes.js');
const RECIPES_DATA = global.window.RECIPES;

if (!RECIPES_DATA || RECIPES_DATA.length === 0) {
  console.error('[-] Error: No se pudieron cargar las recetas desde recipes.js.');
  process.exit(1);
}

// Setup database connection (same logic as server.js)
let sequelize;
if (process.env.DATABASE_URL) {
  sequelize = new Sequelize(process.env.DATABASE_URL, {
    dialect: 'postgres',
    protocol: 'postgres',
    logging: false,
    dialectOptions: {
      ssl: {
        require: true,
        rejectUnauthorized: false
      }
    }
  });
} else {
  sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: path.join(__dirname, 'database.sqlite'),
    logging: false
  });
}

// Define same model
const Recipe = sequelize.define('Recipe', {
  id: { type: DataTypes.STRING, primaryKey: true },
  title: { type: DataTypes.STRING, allowNull: false },
  description: { type: DataTypes.TEXT },
  caloriesPer100g: { type: DataTypes.INTEGER, defaultValue: 0 },
  prepTime: { type: DataTypes.INTEGER, defaultValue: 0 },
  activeTime: { type: DataTypes.INTEGER, defaultValue: 0 },
  passiveTime: { type: DataTypes.INTEGER, defaultValue: 0 },
  involvement: { type: DataTypes.STRING, defaultValue: 'low' },
  involvementDetail: { type: DataTypes.TEXT },
  ingredients: { type: DataTypes.JSON, allowNull: false },
  appliances: { type: DataTypes.JSON, defaultValue: [] },
  diet: { type: DataTypes.JSON, defaultValue: [] },
  steps: { type: DataTypes.JSON, defaultValue: [] }
});

async function seedDatabase() {
  try {
    await sequelize.authenticate();
    console.log('[DB] Conexión establecida.');

    // Force sync (drops and recreates the table)
    await sequelize.sync({ force: true });
    console.log('[DB] Tabla de recetas vaciada y recreada.');

    // Bulk insert recipes
    await Recipe.bulkCreate(RECIPES_DATA);
    console.log(`[OK] Base de datos poblada con éxito. Se insertaron ${RECIPES_DATA.length} recetas.`);
    
    process.exit(0);
  } catch (error) {
    console.error('[-] Error al poblar la base de datos:', error);
    process.exit(1);
  }
}

seedDatabase();
