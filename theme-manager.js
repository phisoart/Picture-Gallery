// Theme Manager Module
// Handles saving, loading, and managing user themes

window.ThemeManager = (function () {
	const THEMES_KEY = 'gallery_user_themes';
	const CURRENT_THEME_KEY = 'gallery_current_theme';

	function getThemes() {
		const stored = localStorage.getItem(THEMES_KEY);
		return stored ? JSON.parse(stored) : {};
	}

	function saveThemes(themes) {
		localStorage.setItem(THEMES_KEY, JSON.stringify(themes));
	}

	function getCurrentSettings(App) {
		return {
			wallType: App.state.wallType,
			floorType: App.state.floorType,
			ceilingType: App.state.ceilingType,
			skyPreset: App.state.skyPreset,
			photoScale: App.state.photoScale,
			cameraSpeed: App.state.cameraSpeed,
			turnSpeed: App.state.turnSpeed,
			waitTime: App.state.waitTime,
			viewTime: App.state.viewTime,
			eyeHeight: App.state.eyeHeight,
			viewDistance: App.state.viewDistance,
			closeupFreq: App.state.closeupFreq
		};
	}

	function applySettings(settings, App) {
		Object.keys(settings).forEach(key => {
			if (App.state.hasOwnProperty(key)) {
				App.state[key] = settings[key];
			}
		});

		// Update UI controls
		if (App.updateWalls) App.updateWalls();
		if (App.updateFloors) App.updateFloors();
		if (App.updateCeilings) App.updateCeilings();
		if (App.updateSky) App.updateSky();

		// Update sliders
		updateSliders(settings);
	}

	function updateSliders(settings) {
		const sliderMap = {
			cameraSpeed: 'set-camera-speed',
			turnSpeed: 'set-turn-speed',
			waitTime: 'set-wait-time',
			viewTime: 'set-view-time',
			eyeHeight: 'set-height',
			viewDistance: 'set-dist',
			closeupFreq: 'set-closeup-freq',
			photoScale: 'set-photo-scale'
		};

		Object.keys(sliderMap).forEach(key => {
			const el = document.getElementById(sliderMap[key]);
			if (el && settings[key] !== undefined) {
				el.value = settings[key];
				// Trigger input event to update display
				el.dispatchEvent(new Event('input'));
			}
		});
	}

	return {
		init: function (App) {
			const themeSelect = document.getElementById('theme-select');
			const btnLoad = document.getElementById('btn-theme-load');
			const btnSave = document.getElementById('btn-theme-save');
			const btnAdd = document.getElementById('btn-theme-add');
			const btnRename = document.getElementById('btn-theme-rename');
			const btnDelete = document.getElementById('btn-theme-delete');

			// Load themes into dropdown
			function refreshThemeList() {
				const themes = getThemes();
				themeSelect.innerHTML = '<option value="default">Default Theme</option>';
				Object.keys(themes).forEach(name => {
					const opt = document.createElement('option');
					opt.value = name;
					opt.textContent = name;
					themeSelect.appendChild(opt);
				});

				// Restore last selected
				const lastTheme = localStorage.getItem(CURRENT_THEME_KEY);
				if (lastTheme && themes[lastTheme]) {
					themeSelect.value = lastTheme;
				}
			}

			refreshThemeList();

			// Load Theme
			btnLoad.addEventListener('click', () => {
				const themeName = themeSelect.value;
				if (themeName === 'default') {
					alert('Default theme is already loaded.');
					return;
				}

				const themes = getThemes();
				const theme = themes[themeName];
				if (!theme) {
					alert('Theme not found!');
					return;
				}

				applySettings(theme, App);
				localStorage.setItem(CURRENT_THEME_KEY, themeName);
				console.log(`[Theme] Loaded: ${themeName}`);
			});

			// Save Theme
			btnSave.addEventListener('click', () => {
				const themeName = themeSelect.value;
				if (themeName === 'default') {
					alert('Cannot overwrite default theme. Create a new theme instead.');
					return;
				}

				const themes = getThemes();
				themes[themeName] = getCurrentSettings(App);
				saveThemes(themes);
				localStorage.setItem(CURRENT_THEME_KEY, themeName);
				console.log(`[Theme] Saved: ${themeName}`);
				alert(`Theme "${themeName}" saved successfully!`);
			});

			// Add New Theme
			btnAdd.addEventListener('click', () => {
				const name = prompt('Enter new theme name:');
				if (!name || name.trim() === '') return;

				const trimmed = name.trim();
				if (trimmed === 'default') {
					alert('Cannot use "default" as theme name.');
					return;
				}

				const themes = getThemes();
				if (themes[trimmed]) {
					alert('Theme already exists!');
					return;
				}

				themes[trimmed] = getCurrentSettings(App);
				saveThemes(themes);
				refreshThemeList();
				themeSelect.value = trimmed;
				localStorage.setItem(CURRENT_THEME_KEY, trimmed);
				console.log(`[Theme] Created: ${trimmed}`);
			});

			// Rename Theme
			btnRename.addEventListener('click', () => {
				const oldName = themeSelect.value;
				if (oldName === 'default') {
					alert('Cannot rename default theme.');
					return;
				}

				const themes = getThemes();
				if (!themes[oldName]) {
					alert('Theme not found!');
					return;
				}

				const newName = prompt('Enter new name:', oldName);
				if (!newName || newName.trim() === '' || newName.trim() === oldName) return;

				const trimmed = newName.trim();
				if (trimmed === 'default') {
					alert('Cannot use "default" as theme name.');
					return;
				}

				if (themes[trimmed]) {
					alert('Theme name already exists!');
					return;
				}

				themes[trimmed] = themes[oldName];
				delete themes[oldName];
				saveThemes(themes);
				refreshThemeList();
				themeSelect.value = trimmed;
				if (localStorage.getItem(CURRENT_THEME_KEY) === oldName) {
					localStorage.setItem(CURRENT_THEME_KEY, trimmed);
				}
				console.log(`[Theme] Renamed: ${oldName} → ${trimmed}`);
			});

			// Delete Theme
			btnDelete.addEventListener('click', () => {
				const themeName = themeSelect.value;
				if (themeName === 'default') {
					alert('Cannot delete default theme.');
					return;
				}

				const themes = getThemes();
				if (!themes[themeName]) {
					alert('Theme not found!');
					return;
				}

				if (!confirm(`Delete theme "${themeName}"?`)) return;

				delete themes[themeName];
				saveThemes(themes);
				refreshThemeList();
				if (localStorage.getItem(CURRENT_THEME_KEY) === themeName) {
					localStorage.removeItem(CURRENT_THEME_KEY);
				}
				console.log(`[Theme] Deleted: ${themeName}`);
			});
		}
	};
})();
