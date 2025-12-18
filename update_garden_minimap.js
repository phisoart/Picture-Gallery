// Garden Minimap Update Integration
// Add this code to the animate() function in script.js

// At the end of animate() function, add:
if (typeof GardenModule !== 'undefined' && GardenModule.update) {
	GardenModule.update(deltaTime, state.position);
}
