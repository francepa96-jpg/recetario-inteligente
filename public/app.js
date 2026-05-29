// ==========================================================================
// STATE MANAGEMENT & DATA LOAD
// ==========================================================================
let RECIPES = [];
let ALL_RECIPE_INGREDIENTS = [];

const state = {
  userIngredients: new Set(),
  activeTab: 'ready', // 'ready', 'missing', 'inspiration'
  filters: {
    appliances: {
      horno: true,
      airfryer: true,
      microondas: true,
      vitroceramica: true
    },
    involvement: {
      low: true,
      medium: true,
      high: true
    },
    maxTime: 60,
    diet: {
      vegetarian: false,
      vegan: false,
      'gluten-free': false
    }
  }
};

// Common ingredients for quick suggestions
const QUICK_SUGGESTIONS = [
  { name: 'Patata', norm: 'patata' },
  { name: 'Pollo', norm: 'pollo' },
  { name: 'Huevo', norm: 'huevo' },
  { name: 'Tomate', norm: 'tomate' },
  { name: 'Arroz', norm: 'arroz' },
  { name: 'Pasta', norm: 'pasta' },
  { name: 'Calabacín', norm: 'calabacin' },
  { name: 'Queso', norm: 'queso' },
  { name: 'Cebolla', norm: 'cebolla' },
  { name: 'Atún', norm: 'atun' }
];

// Normalize string: lowercase, trim, remove accents/diacritics
function normalizeString(str) {
  if (!str) return '';
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// Fetch recipes from the Express API
async function fetchRecipes() {
  const summaryText = document.getElementById('results-summary-text');
  try {
    const response = await fetch('/api/recipes');
    if (!response.ok) throw new Error('Error al obtener recetas del servidor');
    
    RECIPES = await response.json();
    
    // Initialize autocomplete database from loaded recipes
    ALL_RECIPE_INGREDIENTS = Array.from(
      new Set(RECIPES.flatMap(recipe => recipe.ingredients))
    ).map(ing => ({
      display: capitalize(ing),
      normalized: normalizeString(ing)
    })).sort((a, b) => a.display.localeCompare(b.display));

    renderQuickSuggestions();
    updateRecipesList();
  } catch (error) {
    console.error('Error cargando recetas:', error);
    summaryText.innerHTML = '⚠️ No se pudo conectar con el servidor de recetas. Asegúrate de iniciar el servidor Node.js.';
    renderEmptyState("🔌", "Error de conexión", "No se pudieron obtener las recetas desde la base de datos.");
  }
}

// ==========================================================================
// INITIALIZATION
// ==========================================================================
document.addEventListener('DOMContentLoaded', () => {
  initTheme();
  initEventListeners();
  fetchRecipes(); // Load recipes from server database
});

// Theme logic
function initTheme() {
  const savedTheme = localStorage.getItem('theme') || 'dark';
  document.documentElement.setAttribute('data-theme', savedTheme);
}

function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute('data-theme');
  const newTheme = currentTheme === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', newTheme);
  localStorage.setItem('theme', newTheme);
}

// ==========================================================================
// EVENT LISTENERS
// ==========================================================================
function initEventListeners() {
  document.getElementById('theme-toggle').addEventListener('click', toggleTheme);

  const ingredientInput = document.getElementById('ingredient-input');
  const addBtn = document.getElementById('add-ingredient-btn');
  const autocompleteList = document.getElementById('autocomplete-list');

  ingredientInput.addEventListener('input', (e) => {
    handleAutocomplete(e.target.value);
  });

  ingredientInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addTypedIngredient();
    }
  });

  addBtn.addEventListener('click', addTypedIngredient);

  document.addEventListener('click', (e) => {
    if (!ingredientInput.contains(e.target) && !autocompleteList.contains(e.target)) {
      autocompleteList.classList.add('hidden');
    }
  });

  const applianceContainer = document.getElementById('appliances-filter-container');
  applianceContainer.addEventListener('change', (e) => {
    if (e.target.type === 'checkbox') {
      state.filters.appliances[e.target.value] = e.target.checked;
      updateRecipesList();
    }
  });

  const involvementContainer = document.getElementById('involvement-filter-container');
  involvementContainer.addEventListener('change', (e) => {
    if (e.target.type === 'checkbox') {
      state.filters.involvement[e.target.value] = e.target.checked;
      updateRecipesList();
    }
  });

  const timeSlider = document.getElementById('max-time-slider');
  const timeDisplay = document.getElementById('time-value-display');
  timeSlider.addEventListener('input', (e) => {
    const val = parseInt(e.target.value);
    state.filters.maxTime = val;
    timeDisplay.textContent = val >= 60 ? 'Cualquiera' : `${val} min`;
    updateRecipesList();
  });

  const dietContainer = document.getElementById('diet-filter-container');
  dietContainer.addEventListener('change', (e) => {
    if (e.target.type === 'checkbox') {
      state.filters.diet[e.target.value] = e.target.checked;
      updateRecipesList();
    }
  });

  document.getElementById('reset-filters-btn').addEventListener('click', resetFilters);

  const tabsNav = document.getElementById('matching-tabs-nav');
  tabsNav.addEventListener('click', (e) => {
    const tabButton = e.target.closest('.tab-btn');
    if (!tabButton) return;

    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.classList.remove('active');
      btn.setAttribute('aria-selected', 'false');
    });

    tabButton.classList.add('active');
    tabButton.setAttribute('aria-selected', 'true');

    if (tabButton.id === 'tab-ready') state.activeTab = 'ready';
    else if (tabButton.id === 'tab-missing') state.activeTab = 'missing';
    else if (tabButton.id === 'tab-inspiration') state.activeTab = 'inspiration';

    renderRecipes();
  });

  document.getElementById('close-modal-btn').addEventListener('click', closeModal);
  document.getElementById('recipe-modal').addEventListener('click', (e) => {
    if (e.target.id === 'recipe-modal') {
      closeModal();
    }
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal();
    }
  });
}

// ==========================================================================
// INGREDIENTS LOGIC
// ==========================================================================
function addTypedIngredient() {
  const input = document.getElementById('ingredient-input');
  const value = input.value.trim();
  if (value) {
    addIngredient(value);
    input.value = '';
    document.getElementById('autocomplete-list').classList.add('hidden');
  }
}

function addIngredient(name) {
  const norm = normalizeString(name);
  if (!norm) return;

  if (!state.userIngredients.has(norm)) {
    state.userIngredients.add(norm);
    renderChips();
    updateRecipesList();
  }
}

function removeIngredient(normName) {
  state.userIngredients.delete(normName);
  renderChips();
  updateRecipesList();
}

function renderChips() {
  const container = document.getElementById('ingredients-chips-container');
  container.innerHTML = '';

  if (state.userIngredients.size === 0) {
    container.innerHTML = '<p class="empty-chips-msg">No has añadido ningún ingrediente aún.</p>';
    return;
  }

  state.userIngredients.forEach(norm => {
    const original = ALL_RECIPE_INGREDIENTS.find(item => item.normalized === norm)?.display || capitalize(norm);
    
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.innerHTML = `
      ${original}
      <button class="chip-remove" type="button" aria-label="Eliminar ${original}">&times;</button>
    `;
    
    chip.querySelector('.chip-remove').addEventListener('click', () => {
      removeIngredient(norm);
    });

    container.appendChild(chip);
  });
}

function renderQuickSuggestions() {
  const container = document.getElementById('quick-suggestions-list');
  container.innerHTML = '';

  QUICK_SUGGESTIONS.forEach(item => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'suggestion-btn';
    btn.textContent = `+ ${item.name}`;
    btn.addEventListener('click', () => {
      addIngredient(item.norm);
    });
    container.appendChild(btn);
  });
}

function handleAutocomplete(typedValue) {
  const dropdown = document.getElementById('autocomplete-list');
  dropdown.innerHTML = '';

  const query = normalizeString(typedValue);
  if (!query) {
    dropdown.classList.add('hidden');
    return;
  }

  const matches = ALL_RECIPE_INGREDIENTS.filter(item => 
    item.normalized.includes(query) && !state.userIngredients.has(item.normalized)
  ).slice(0, 5);

  if (matches.length === 0) {
    dropdown.classList.add('hidden');
    return;
  }

  matches.forEach(item => {
    const element = document.createElement('div');
    element.className = 'autocomplete-item';
    element.textContent = item.display;
    element.addEventListener('click', () => {
      addIngredient(item.normalized);
      document.getElementById('ingredient-input').value = '';
      dropdown.classList.add('hidden');
    });
    dropdown.appendChild(element);
  });

  dropdown.classList.remove('hidden');
}

function resetFilters() {
  state.filters.appliances = { horno: true, airfryer: true, microondas: true, vitroceramica: true };
  state.filters.involvement = { low: true, medium: true, high: true };
  state.filters.maxTime = 60;
  state.filters.diet = { vegetarian: false, vegan: false, 'gluten-free': false };

  document.getElementById('filter-horno').checked = true;
  document.getElementById('filter-airfryer').checked = true;
  document.getElementById('filter-microondas').checked = true;
  document.getElementById('filter-vitroceramica').checked = true;
  document.getElementById('filter-involvement-low').checked = true;
  document.getElementById('filter-involvement-medium').checked = true;
  document.getElementById('filter-involvement-high').checked = true;
  document.getElementById('max-time-slider').value = 60;
  document.getElementById('time-value-display').textContent = 'Cualquiera';
  
  document.getElementById('filter-diet-vegetarian').checked = false;
  document.getElementById('filter-diet-vegan').checked = false;
  document.getElementById('filter-diet-glutenfree').checked = false;

  updateRecipesList();
}

// ==========================================================================
// RECIPE MATCHING & FILTERING ENGINE
// ==========================================================================
let matchedRecipes = {
  ready: [],
  missing: [],
  inspiration: []
};

function updateRecipesList() {
  // If we haven't loaded any recipes yet, do nothing
  if (RECIPES.length === 0) return;

  const filtered = RECIPES.filter(recipe => {
    if (recipe.appliances.length > 0) {
      const hasAllowedAppliance = recipe.appliances.some(app => state.filters.appliances[app] === true);
      if (!hasAllowedAppliance) return false;
    }

    if (!state.filters.involvement[recipe.involvement]) return false;

    if (recipe.prepTime > state.filters.maxTime) return false;

    if (state.filters.diet.vegetarian && !recipe.diet.includes('vegetarian')) return false;
    if (state.filters.diet.vegan && !recipe.diet.includes('vegan')) return false;
    if (state.filters.diet['gluten-free'] && !recipe.diet.includes('gluten-free')) return false;

    return true;
  });

  matchedRecipes = {
    ready: [],
    missing: [],
    inspiration: []
  };

  if (state.userIngredients.size === 0) {
    document.getElementById('badge-ready').textContent = '0';
    document.getElementById('badge-missing').textContent = '0';
    document.getElementById('badge-inspiration').textContent = '0';
    renderRecipes();
    return;
  }

  filtered.forEach(recipe => {
    const missing = [];
    const owned = [];
    
    recipe.ingredients.forEach(ing => {
      const normIng = normalizeString(ing);
      if (state.userIngredients.has(normIng)) {
        owned.push(ing);
      } else {
        missing.push(ing);
      }
    });

    const matchInfo = {
      recipe,
      missing,
      owned,
      missingCount: missing.length,
      ownedCount: owned.length
    };

    if (missing.length === 0) {
      matchedRecipes.ready.push(matchInfo);
    } else if (missing.length <= 2) {
      matchedRecipes.missing.push(matchInfo);
    } else {
      if (owned.length > 0) {
        matchedRecipes.inspiration.push(matchInfo);
      }
    }
  });

  matchedRecipes.ready.sort((a, b) => a.recipe.prepTime - b.recipe.prepTime);
  matchedRecipes.missing.sort((a, b) => a.missingCount - b.missingCount);
  matchedRecipes.inspiration.sort((a, b) => b.ownedCount - a.ownedCount);

  document.getElementById('badge-ready').textContent = matchedRecipes.ready.length;
  document.getElementById('badge-missing').textContent = matchedRecipes.missing.length;
  document.getElementById('badge-inspiration').textContent = matchedRecipes.inspiration.length;

  renderRecipes();
}

function renderRecipes() {
  const grid = document.getElementById('recipes-grid');
  grid.innerHTML = '';

  const activeCollection = matchedRecipes[state.activeTab];
  const summaryText = document.getElementById('results-summary-text');
  
  if (state.userIngredients.size === 0) {
    summaryText.innerHTML = 'Introduce los ingredientes que tienes para empezar a buscar recetas compatibles.';
    renderEmptyState("🍳", "Agrega ingredientes para empezar", "Escribe qué tienes en la nevera en el buscador de la izquierda y te sugeriremos recetas deliciosas.");
    return;
  }

  if (state.activeTab === 'ready') {
    summaryText.textContent = `Tienes todos los ingredientes necesarios para cocinar estas ${activeCollection.length} recetas:`;
  } else if (state.activeTab === 'missing') {
    summaryText.textContent = `Recetas que puedes hacer comprando solo 1 o 2 ingredientes (${activeCollection.length} encontradas):`;
  } else {
    summaryText.textContent = `Otras ideas que aprovechan al menos uno de tus ingredientes (${activeCollection.length} encontradas):`;
  }

  if (activeCollection.length === 0) {
    if (state.activeTab === 'ready') {
      renderEmptyState("🥗", "No hay recetas listas para cocinar", "Prueba agregando más ingredientes o revisa la pestaña 'Te falta poco' para ver qué podrías hacer con una pequeña compra.");
    } else if (state.activeTab === 'missing') {
      renderEmptyState("🛒", "No hay recetas con solo 1 o 2 faltantes", "Ninguna receta encaja con los ingredientes seleccionados y filtros actuales.");
    } else {
      renderEmptyState("💡", "Sin ideas adicionales de inspiración", "No hemos encontrado recetas que coincidan parcialmente con tus ingredientes.");
    }
    return;
  }

  activeCollection.forEach(match => {
    const recipe = match.recipe;
    const card = document.createElement('div');
    card.className = 'recipe-card';
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    
    let badgeClass = 'match-inspiration';
    let badgeText = 'Inspiración';
    if (state.activeTab === 'ready') {
      badgeClass = 'match-ready';
      badgeText = '¡Listo!';
    } else if (state.activeTab === 'missing') {
      badgeClass = 'match-missing';
      badgeText = `Faltan ${match.missingCount}`;
    }

    const applianceList = recipe.appliances.map(app => {
      const labels = { horno: 'Horno', airfryer: 'Air Fryer', microondas: 'Microondas', vitroceramica: 'Vitro' };
      return labels[app] || app;
    }).join(' • ');

    const applianceHtml = recipe.appliances.length > 0 
      ? `<div class="appliance-tags"><span class="appliance-tag">${applianceList}</span></div>` 
      : `<div class="appliance-tags"><span class="appliance-tag">Sin fuego</span></div>`;

    const involvementLabels = { low: 'Baja', medium: 'Media', high: 'Alta' };
    const involvementIcons = { low: '🟢', medium: '🟡', high: '🔴' };
    const involvementText = involvementLabels[recipe.involvement];
    const involvementIcon = involvementIcons[recipe.involvement];

    let cardContent = `
      <span class="card-match-indicator ${badgeClass}">${badgeText}</span>
      ${applianceHtml}
      <h3>${recipe.title}</h3>
      <p class="card-description">${recipe.description}</p>
    `;

    if (state.activeTab === 'missing' && match.missing.length > 0) {
      cardContent += `
        <div class="card-missing-ingredients">
          ⚠️ Te falta: <strong>${match.missing.join(', ')}</strong>
        </div>
      `;
    }

    cardContent += `
      <div class="card-meta-row">
        <div class="meta-item">
          <span class="meta-label">Calorías</span>
          <span class="meta-value">🔥 ${recipe.caloriesPer100g} <small>kcal/100g</small></span>
        </div>
        <div class="meta-item">
          <span class="meta-label">Tiempo</span>
          <span class="meta-value">⏱️ ${recipe.prepTime} min</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">Implicación</span>
          <span class="meta-value">
            <span class="involvement-badge involvement-${recipe.involvement}">
              ${involvementIcon} ${involvementText}
            </span>
          </span>
        </div>
      </div>
    `;

    card.innerHTML = cardContent;

    card.addEventListener('click', () => {
      openRecipeModal(recipe, match);
    });

    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openRecipeModal(recipe, match);
      }
    });

    grid.appendChild(card);
  });
}

function renderEmptyState(icon, title, desc) {
  const grid = document.getElementById('recipes-grid');
  grid.innerHTML = `
    <div class="empty-state">
      <span class="empty-state-icon">${icon}</span>
      <h3>${title}</h3>
      <p>${desc}</p>
    </div>
  `;
}

// ==========================================================================
// MODAL LOGIC
// ==========================================================================
function openRecipeModal(recipe, matchInfo) {
  const modal = document.getElementById('recipe-modal');
  
  document.getElementById('modal-title').textContent = recipe.title;
  document.getElementById('modal-description').textContent = recipe.description;

  const tagsContainer = document.getElementById('modal-appliance-tags');
  tagsContainer.innerHTML = '';
  recipe.appliances.forEach(app => {
    const tag = document.createElement('span');
    tag.className = 'appliance-tag';
    const labels = { horno: '🔥 Horno', airfryer: '✨ Air Fryer', microondas: '⚡ Microondas', vitroceramica: '🍳 Vitroceramica' };
    tag.textContent = labels[app] || app;
    tagsContainer.appendChild(tag);
  });
  if (recipe.appliances.length === 0) {
    const tag = document.createElement('span');
    tag.className = 'appliance-tag';
    tag.textContent = '🥗 Sin electrodomésticos';
    tagsContainer.appendChild(tag);
  }

  document.getElementById('modal-calories').textContent = `${recipe.caloriesPer100g} kcal`;
  document.getElementById('modal-total-time').textContent = `${recipe.prepTime} min`;
  
  const involvementLabels = { low: 'Baja', medium: 'Media', high: 'Alta' };
  const involvementIcons = { low: '🟢', medium: '🟡', high: '🔴' };
  document.getElementById('modal-involvement-text').textContent = involvementLabels[recipe.involvement];
  document.getElementById('modal-involvement-icon').textContent = involvementIcons[recipe.involvement];
  
  const invCard = document.getElementById('modal-involvement-card');
  invCard.className = `stat-mini-card involvement-${recipe.involvement}`;

  const activePercentage = Math.round((recipe.activeTime / recipe.prepTime) * 100);
  const passivePercentage = 100 - activePercentage;
  
  document.getElementById('gauge-active').style.width = `${activePercentage}%`;
  document.getElementById('gauge-passive').style.width = `${passivePercentage}%`;
  
  document.getElementById('gauge-active-val').textContent = `${recipe.activeTime} min (${activePercentage}%)`;
  document.getElementById('gauge-passive-val').textContent = `${recipe.passiveTime} min (${passivePercentage}%)`;
  document.getElementById('modal-involvement-detail').textContent = recipe.involvementDetail;

  const ingredientsList = document.getElementById('modal-ingredients-list');
  ingredientsList.innerHTML = '';

  recipe.ingredients.forEach(ing => {
    const normIng = normalizeString(ing);
    const hasIt = state.userIngredients.has(normIng);
    
    const li = document.createElement('li');
    if (hasIt) {
      li.innerHTML = `
        <span class="ingredient-status-icon status-owned">✓</span>
        <span class="status-owned-text">${capitalize(ing)}</span>
      `;
    } else {
      li.innerHTML = `
        <span class="ingredient-status-icon status-missing">✗</span>
        <span class="status-missing-text">${capitalize(ing)}</span>
        <span class="status-missing-badge">Falta</span>
      `;
    }
    ingredientsList.appendChild(li);
  });

  const stepsList = document.getElementById('modal-steps-list');
  stepsList.innerHTML = '';
  recipe.steps.forEach(step => {
    const li = document.createElement('li');
    li.textContent = step;
    stepsList.appendChild(li);
  });

  modal.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  const modal = document.getElementById('recipe-modal');
  modal.classList.add('hidden');
  document.body.style.overflow = '';
}
