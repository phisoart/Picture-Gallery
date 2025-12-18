// ESC Key Handler: Quick Tour Exit
// This file must be loaded AFTER script.js to access global variables

console.log('🔑 ESC Handler loaded');

// Track if speed boost is active
let isSpeedBoosted = false;
let originalCameraSpeed = null;
let originalTurnSpeed = null;

document.addEventListener('keydown', (e) => {
	if (e.key === 'Escape') {
		console.log('🚪 ESC key pressed');

		// Check if required variables exist
		if (typeof state === 'undefined') {
			console.error('❌ ESC Handler: state is not defined');
			return;
		}

		console.log('📊 Current state:', {
			isIntroActive: state.isIntroActive,
			isTourActive: state.isTourActive,
			isSpeedBoosted: isSpeedBoosted
		});

		// If a tour is active, turn it off
		if (state.isTourActive) {
			console.log('🛑 ESC: Turning off tour');
			state.isTourActive = false;
			state.isAutoMoving = false;
			if (Array.isArray(state.autoMoveQueue)) state.autoMoveQueue = [];
			state.currentCommand = null;
		} else {
			console.log('⏸️ No active tour - ESC ignored');
		}

		// If already boosted, ignore (prevent multiple boosts)
		if (isSpeedBoosted) {
			console.log('⚡ Speed already boosted - ESC ignored');
			return;
		}

		// Save original speeds
		originalCameraSpeed = state.cameraSpeed;
		originalTurnSpeed = state.tourTurnSpeed;

		// Boost speed by 10x
		state.cameraSpeed = originalCameraSpeed * 10;
		state.tourTurnSpeed = originalTurnSpeed * 10;
		isSpeedBoosted = true;

		console.log(`⚡ Speed boosted: ${originalCameraSpeed} → ${state.cameraSpeed} (10x)`);
		console.log('🚀 Tour will continue at 10x speed until destination reached');
	}
});

// Monitor tour completion to restore speed
// This runs in the animation loop
setInterval(() => {
	if (isSpeedBoosted && typeof state !== 'undefined') {
		// Check if tour has ended
		if (!state.isIntroActive && !state.isTourActive) {
			// Restore original speeds
			if (originalCameraSpeed !== null) {
				state.cameraSpeed = originalCameraSpeed;
				state.tourTurnSpeed = originalTurnSpeed;

				console.log('✅ Tour completed. Speed restored:', originalCameraSpeed);
			}

			isSpeedBoosted = false;
			originalCameraSpeed = null;
			originalTurnSpeed = null;
		}
	}
}, 100); // Check every 100ms
